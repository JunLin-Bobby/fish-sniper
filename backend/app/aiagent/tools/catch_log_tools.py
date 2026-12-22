"""私人魚獲查詢唯讀工具（搜尋、附近標記與單筆詳情）。"""

from __future__ import annotations

import math
from datetime import datetime, time, timedelta
from typing import Any, Protocol, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.aiagent.lib.record_summaries import format_species_name, summarize_catch_log
from app.aiagent.tools.context import TAIPEI_TZ, Locale, ToolContext
from app.aiagent.tools.registry import ToolOutput, ToolSpec, ToolUiTrace
from app.catch_logs.schemas import CatchLogPage, CatchLogRecord, CatchMapPage, CatchMapQuery
from app.catch_logs.service import CatchLogNotFoundError

SEARCH_NOTES_MAX_CHARS = 200
DETAIL_NOTES_MAX_CHARS = 400
EARTH_RADIUS_KM = 6371.0088
KM_PER_LAT_DEGREE = 111.32
MAX_MAP_CANDIDATES = 100


# =============================================================================
# 魚獲服務唯讀依賴協定（Protocol）
# 用途：限制工具層只能呼叫三個唯讀查詢方法，不暴露新增、修改、刪除或照片連結介面。
# 串接模組：
#   - 正式實作：catch_logs/service.py（CatchLogService）。
#   - 測試實作：tests/aiagent/test_tools.py（FakeCatchLogService）。
# 方法職責：
#   - list_for_user: 依 user_id、關鍵字與時間範圍查詢已發布魚獲。
#   - list_map_markers: 依 user_id 與經緯度視野查詢含座標的魚獲標記。
#   - get_for_user: 依 user_id 與 log_id 讀取單筆魚獲；非本人或查無時拋出 CatchLogNotFoundError。
# =============================================================================
class CatchLogReadProtocol(Protocol):
    """宣告魚獲工具只需要這三個唯讀查詢方法，方便正式環境接入 CatchLogService 與測試替換。"""

    async def list_for_user(
        self,
        user_id: UUID,
        *,
        limit: int,
        offset: int,
        q: str = "",
        caught_from: datetime | None = None,
        caught_before: datetime | None = None,
    ) -> CatchLogPage:
        """依關鍵字與時間範圍查詢登入帳號的已發布魚獲。"""
        ...

    async def list_map_markers(self, user_id: UUID, query: CatchMapQuery) -> CatchMapPage:
        """依地理視野查詢登入帳號已發布且含座標的魚獲標記。"""
        ...

    async def get_for_user(self, user_id: UUID, log_id: UUID) -> CatchLogRecord:
        """讀取單筆屬於登入帳號的已發布魚獲。"""
        ...


# =============================================================================
# 模型輸入參數規格（SearchMyCatchLogsArgs、GetNearbyCatchLogsArgs、GetCatchLogDetailArgs）
# 用途：定義魚獲查詢條件，一律設定 extra="forbid" 防止模型傳入 user_id 或未知欄位。
# 串接模組：由 registry.py（ToolRegistry.declarations、ToolExecutor.execute）自動使用。
# 模型職責：
#   - SearchMyCatchLogsArgs: 驗證關鍵字、回溯天數（1–365）與筆數上限（1–15）。
#   - GetNearbyCatchLogsArgs: 驗證成對中心座標、搜尋半徑（0.5–50 km）與筆數上限（1–20）。
#   - GetCatchLogDetailArgs: 驗證單筆魚獲 UUID。
# =============================================================================


class SearchMyCatchLogsArgs(BaseModel):
    """按魚種、釣法或回溯天數查詢個人歷史魚獲的模型輸入參數。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    query: str | None = Field(
        default=None,
        max_length=60,
        description="魚種中英文名稱、別名或釣法關鍵字（如「黑鱸」、「路亞」、「手竿」）；省略則查最近紀錄。",
    )
    days_back: int | None = Field(
        default=None,
        ge=1,
        le=365,
        description="回溯查詢的天數範圍（1 至 365 天）；省略表示不限日期。",
    )
    limit: int = Field(
        default=10,
        ge=1,
        le=15,
        description="最多回傳的魚獲筆數（1 至 15）。",
    )


class GetNearbyCatchLogsArgs(BaseModel):
    """依座標與半徑查詢附近個人魚獲標記與魚種統計的模型輸入參數。"""

    model_config = ConfigDict(extra="forbid")

    latitude: float | None = Field(
        default=None,
        ge=-90,
        le=90,
        allow_inf_nan=False,
        description="中心點緯度；省略時預設使用使用者目前選定的地點。",
    )
    longitude: float | None = Field(
        default=None,
        ge=-180,
        le=180,
        allow_inf_nan=False,
        description="中心點經度；省略時預設使用使用者目前選定的地點。",
    )
    radius_km: float = Field(
        default=10.0,
        ge=0.5,
        le=50.0,
        allow_inf_nan=False,
        description="搜尋半徑（公里，0.5 至 50）。",
    )
    limit: int = Field(
        default=15,
        ge=1,
        le=20,
        description="最多回傳的最近標記筆數（1 至 20）。",
    )

    @model_validator(mode="after")
    def _validate_coordinate_pair(self) -> Self:
        """經緯度必須成對提供或成對省略。"""

        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("latitude and longitude must be provided together.")
        return self


class GetCatchLogDetailArgs(BaseModel):
    """讀取單筆本人魚獲完整釣法與備註的模型輸入參數。"""

    model_config = ConfigDict(extra="forbid")

    log_id: UUID = Field(
        description="魚獲紀錄 UUID，通常取自 get_nearby_catch_logs 或 search_my_catch_logs 的 id。",
    )


# =============================================================================
# 私人魚獲工具工廠函式
# 用途：透過閉包綁定魚獲服務，所有查詢固定使用 ctx.user_id 確保跨帳號資料隔離。
# 串接模組：由 tools/__init__.py 呼叫；依賴 catch_logs/schemas.py 與 catch_logs/service.py。
# 函式職責：
#   - make_search_catch_logs_tool: 建立 search_my_catch_logs；依條件查魚獲並回傳精簡明細。
#   - make_nearby_catch_logs_tool: 建立 get_nearby_catch_logs；依球面距離過濾標記並統計魚種。
#   - make_catch_log_detail_tool: 建立 get_catch_log_detail；讀單筆備註，查無或非本人回報 empty。
# =============================================================================


def make_search_catch_logs_tool(catch_log_service: CatchLogReadProtocol) -> ToolSpec:
    """建立 search_my_catch_logs 唯讀工具規格。"""

    async def handle(args: SearchMyCatchLogsArgs, ctx: ToolContext) -> ToolOutput:
        """強制以 ctx.user_id 查詢個人魚獲並瘦身輸出（不含照片連結與 user_id）。"""

        caught_from: datetime | None = None
        if args.days_back is not None:
            start_day = ctx.effective_today - timedelta(days=args.days_back)
            caught_from = datetime.combine(start_day, time.min, tzinfo=TAIPEI_TZ)

        query_text = args.query or ""
        page = await catch_log_service.list_for_user(
            ctx.user_id,
            limit=args.limit,
            offset=0,
            q=query_text,
            caught_from=caught_from,
        )

        if not page.items:
            return ToolOutput(
                for_llm={
                    "status": "empty",
                    "items": [],
                    "returned_count": 0,
                    "has_more": False,
                    "note": "使用者目前沒有符合條件的歷史魚獲，請勿編造紀錄。",
                },
                for_ui=ToolUiTrace(
                    tool_name="search_my_catch_logs",
                    status="empty",
                    i18n_key="ai.trace.catch_logs",
                    display_data={
                        "query": query_text or None,
                        "days_back": args.days_back,
                        "count": 0,
                    },
                ),
            )

        items = [
            summarize_catch_log(record, ctx.locale, max_notes_chars=SEARCH_NOTES_MAX_CHARS)
            for record in page.items
        ]
        log_ids = [str(record.id) for record in page.items]

        return ToolOutput(
            for_llm={
                "status": "ok",
                "returned_count": len(items),
                "has_more": page.has_more,
                "items": items,
            },
            for_ui=ToolUiTrace(
                tool_name="search_my_catch_logs",
                status="ok",
                i18n_key="ai.trace.catch_logs",
                display_data={
                    "query": query_text or None,
                    "days_back": args.days_back,
                    "count": len(items),
                },
                referenced_catch_log_ids=log_ids,
            ),
        )

    return ToolSpec(
        name="search_my_catch_logs",
        description=(
            "依魚種名稱、釣法關鍵字或最近天數搜尋登入使用者的私人魚獲紀錄（含尺寸、釣法、綁定裝備套裝與路亞、以及作釣備註）。"
            "適合回答「最近釣況如何」、「以前用什麼餌釣的」、「某種魚怎麼釣」、「常用釣法經驗」等問題。"
        ),
        args_model=SearchMyCatchLogsArgs,
        handler=handle,
        i18n_key="ai.trace.catch_logs",
    )


def make_nearby_catch_logs_tool(catch_log_service: CatchLogReadProtocol) -> ToolSpec:
    """建立 get_nearby_catch_logs 唯讀工具規格。"""

    async def handle(args: GetNearbyCatchLogsArgs, ctx: ToolContext) -> ToolOutput:
        """依經緯度包圍盒撈出本人標記，再用 Haversine 球面距離過濾並彙整魚種統計。"""

        latitude, longitude, location_name = _resolve_nearby_center(args, ctx)
        if latitude is None or longitude is None:
            return ToolOutput(
                for_llm={
                    "status": "missing_location",
                    "message": (
                        "No target coordinates available. Ask the user to select a fishing spot "
                        "or call search_location first."
                    ),
                },
                for_ui=ToolUiTrace(
                    tool_name="get_nearby_catch_logs",
                    status="missing_location",
                    i18n_key="ai.trace.nearby_catches",
                    display_data={"radius_km": args.radius_km},
                ),
            )

        west, south, east, north = _bounding_box(latitude, longitude, args.radius_km)
        map_query = CatchMapQuery(
            west=west,
            south=south,
            east=east,
            north=north,
            limit=MAX_MAP_CANDIDATES,
            offset=0,
        )
        page = await catch_log_service.list_map_markers(ctx.user_id, map_query)

        within_radius: list[tuple[Any, float]] = []
        for marker in page.items:
            dist_km = _haversine_km(
                latitude,
                longitude,
                marker.location.latitude,
                marker.location.longitude,
            )
            if dist_km <= args.radius_km:
                within_radius.append((marker, dist_km))

        if not within_radius:
            return ToolOutput(
                for_llm={
                    "status": "empty",
                    "center": {
                        "name": location_name,
                        "latitude": round(latitude, 4),
                        "longitude": round(longitude, 4),
                    },
                    "radius_km": args.radius_km,
                    "total_matched": 0,
                    "species_summary": [],
                    "items": [],
                    "note": "使用者目前在此範圍內沒有歷史魚獲紀錄，請勿編造紀錄。",
                },
                for_ui=ToolUiTrace(
                    tool_name="get_nearby_catch_logs",
                    status="empty",
                    i18n_key="ai.trace.nearby_catches",
                    display_data={
                        "location_name": location_name,
                        "radius_km": args.radius_km,
                        "count": 0,
                    },
                ),
            )

        species_summary = _aggregate_species_summary(within_radius, ctx.locale)
        selected = within_radius[: args.limit]
        items = [
            {
                "id": str(marker.id),
                "caught_at": marker.caught_at.isoformat(),
                "species_name": format_species_name(marker.species, ctx.locale),
                "distance_km": round(dist_km, 2),
            }
            for marker, dist_km in selected
        ]
        log_ids = [str(marker.id) for marker, _ in selected]

        return ToolOutput(
            for_llm={
                "status": "ok",
                "center": {
                    "name": location_name,
                    "latitude": round(latitude, 4),
                    "longitude": round(longitude, 4),
                },
                "radius_km": args.radius_km,
                "total_matched": len(within_radius),
                "has_more_in_box": page.has_more,
                "species_summary": species_summary,
                "items": items,
            },
            for_ui=ToolUiTrace(
                tool_name="get_nearby_catch_logs",
                status="ok",
                i18n_key="ai.trace.nearby_catches",
                display_data={
                    "location_name": location_name,
                    "radius_km": args.radius_km,
                    "count": len(within_radius),
                },
                referenced_catch_log_ids=log_ids,
            ),
        )

    return ToolSpec(
        name="get_nearby_catch_logs",
        description=(
            "查詢指定座標半徑內登入使用者的歷史魚獲標記與各魚種統計次數。"
            "適合評估某個釣點附近過去釣過什麼魚；若想看某筆標記的釣法與備註，"
            "可接著呼叫 get_catch_log_detail。"
        ),
        args_model=GetNearbyCatchLogsArgs,
        handler=handle,
        i18n_key="ai.trace.nearby_catches",
    )


def make_catch_log_detail_tool(catch_log_service: CatchLogReadProtocol) -> ToolSpec:
    """建立 get_catch_log_detail 唯讀工具規格，供模型讀取單筆標記的釣法與備註。"""

    async def handle(args: GetCatchLogDetailArgs, ctx: ToolContext) -> ToolOutput:
        """強制以 ctx.user_id 查詢單筆紀錄；查無或非本人一律回報 empty 不洩漏資訊。"""

        try:
            record = await catch_log_service.get_for_user(ctx.user_id, args.log_id)
        except CatchLogNotFoundError:
            return ToolOutput(
                for_llm={
                    "status": "empty",
                    "log_id": str(args.log_id),
                    "note": "找不到這筆個人魚獲紀錄。",
                },
                for_ui=ToolUiTrace(
                    tool_name="get_catch_log_detail",
                    status="empty",
                    i18n_key="ai.trace.catch_detail",
                    display_data={"found": False},
                ),
            )

        slim = summarize_catch_log(record, ctx.locale, max_notes_chars=DETAIL_NOTES_MAX_CHARS)
        return ToolOutput(
            for_llm={"status": "ok", "record": slim},
            for_ui=ToolUiTrace(
                tool_name="get_catch_log_detail",
                status="ok",
                i18n_key="ai.trace.catch_detail",
                display_data={"found": True, "species_name": slim["species_name"]},
                referenced_catch_log_ids=[str(record.id)],
            ),
        )

    return ToolSpec(
        name="get_catch_log_detail",
        description=(
            "依魚獲紀錄 UUID 讀取單筆登入使用者的完整魚獲文字明細"
            "（含釣法、尺寸、綁定裝備套裝與路亞、以及作釣備註）。"
            "適合在 get_nearby_catch_logs 找到關鍵標記後深入查看過去破龜細節。"
        ),
        args_model=GetCatchLogDetailArgs,
        handler=handle,
        i18n_key="ai.trace.catch_detail",
    )


# =============================================================================
# 地理計算與附近標記彙整純函式
# 用途：計算包圍盒與球面距離並彙整魚種統計；魚獲白名單由 lib/record_summaries.py 管理。
# 串接模組：由上方三個魚獲工具 handler 呼叫；支援 catch_logs/schemas.py（CatchMapQuery）。
# 函式職責：
#   - _resolve_nearby_center: 優先取 args 座標，省略時回退至 ToolContext.selected_location。
#   - _normalize_longitude: 將經度正規化至 [-180, 180] 以支援跨 180° 經線視野。
#   - _bounding_box: 由中心點與公里半徑計算 (west, south, east, north) 包圍盒。
#   - _haversine_km: 計算兩組經緯度間的大圓球面距離（公里）。
#   - _aggregate_species_summary: 依魚種分組統計釣獲次數與最近中魚時間。
# =============================================================================


def _resolve_nearby_center(
    args: GetNearbyCatchLogsArgs,
    ctx: ToolContext,
) -> tuple[float | None, float | None, str | None]:
    """優先使用顯式座標，否則回退至使用者畫面選定地點。"""

    if args.latitude is not None and args.longitude is not None:
        return args.latitude, args.longitude, None
    if ctx.selected_location is not None:
        return (
            ctx.selected_location.latitude,
            ctx.selected_location.longitude,
            ctx.selected_location.name,
        )
    return None, None, None


def _normalize_longitude(lon: float) -> float:
    """將經度正規化回 [-180, 180]，支援跨越 180° 經線的視野查詢。"""

    normalized = ((lon + 180.0) % 360.0) - 180.0
    if normalized == -180.0 and lon > 0:
        return 180.0
    return normalized


def _bounding_box(
    latitude: float,
    longitude: float,
    radius_km: float,
) -> tuple[float, float, float, float]:
    """由中心點與公里半徑換算 (west, south, east, north) 地理包圍盒。"""

    delta_lat = radius_km / KM_PER_LAT_DEGREE
    south = max(-89.9999, latitude - delta_lat)
    north = min(89.9999, latitude + delta_lat)
    if south >= north:
        south = max(-90.0, latitude - 0.01)
        north = min(90.0, latitude + 0.01)

    cos_lat = max(math.cos(math.radians(latitude)), 0.01)
    delta_lon = radius_km / (KM_PER_LAT_DEGREE * cos_lat)
    if delta_lon >= 179.9:
        return -180.0, south, 180.0, north

    west = _normalize_longitude(longitude - delta_lon)
    east = _normalize_longitude(longitude + delta_lon)
    return west, south, east, north


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """計算地球表面兩組經緯度間的大圓球面距離（公里）。"""

    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_KM * c


def _aggregate_species_summary(
    matches: list[tuple[Any, float]],
    locale: Locale,
) -> list[dict[str, Any]]:
    """將附近標記依魚種分組，彙整釣獲次數與最近一次中魚時間。"""

    stats: dict[str, dict[str, Any]] = {}
    fallback_label = "未指定魚種" if locale == "zh-TW" else "Unspecified"

    for marker, _ in matches:
        name = format_species_name(marker.species, locale) or fallback_label
        entry = stats.get(name)
        caught_at = marker.caught_at
        if entry is None:
            stats[name] = {
                "species_name": name,
                "count": 1,
                "latest_caught_at": caught_at,
            }
        else:
            entry["count"] += 1
            if caught_at > entry["latest_caught_at"]:
                entry["latest_caught_at"] = caught_at

    ordered = sorted(
        stats.values(),
        key=lambda item: (item["count"], item["latest_caught_at"]),
        reverse=True,
    )
    return [
        {
            "species_name": item["species_name"],
            "count": item["count"],
            "latest_caught_at": item["latest_caught_at"].isoformat(),
        }
        for item in ordered
    ]
