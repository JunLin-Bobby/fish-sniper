"""將站內魚獲與裝備紀錄裁切為給 LLM 閱讀的安全白名單摘要（排除 user_id 與照片）。"""

from __future__ import annotations

from typing import Any, Literal

from app.catch_logs.schemas import CatchLogRecord
from app.fish_species.schemas import FishSpecies
from app.gear.schemas import GearSetupSummary

SummaryLocale = Literal["zh-TW", "en"]


# =============================================================================
# LLM 安全資料裁切純函式（record_summaries）
# 用途：集中管理送給 LLM 的魚獲與裝備白名單欄位，確保工具層與記憶層使用同一份規則，
#       絕不洩漏 user_id、照片 signed URL 或 Storage 路徑。
# 串接模組：
#   - 呼叫方：aiagent/tools/catch_log_tools.py、aiagent/memory/memory.py。
#   - 依賴方：catch_logs/schemas.py、fish_species/schemas.py、gear/schemas.py。
# 函式職責：
#   - format_species_name: 依語系回傳繁中或英文魚種名稱。
#   - summarize_gear_setup: 萃取套裝名稱與釣竿／捲線器／路亞名稱白名單。
#   - summarize_catch_log: 將 CatchLogRecord 轉為給模型推理用的安全精簡字典。
# =============================================================================
def format_species_name(species: FishSpecies | None, locale: SummaryLocale) -> str | None:
    """依使用者語系回傳魚種名稱；未指定魚種時回傳 None。"""

    if species is None:
        return None
    return species.name_zh_tw if locale == "zh-TW" else species.name_en


def summarize_gear_setup(gear_setup: GearSetupSummary | None) -> dict[str, Any] | None:
    """將魚獲綁定的套裝摘要轉為給 LLM 閱讀的精簡裝備欄位。"""

    if gear_setup is None:
        return None
    return {
        "name": gear_setup.name,
        "rod_name": gear_setup.rod_name,
        "reel_name": gear_setup.reel_name,
        "lure_name": gear_setup.lure_name,
    }


def summarize_catch_log(
    record: CatchLogRecord,
    locale: SummaryLocale,
    *,
    max_notes_chars: int,
) -> dict[str, Any]:
    """依顯式白名單將單筆魚獲轉為安全精簡字典，排除 user_id 與任何照片連結。"""

    notes = record.notes
    if notes and len(notes) > max_notes_chars:
        notes = notes[:max_notes_chars].rstrip() + "…"

    location = (
        {
            "latitude": round(record.location.latitude, 4),
            "longitude": round(record.location.longitude, 4),
        }
        if record.location is not None
        else None
    )
    return {
        "id": str(record.id),
        "caught_at": record.caught_at.isoformat(),
        "species_name": format_species_name(record.species, locale),
        "fishing_method": record.fishing_method,
        "length_cm": record.length_cm,
        "weight_g": record.weight_g,
        "location": location,
        "gear_setup": summarize_gear_setup(record.gear_setup),
        "notes": notes,
    }
