"""透過固定 PostgREST 查詢存取 gear_rods、gear_reels、gear_lures 與 gear_setups。"""

from typing import Any, TypeVar
from uuid import UUID

from pydantic import BaseModel, ValidationError

from app.db.client import SupabaseRestClient
from app.db.errors import DatabaseUnavailableError
from app.gear.schemas import GearLureRecord, GearReelRecord, GearRodRecord, GearSetupRecord

GEAR_ROD_REF_COLUMNS = (
    "id,name,brand,rod_type,lure_weight_min_g,lure_weight_max_g,"
    "length_feet,length_inches,length_cm,power"
)
GEAR_ROD_COLUMNS = f"user_id,{GEAR_ROD_REF_COLUMNS},created_at,updated_at"

GEAR_REEL_REF_COLUMNS = "id,name,brand,spec"
GEAR_REEL_COLUMNS = f"user_id,{GEAR_REEL_REF_COLUMNS},created_at,updated_at"

GEAR_LURE_REF_COLUMNS = "id,name,brand,weight_g,length_value,length_unit"
GEAR_LURE_COLUMNS = f"user_id,{GEAR_LURE_REF_COLUMNS},created_at,updated_at"

GEAR_SETUP_COLUMNS = (
    "id,user_id,name,rod_id,reel_id,lure_id,is_primary,created_at,updated_at,"
    f"rod:gear_rods({GEAR_ROD_REF_COLUMNS}),"
    f"reel:gear_reels({GEAR_REEL_REF_COLUMNS}),"
    f"lure:gear_lures({GEAR_LURE_REF_COLUMNS})"
)
CATCH_STATS_COLUMNS = "gear_setup_id,species:fish_species(name_zh_tw,name_en,is_unknown)"

GearRowModel = TypeVar(
    "GearRowModel", GearRodRecord, GearReelRecord, GearLureRecord, GearSetupRecord
)


# =============================================================================
# 資料存取層：SupabaseGearRepository
# 依賴：app.db.client.SupabaseRestClient、app.gear.schemas
# 職責：
# - list_rods / get_rod / create_rod / update_rod / delete_rod: 操作 gear_rods
# - list_reels / get_reel / create_reel / update_reel / delete_reel: 操作 gear_reels
# - list_lures / get_lure / create_lure / update_lure / delete_lure: 操作 gear_lures
# - list_setups / get_setup / list_setups_using_rod / list_setups_using_reel /
#   clear_primary_setup / create_setup / update_setup / delete_setup: 操作 gear_setups
# - list_bound_catch_stats: 讀取已發布且綁定套裝的魚獲統計原始列
# =============================================================================
class SupabaseGearRepository:
    """以 owner-scoped PostgREST 查詢存取三張單品表與套裝組合表。"""

    def __init__(self, client: SupabaseRestClient) -> None:
        """保存注入的 SupabaseRestClient。"""

        self._client = client

    @staticmethod
    def _parse_rows(rows: Any, model: type[GearRowModel], label: str) -> list[GearRowModel]:
        """驗證 Supabase 回傳的裝備資料列。"""

        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise DatabaseUnavailableError(f"Supabase returned invalid {label} rows.")
        try:
            return [model.model_validate(row) for row in rows]
        except ValidationError as error:
            raise DatabaseUnavailableError(f"Supabase returned an invalid {label}.") from error

    async def _list_table(
        self,
        table: str,
        columns: str,
        user_id: UUID,
        model: type[GearRowModel],
        label: str,
        *,
        order: str = "updated_at.desc,id.desc",
        limit: str = "500",
    ) -> list[GearRowModel]:
        """依登入使用者讀取指定裝備資料表清單。"""

        return self._parse_rows(
            await self._client.request(
                "GET",
                table,
                params={
                    "select": columns,
                    "user_id": f"eq.{user_id}",
                    "order": order,
                    "limit": limit,
                },
            ),
            model,
            label,
        )

    async def _get_owned(
        self,
        table: str,
        columns: str,
        user_id: UUID,
        row_id: UUID,
        model: type[GearRowModel],
        label: str,
    ) -> GearRowModel | None:
        """查詢單筆屬於目前使用者的裝備資料。"""

        rows = self._parse_rows(
            await self._client.request(
                "GET",
                table,
                params={
                    "select": columns,
                    "user_id": f"eq.{user_id}",
                    "id": f"eq.{row_id}",
                    "limit": "1",
                },
            ),
            model,
            label,
        )
        return rows[0] if rows else None

    async def _create_owned(
        self,
        table: str,
        columns: str,
        user_id: UUID,
        values: dict[str, Any],
        model: type[GearRowModel],
        label: str,
    ) -> GearRowModel:
        """為登入使用者新增一筆裝備資料並回傳完整紀錄。"""

        rows = self._parse_rows(
            await self._client.request(
                "POST",
                table,
                params={"select": columns},
                json={**values, "user_id": str(user_id)},
                prefer="return=representation",
            ),
            model,
            label,
        )
        if len(rows) != 1:
            raise DatabaseUnavailableError(f"Supabase {label} creation returned no single row.")
        return rows[0]

    async def _update_owned(
        self,
        table: str,
        columns: str,
        user_id: UUID,
        row_id: UUID,
        values: dict[str, Any],
        model: type[GearRowModel],
        label: str,
    ) -> GearRowModel | None:
        """以原子 owner filter 更新單筆裝備資料。"""

        rows = self._parse_rows(
            await self._client.request(
                "PATCH",
                table,
                params={
                    "select": columns,
                    "user_id": f"eq.{user_id}",
                    "id": f"eq.{row_id}",
                },
                json=values,
                prefer="return=representation",
            ),
            model,
            label,
        )
        return rows[0] if rows else None

    async def _delete_owned(self, table: str, user_id: UUID, row_id: UUID, label: str) -> bool:
        """刪除屬於目前使用者的單筆裝備資料並回報是否有實際刪除。"""

        rows = await self._client.request(
            "DELETE",
            table,
            params={
                "select": "id",
                "user_id": f"eq.{user_id}",
                "id": f"eq.{row_id}",
            },
            prefer="return=representation",
        )
        if not isinstance(rows, list):
            raise DatabaseUnavailableError(f"Supabase returned invalid {label} delete response.")
        return len(rows) > 0

    # --- 釣竿（gear_rods）---
    async def list_rods(self, user_id: UUID) -> list[GearRodRecord]:
        """讀取登入使用者的所有釣竿。"""

        return await self._list_table("gear_rods", GEAR_ROD_COLUMNS, user_id, GearRodRecord, "rod")

    async def get_rod(self, user_id: UUID, rod_id: UUID) -> GearRodRecord | None:
        """讀取單筆屬於登入使用者的釣竿。"""

        return await self._get_owned(
            "gear_rods", GEAR_ROD_COLUMNS, user_id, rod_id, GearRodRecord, "rod"
        )

    async def create_rod(self, user_id: UUID, values: dict[str, Any]) -> GearRodRecord:
        """為登入使用者新增一筆釣竿。"""

        return await self._create_owned(
            "gear_rods", GEAR_ROD_COLUMNS, user_id, values, GearRodRecord, "rod"
        )

    async def update_rod(
        self, user_id: UUID, rod_id: UUID, values: dict[str, Any]
    ) -> GearRodRecord | None:
        """更新登入使用者的指定釣竿。"""

        return await self._update_owned(
            "gear_rods", GEAR_ROD_COLUMNS, user_id, rod_id, values, GearRodRecord, "rod"
        )

    async def delete_rod(self, user_id: UUID, rod_id: UUID) -> bool:
        """刪除登入使用者的指定釣竿。"""

        return await self._delete_owned("gear_rods", user_id, rod_id, "rod")

    # --- 捲線器（gear_reels）---
    async def list_reels(self, user_id: UUID) -> list[GearReelRecord]:
        """讀取登入使用者的所有捲線器。"""

        return await self._list_table(
            "gear_reels", GEAR_REEL_COLUMNS, user_id, GearReelRecord, "reel"
        )

    async def get_reel(self, user_id: UUID, reel_id: UUID) -> GearReelRecord | None:
        """讀取單筆屬於登入使用者的捲線器。"""

        return await self._get_owned(
            "gear_reels", GEAR_REEL_COLUMNS, user_id, reel_id, GearReelRecord, "reel"
        )

    async def create_reel(self, user_id: UUID, values: dict[str, Any]) -> GearReelRecord:
        """為登入使用者新增一筆捲線器。"""

        return await self._create_owned(
            "gear_reels", GEAR_REEL_COLUMNS, user_id, values, GearReelRecord, "reel"
        )

    async def update_reel(
        self, user_id: UUID, reel_id: UUID, values: dict[str, Any]
    ) -> GearReelRecord | None:
        """更新登入使用者的指定捲線器。"""

        return await self._update_owned(
            "gear_reels", GEAR_REEL_COLUMNS, user_id, reel_id, values, GearReelRecord, "reel"
        )

    async def delete_reel(self, user_id: UUID, reel_id: UUID) -> bool:
        """刪除登入使用者的指定捲線器。"""

        return await self._delete_owned("gear_reels", user_id, reel_id, "reel")

    # --- 路亞（gear_lures）---
    async def list_lures(self, user_id: UUID) -> list[GearLureRecord]:
        """讀取登入使用者的所有路亞。"""

        return await self._list_table(
            "gear_lures", GEAR_LURE_COLUMNS, user_id, GearLureRecord, "lure"
        )

    async def get_lure(self, user_id: UUID, lure_id: UUID) -> GearLureRecord | None:
        """讀取單筆屬於登入使用者的路亞。"""

        return await self._get_owned(
            "gear_lures", GEAR_LURE_COLUMNS, user_id, lure_id, GearLureRecord, "lure"
        )

    async def create_lure(self, user_id: UUID, values: dict[str, Any]) -> GearLureRecord:
        """為登入使用者新增一筆路亞。"""

        return await self._create_owned(
            "gear_lures", GEAR_LURE_COLUMNS, user_id, values, GearLureRecord, "lure"
        )

    async def update_lure(
        self, user_id: UUID, lure_id: UUID, values: dict[str, Any]
    ) -> GearLureRecord | None:
        """更新登入使用者的指定路亞。"""

        return await self._update_owned(
            "gear_lures", GEAR_LURE_COLUMNS, user_id, lure_id, values, GearLureRecord, "lure"
        )

    async def delete_lure(self, user_id: UUID, lure_id: UUID) -> bool:
        """刪除登入使用者的指定路亞；引用該路亞的套裝自動將 lure_id 清空。"""

        return await self._delete_owned("gear_lures", user_id, lure_id, "lure")

    # --- 套裝組合（gear_setups）---
    async def list_setups(self, user_id: UUID) -> list[GearSetupRecord]:
        """讀取登入使用者的所有套裝，主力套裝優先排列。"""

        return await self._list_table(
            "gear_setups",
            GEAR_SETUP_COLUMNS,
            user_id,
            GearSetupRecord,
            "gear setup",
            order="is_primary.desc,updated_at.desc,id.desc",
            limit="200",
        )

    async def get_setup(self, user_id: UUID, setup_id: UUID) -> GearSetupRecord | None:
        """讀取單筆屬於登入使用者的套裝。"""

        return await self._get_owned(
            "gear_setups", GEAR_SETUP_COLUMNS, user_id, setup_id, GearSetupRecord, "gear setup"
        )

    async def list_setups_using_column(
        self, user_id: UUID, column: str, item_id: UUID
    ) -> list[GearSetupRecord]:
        """查詢仍引用指定釣竿（rod_id）或捲線器（reel_id）的本人套裝清單。"""

        return self._parse_rows(
            await self._client.request(
                "GET",
                "gear_setups",
                params={
                    "select": GEAR_SETUP_COLUMNS,
                    "user_id": f"eq.{user_id}",
                    column: f"eq.{item_id}",
                    "order": "updated_at.desc,id.desc",
                    "limit": "200",
                },
            ),
            GearSetupRecord,
            "gear setup",
        )

    async def clear_primary_setup(self, user_id: UUID, *, exclude_id: UUID | None = None) -> None:
        """取消該使用者既有主力套裝的 is_primary 旗標，避免觸發唯一索引衝突。"""

        params = {
            "user_id": f"eq.{user_id}",
            "is_primary": "eq.true",
        }
        if exclude_id is not None:
            params["id"] = f"neq.{exclude_id}"
        await self._client.request(
            "PATCH",
            "gear_setups",
            params=params,
            json={"is_primary": False},
        )

    async def create_setup(self, user_id: UUID, values: dict[str, Any]) -> GearSetupRecord:
        """為登入使用者建立套裝並回傳含三類單品參考的紀錄。"""

        return await self._create_owned(
            "gear_setups", GEAR_SETUP_COLUMNS, user_id, values, GearSetupRecord, "gear setup"
        )

    async def update_setup(
        self, user_id: UUID, setup_id: UUID, values: dict[str, Any]
    ) -> GearSetupRecord | None:
        """更新登入使用者的指定套裝。"""

        return await self._update_owned(
            "gear_setups",
            GEAR_SETUP_COLUMNS,
            user_id,
            setup_id,
            values,
            GearSetupRecord,
            "gear setup",
        )

    async def delete_setup(self, user_id: UUID, setup_id: UUID) -> bool:
        """刪除登入使用者的指定套裝；關聯魚獲由外鍵自動解除綁定。"""

        return await self._delete_owned("gear_setups", user_id, setup_id, "gear setup")

    async def list_bound_catch_stats(self, user_id: UUID) -> list[dict[str, Any]]:
        """讀取登入者已發布且有綁定套裝的魚獲統計列，用於彙整尾數與代表魚種。"""

        rows = await self._client.request(
            "GET",
            "catch_logs",
            params={
                "select": CATCH_STATS_COLUMNS,
                "user_id": f"eq.{user_id}",
                "status": "eq.ready",
                "gear_setup_id": "not.is.null",
                "limit": "5000",
            },
        )
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise DatabaseUnavailableError("Supabase returned invalid gear catch stats rows.")
        return rows


def dump_model(model: BaseModel, *, exclude_unset: bool = False) -> dict[str, Any]:
    """將 Pydantic 模型轉為可送往 PostgREST 的 JSON 字典。"""

    return model.model_dump(mode="json", exclude_unset=exclude_unset)
