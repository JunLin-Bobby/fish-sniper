from typing import Any
from uuid import UUID

from pydantic import ValidationError

from app.db.client import SupabaseRestClient
from app.db.errors import DatabaseUnavailableError
from app.fish_species.schemas import FishSpecies

SPECIES_COLUMNS = "id,name_zh_tw,name_en,alias_zh_tw,is_active,is_unknown"


class SupabaseFishSpeciesRepository:
    """只讀取官方目錄；新增、改名與停用由 migration 管理，不提供寫入 API。"""

    def __init__(self, client: SupabaseRestClient) -> None:
        """注入共用 Data API client，不在功能內保存連線設定或自行拼接 SQL。"""

        self._client = client

    @staticmethod
    def _parse_rows(rows: Any) -> list[FishSpecies]:
        """驗證供應商資料；錯誤不能被當作正常的空目錄。"""

        if not isinstance(rows, list):
            raise DatabaseUnavailableError("Invalid fish species response.")
        try:
            return [FishSpecies.model_validate(row) for row in rows]
        except ValidationError as error:
            raise DatabaseUnavailableError("Invalid fish species row.") from error

    async def list_active(self) -> list[FishSpecies]:
        """一次讀取有界的有效目錄，將同一份名稱交給前端搜尋及語言切換。"""

        return self._parse_rows(
            await self._client.request(
                "GET",
                "fish_species",
                params={
                    "select": SPECIES_COLUMNS,
                    "is_active": "eq.true",
                    "order": "sort_order.asc,id.asc",
                    "limit": "200",
                },
            )
        )

    async def list_searchable(self) -> list[FishSpecies]:
        """包含停用魚種，讓歷史紀錄仍可按原名稱搜尋。"""

        return self._parse_rows(await self._client.request(
            "GET", "fish_species", params={"select": SPECIES_COLUMNS, "limit": "1000"}
        ))

    async def get_by_id(self, species_id: UUID) -> FishSpecies | None:
        """包括停用項目，讓 service 區分有效選擇與既有歷史關聯。"""

        rows = self._parse_rows(
            await self._client.request(
                "GET",
                "fish_species",
                params={
                    "select": SPECIES_COLUMNS,
                    "id": f"eq.{species_id}",
                    "limit": "1",
                },
            )
        )
        return rows[0] if rows else None
