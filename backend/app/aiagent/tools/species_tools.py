"""官方魚種目錄唯讀工具。"""

from __future__ import annotations

from typing import Protocol

from pydantic import BaseModel, ConfigDict, Field

from app.aiagent.tools.context import ToolContext
from app.aiagent.tools.registry import ToolOutput, ToolSpec, ToolUiTrace
from app.fish_species.schemas import FishSpecies


# =============================================================================
# 官方魚種目錄唯讀協定（Protocol）
# 用途：宣告工具讀取啟用魚種目錄所需的最小方法，隔離資料庫實作。
# 串接模組：
#   - 正式實作：fish_species/supabase_repository.py（SupabaseFishSpeciesRepository）。
#   - 測試實作：tests/aiagent/test_tools.py（FakeSpeciesRepo）。
# 方法職責：
#   - list_active: 取得所有啟用中的官方魚種清單。
# =============================================================================
class FishSpeciesReadProtocol(Protocol):
    """宣告此工具只需要 list_active 方法來讀取官方啟用魚種清單。"""

    async def list_active(self) -> list[FishSpecies]:
        """取得目前啟用中的官方魚種清單。"""
        ...


# =============================================================================
# 模型輸入參數規格（ListOfficialFishSpeciesArgs）與工具工廠
# 用途：協助模型將台灣俗稱（如「吳郭魚」、「呆呆」）對應至正式魚種名稱，再查個人魚獲。
# 串接模組：由 tools/__init__.py 註冊；依賴 fish_species/schemas.py 與 registry.py。
# 元件職責：
#   - ListOfficialFishSpeciesArgs: 驗證選填的過濾關鍵字（上限 40 字）。
#   - make_fish_species_tool: 建立 list_official_fish_species；排除「不確定」並依名稱與別名過濾。
# =============================================================================
class ListOfficialFishSpeciesArgs(BaseModel):
    """查詢官方魚種名稱與別名對照表的模型輸入參數。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    keyword: str | None = Field(
        default=None,
        max_length=40,
        description="選填的魚種俗稱、中文或英文關鍵字（如「吳郭魚」、「呆呆」、「bass」）；省略則回傳全部官方魚種。",
    )


def make_fish_species_tool(species_repo: FishSpeciesReadProtocol) -> ToolSpec:
    """建立 list_official_fish_species 唯讀工具規格。"""

    async def handle(args: ListOfficialFishSpeciesArgs, _ctx: ToolContext) -> ToolOutput:
        """查詢啟用的官方魚種並依關鍵字過濾中英文名稱與別名。"""

        catalog = [item for item in await species_repo.list_active() if not item.is_unknown]
        keyword = args.keyword or ""
        if keyword:
            needle = keyword.casefold()
            matched = [
                item
                for item in catalog
                if any(
                    needle in text.casefold()
                    for text in (item.name_zh_tw, item.name_en, item.alias_zh_tw or "")
                )
            ]
        else:
            matched = catalog

        species_list = [
            {
                "name_zh_tw": item.name_zh_tw,
                "name_en": item.name_en,
                "alias_zh_tw": item.alias_zh_tw,
            }
            for item in matched
        ]
        status = "ok" if species_list else "empty"

        return ToolOutput(
            for_llm={
                "status": status,
                "keyword": keyword or None,
                "count": len(species_list),
                "species": species_list,
            },
            for_ui=ToolUiTrace(
                tool_name="list_official_fish_species",
                status=status,
                i18n_key="ai.trace.species",
                display_data={"keyword": keyword or None, "count": len(species_list)},
            ),
        )

    return ToolSpec(
        name="list_official_fish_species",
        description=(
            "查詢 FishSniper 官方淡水魚種的中英文正式名稱與台灣俗稱對照表。"
            "當使用者使用俗稱（如「吳郭魚」、「呆呆」）時，可先查出正式名稱再去搜尋個人魚獲。"
        ),
        args_model=ListOfficialFishSpeciesArgs,
        handler=handle,
        i18n_key="ai.trace.species",
    )
