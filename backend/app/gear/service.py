"""協調釣竿、捲線器、路亞與套裝組合的業務規則、刪除保護與實戰統計聚合。"""

import asyncio
from collections import Counter, defaultdict
from typing import Any
from uuid import UUID

from app.gear.schemas import (
    GearInventoryResponse,
    GearItemGroups,
    GearItemInUseError,
    GearLureCreate,
    GearLurePatch,
    GearLureRecord,
    GearLureRef,
    GearNotFoundError,
    GearReelCreate,
    GearReelPatch,
    GearReelRecord,
    GearReelRef,
    GearRodCreate,
    GearRodPatch,
    GearRodRecord,
    GearRodRef,
    GearSetupCreate,
    GearSetupPatch,
    GearSetupRecord,
    GearTopSpecies,
    GearValidationError,
)
from app.gear.supabase_repository import SupabaseGearRepository


# =============================================================================
# 業務協調層：GearService
# 依賴：app.gear.supabase_repository.SupabaseGearRepository
# 職責：
# - get_inventory: 並發讀取釣竿、捲線器、路亞、套裝與已發布魚獲，彙整戰果統計
# - create_rod / update_rod / delete_rod: 驗證克重區間與呎寸配對，保護套裝引用
# - create_reel / update_reel / delete_reel: 維護捲線器並保護套裝引用
# - create_lure / update_lure / delete_lure: 驗證長度與單位配對並允許自由刪除
# - create_setup / update_setup / delete_setup: 驗證三類單品擁有權與主力互斥
# =============================================================================
class GearService:
    """管理三類私人裝備與套裝組合的核心商業規則。"""

    def __init__(self, repository: SupabaseGearRepository) -> None:
        """注入 SupabaseGearRepository，不自行建立資料庫連線。"""

        self._repository = repository

    @staticmethod
    def _pick_top_species(counts: Counter[tuple[str, str]]) -> GearTopSpecies | None:
        """依釣獲次數由高到低選出代表魚種，同票時以繁中名稱穩定排序。"""

        if not counts:
            return None
        (name_zh_tw, name_en), _ = min(counts.items(), key=lambda pair: (-pair[1], pair[0][0]))
        return GearTopSpecies(name_zh_tw=name_zh_tw, name_en=name_en)

    @staticmethod
    def _aggregate_stats(
        setups: list[GearSetupRecord],
        catch_rows: list[dict[str, Any]],
    ) -> tuple[
        dict[UUID, int],
        dict[UUID, Counter[tuple[str, str]]],
        dict[UUID, int],
        dict[UUID, Counter[tuple[str, str]]],
        dict[UUID, int],
        dict[UUID, Counter[tuple[str, str]]],
        dict[UUID, int],
        dict[UUID, Counter[tuple[str, str]]],
    ]:
        """從已發布魚獲彙整套裝、釣竿、捲線器與路亞的尾數及代表魚種。"""

        setup_by_id = {setup.id: setup for setup in setups}
        setup_counts: dict[UUID, int] = defaultdict(int)
        setup_species: dict[UUID, Counter[tuple[str, str]]] = defaultdict(Counter)
        rod_counts: dict[UUID, int] = defaultdict(int)
        rod_species: dict[UUID, Counter[tuple[str, str]]] = defaultdict(Counter)
        reel_counts: dict[UUID, int] = defaultdict(int)
        reel_species: dict[UUID, Counter[tuple[str, str]]] = defaultdict(Counter)
        lure_counts: dict[UUID, int] = defaultdict(int)
        lure_species: dict[UUID, Counter[tuple[str, str]]] = defaultdict(Counter)

        for row in catch_rows:
            raw_setup_id = row.get("gear_setup_id")
            if not raw_setup_id:
                continue
            try:
                setup_id = UUID(str(raw_setup_id))
            except ValueError:
                continue
            setup = setup_by_id.get(setup_id)
            if setup is None:
                continue

            species_key: tuple[str, str] | None = None
            species = row.get("species")
            if isinstance(species, dict) and not species.get("is_unknown"):
                zh = str(species.get("name_zh_tw") or "").strip()
                en = str(species.get("name_en") or "").strip()
                if zh and en:
                    species_key = (zh, en)

            setup_counts[setup_id] += 1
            rod_counts[setup.rod_id] += 1
            reel_counts[setup.reel_id] += 1
            if setup.lure_id is not None:
                lure_counts[setup.lure_id] += 1

            if species_key:
                setup_species[setup_id][species_key] += 1
                rod_species[setup.rod_id][species_key] += 1
                reel_species[setup.reel_id][species_key] += 1
                if setup.lure_id is not None:
                    lure_species[setup.lure_id][species_key] += 1

        return (
            setup_counts,
            setup_species,
            rod_counts,
            rod_species,
            reel_counts,
            reel_species,
            lure_counts,
            lure_species,
        )

    async def get_inventory(self, user_id: UUID) -> GearInventoryResponse:
        """並發讀取三類單品、套裝與魚獲統計列，回傳裝備工作台完整快照。"""

        rods, reels, lures, setups, catch_rows = await asyncio.gather(
            self._repository.list_rods(user_id),
            self._repository.list_reels(user_id),
            self._repository.list_lures(user_id),
            self._repository.list_setups(user_id),
            self._repository.list_bound_catch_stats(user_id),
        )
        (
            setup_counts,
            setup_species,
            rod_counts,
            rod_species,
            reel_counts,
            reel_species,
            lure_counts,
            lure_species,
        ) = self._aggregate_stats(setups, catch_rows)

        rod_by_id = {item.id: item for item in rods}
        reel_by_id = {item.id: item for item in reels}
        lure_by_id = {item.id: item for item in lures}

        enriched_rods = [
            item.model_copy(
                update={
                    "catch_count": rod_counts.get(item.id, 0),
                    "top_species": self._pick_top_species(rod_species[item.id]),
                }
            )
            for item in rods
        ]
        enriched_reels = [
            item.model_copy(
                update={
                    "catch_count": reel_counts.get(item.id, 0),
                    "top_species": self._pick_top_species(reel_species[item.id]),
                }
            )
            for item in reels
        ]
        enriched_lures = [
            item.model_copy(
                update={
                    "catch_count": lure_counts.get(item.id, 0),
                    "top_species": self._pick_top_species(lure_species[item.id]),
                }
            )
            for item in lures
        ]
        enriched_setups = [
            setup.model_copy(
                update={
                    "rod": setup.rod
                    or (
                        GearRodRef.model_validate(rod_by_id[setup.rod_id].model_dump())
                        if setup.rod_id in rod_by_id
                        else None
                    ),
                    "reel": setup.reel
                    or (
                        GearReelRef.model_validate(reel_by_id[setup.reel_id].model_dump())
                        if setup.reel_id in reel_by_id
                        else None
                    ),
                    "lure": setup.lure
                    or (
                        GearLureRef.model_validate(lure_by_id[setup.lure_id].model_dump())
                        if setup.lure_id and setup.lure_id in lure_by_id
                        else None
                    ),
                    "catch_count": setup_counts.get(setup.id, 0),
                    "top_species": self._pick_top_species(setup_species[setup.id]),
                }
            )
            for setup in setups
        ]

        return GearInventoryResponse(
            items=GearItemGroups(rods=enriched_rods, reels=enriched_reels, lures=enriched_lures),
            setups=enriched_setups,
        )

    # --- 釣竿 ---
    async def create_rod(self, user_id: UUID, payload: GearRodCreate) -> GearRodRecord:
        """新增釣竿，由資料庫自動計算整數 length_cm。"""

        return await self._repository.create_rod(user_id, payload.model_dump(mode="json"))

    async def update_rod(
        self, user_id: UUID, rod_id: UUID, payload: GearRodPatch
    ) -> GearRodRecord:
        """部分更新釣竿，並在寫入前驗證合併後的克重上下限與呎寸配對。"""

        existing = await self._repository.get_rod(user_id, rod_id)
        if existing is None:
            raise GearNotFoundError()

        values = payload.model_dump(mode="json", exclude_unset=True)
        merged_min = (
            values["lure_weight_min_g"]
            if "lure_weight_min_g" in values
            else existing.lure_weight_min_g
        )
        merged_max = (
            values["lure_weight_max_g"]
            if "lure_weight_max_g" in values
            else existing.lure_weight_max_g
        )
        if merged_min is not None and merged_max is not None and merged_min > merged_max:
            raise GearValidationError("lure_weight_min_g cannot exceed lure_weight_max_g.")

        if "length_feet" in values and values["length_feet"] is None:
            values["length_inches"] = None
        merged_feet = values["length_feet"] if "length_feet" in values else existing.length_feet
        merged_inches = (
            values["length_inches"] if "length_inches" in values else existing.length_inches
        )
        if merged_feet is None and merged_inches is not None:
            raise GearValidationError("length_feet is required when length_inches is provided.")
        if merged_feet is not None and merged_inches is None:
            values["length_inches"] = 0

        record = await self._repository.update_rod(user_id, rod_id, values)
        if record is None:
            raise GearNotFoundError()
        return record

    async def delete_rod(self, user_id: UUID, rod_id: UUID) -> None:
        """刪除本人釣竿；若仍被套裝引用則回傳 409 並附帶套裝名稱。"""

        existing = await self._repository.get_rod(user_id, rod_id)
        if existing is None:
            raise GearNotFoundError()
        referencing = await self._repository.list_setups_using_column(user_id, "rod_id", rod_id)
        if referencing:
            raise GearItemInUseError([setup.name for setup in referencing])
        if not await self._repository.delete_rod(user_id, rod_id):
            raise GearNotFoundError()

    # --- 捲線器 ---
    async def create_reel(self, user_id: UUID, payload: GearReelCreate) -> GearReelRecord:
        """新增捲線器。"""

        return await self._repository.create_reel(user_id, payload.model_dump(mode="json"))

    async def update_reel(
        self, user_id: UUID, reel_id: UUID, payload: GearReelPatch
    ) -> GearReelRecord:
        """部分更新本人捲線器。"""

        record = await self._repository.update_reel(
            user_id,
            reel_id,
            payload.model_dump(mode="json", exclude_unset=True),
        )
        if record is None:
            raise GearNotFoundError()
        return record

    async def delete_reel(self, user_id: UUID, reel_id: UUID) -> None:
        """刪除本人捲線器；若仍被套裝引用則回傳 409 並附帶套裝名稱。"""

        existing = await self._repository.get_reel(user_id, reel_id)
        if existing is None:
            raise GearNotFoundError()
        referencing = await self._repository.list_setups_using_column(user_id, "reel_id", reel_id)
        if referencing:
            raise GearItemInUseError([setup.name for setup in referencing])
        if not await self._repository.delete_reel(user_id, reel_id):
            raise GearNotFoundError()

    # --- 路亞 ---
    async def create_lure(self, user_id: UUID, payload: GearLureCreate) -> GearLureRecord:
        """新增路亞，保留原輸入重量（g）與長度（cm / in）。"""

        return await self._repository.create_lure(user_id, payload.model_dump(mode="json"))

    async def update_lure(
        self, user_id: UUID, lure_id: UUID, payload: GearLurePatch
    ) -> GearLureRecord:
        """部分更新本人路亞，並維持 length_value 與 length_unit 成對一致。"""

        existing = await self._repository.get_lure(user_id, lure_id)
        if existing is None:
            raise GearNotFoundError()

        values = payload.model_dump(mode="json", exclude_unset=True)
        if "length_value" in values and values["length_value"] is None:
            values["length_unit"] = None
        merged_len = values["length_value"] if "length_value" in values else existing.length_value
        merged_unit = values["length_unit"] if "length_unit" in values else existing.length_unit
        if merged_len is not None and merged_unit is None:
            raise GearValidationError("length_unit is required when length_value is provided.")
        if merged_len is None and merged_unit is not None:
            values["length_unit"] = None

        record = await self._repository.update_lure(user_id, lure_id, values)
        if record is None:
            raise GearNotFoundError()
        return record

    async def delete_lure(self, user_id: UUID, lure_id: UUID) -> None:
        """刪除本人路亞；引用此路亞的套裝會由外鍵自動解除路亞槽。"""

        if not await self._repository.delete_lure(user_id, lure_id):
            raise GearNotFoundError()

    # --- 套裝組合 ---
    async def _validate_setup_refs(
        self,
        user_id: UUID,
        *,
        rod_id: UUID | None = None,
        reel_id: UUID | None = None,
        lure_id: UUID | None = None,
    ) -> None:
        """驗證套裝參照的釣竿、捲線器與選配路亞皆存在且屬於登入使用者。"""

        if rod_id is not None and await self._repository.get_rod(user_id, rod_id) is None:
            raise GearValidationError("Selected rod does not exist.")
        if reel_id is not None and await self._repository.get_reel(user_id, reel_id) is None:
            raise GearValidationError("Selected reel does not exist.")
        if lure_id is not None and await self._repository.get_lure(user_id, lure_id) is None:
            raise GearValidationError("Selected lure does not exist.")

    async def create_setup(self, user_id: UUID, payload: GearSetupCreate) -> GearSetupRecord:
        """驗證釣竿、捲線器與選配路亞擁有權後建立套裝。"""

        await self._validate_setup_refs(
            user_id,
            rod_id=payload.rod_id,
            reel_id=payload.reel_id,
            lure_id=payload.lure_id,
        )
        if payload.is_primary:
            await self._repository.clear_primary_setup(user_id)
        return await self._repository.create_setup(user_id, payload.model_dump(mode="json"))

    async def update_setup(
        self, user_id: UUID, setup_id: UUID, payload: GearSetupPatch
    ) -> GearSetupRecord:
        """更新本人套裝名稱、零件組合或主力旗標。"""

        existing = await self._repository.get_setup(user_id, setup_id)
        if existing is None:
            raise GearNotFoundError()
        await self._validate_setup_refs(
            user_id,
            rod_id=payload.rod_id if "rod_id" in payload.model_fields_set else None,
            reel_id=payload.reel_id if "reel_id" in payload.model_fields_set else None,
            lure_id=payload.lure_id if "lure_id" in payload.model_fields_set else None,
        )
        if payload.is_primary is True:
            await self._repository.clear_primary_setup(user_id, exclude_id=setup_id)
        record = await self._repository.update_setup(
            user_id,
            setup_id,
            payload.model_dump(mode="json", exclude_unset=True),
        )
        if record is None:
            raise GearNotFoundError()
        return record

    async def delete_setup(self, user_id: UUID, setup_id: UUID) -> None:
        """刪除本人套裝；關聯魚獲的 gear_setup_id 由資料庫外鍵自動清空。"""

        if not await self._repository.delete_setup(user_id, setup_id):
            raise GearNotFoundError()
