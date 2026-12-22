"""天氣預報與地名搜尋唯讀工具。"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Literal, Protocol, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.aiagent.tools.context import TAIPEI_TZ, ToolContext
from app.aiagent.tools.registry import ToolOutput, ToolSpec, ToolUiTrace
from app.weather.schemas import DailyWeather, LocationSuggestion, WeatherHour

PRESSURE_TREND_THRESHOLD_HPA = 1.5
SAMPLE_HOUR_STEP = 3

PressureTrend = Literal["rising", "falling", "steady", "unknown"]


# =============================================================================
# 天氣與地名服務依賴協定（Protocol）
# 用途：宣告本檔案工具需要的非同步服務方法，隔離實作以便正式環境與測試替換。
# 串接模組：
#   - 正式實作：weather/cached_service.py（CachedForecastService）、weather/weather_service.py。
#   - 測試實作：tests/aiagent/test_tools.py（FakeWeatherBackend）。
# 方法職責：
#   - ForecastServiceProtocol.get_daily_weather: 查詢指定座標與日期的逐時預報（含快取）。
#   - LocationSearchProtocol.search_locations: 依地名關鍵字與語系查詢候選座標。
# =============================================================================
class ForecastServiceProtocol(Protocol):
    """宣告預報工具只需要服務提供 get_daily_weather 方法，不綁死特定實作類別。"""

    async def get_daily_weather(self, latitude: float, longitude: float, day: date) -> DailyWeather:
        """查詢指定座標與日期的逐時天氣與當日摘要。"""
        ...


class LocationSearchProtocol(Protocol):
    """地名搜尋工具依賴的最小非同步地名服務介面。"""

    async def search_locations(self, query: str, language: str) -> list[LocationSuggestion]:
        """依地名關鍵字回傳候選地點座標。"""
        ...


# =============================================================================
# 模型輸入參數規格（GetWeatherForecastArgs、SearchLocationArgs）
# 用途：定義 LLM 呼叫天氣與地名工具時可傳入的查詢參數，並以 extra="forbid" 拒絕多餘欄位。
# 串接模組：
#   - registry.py（ToolRegistry.declarations）從此類別產生 JSON Schema 給 llm-core。
#   - registry.py（ToolExecutor.execute）在執行工具前呼叫 model_validate() 驗證參數。
# 模型職責：
#   - GetWeatherForecastArgs: 驗證預報日期與成對經緯度（省略時回退至 ToolContext）。
#   - SearchLocationArgs: 驗證地名關鍵字（2–80 字）與回傳筆數上限（1–5）。
# =============================================================================


class GetWeatherForecastArgs(BaseModel):
    """查詢單日淡水釣魚天氣預報的模型輸入參數。"""

    model_config = ConfigDict(extra="forbid")

    day: date | None = Field(
        default=None,
        description=(
            "預報日期（YYYY-MM-DD，限今日起 7 天內）；"
            "省略時預設使用使用者目前選定的日期或今天。"
        ),
    )
    latitude: float | None = Field(
        default=None,
        ge=-90,
        le=90,
        allow_inf_nan=False,
        description="目標地點緯度；省略時預設使用使用者畫面目前選定的地點。",
    )
    longitude: float | None = Field(
        default=None,
        ge=-180,
        le=180,
        allow_inf_nan=False,
        description="目標地點經度；省略時預設使用使用者畫面目前選定的地點。",
    )

    @model_validator(mode="after")
    def _validate_coordinate_pair(self) -> Self:
        """經緯度必須成對提供或成對省略，拒絕半組座標。"""

        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("latitude and longitude must be provided together.")
        return self


class SearchLocationArgs(BaseModel):
    """依地名關鍵字查詢經緯度座標的模型輸入參數。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    query: str = Field(
        min_length=2,
        max_length=80,
        description="要查詢的水域、鄉鎮或城市名稱，例如「日月潭」、「石門水庫」或「台北」。",
    )
    limit: int = Field(
        default=5,
        ge=1,
        le=5,
        description="最多回傳的候選地點數量（1 至 5）。",
    )


# =============================================================================
# 天氣與地名工具工廠函式
# 用途：透過閉包綁定外部傳入的天氣／地名服務，產出可註冊至 ToolRegistry 的 ToolSpec。
# 串接模組：由 tools/__init__.py（build_default_tool_registry）呼叫；執行時讀取 context.py。
# 函式職責：
#   - make_weather_forecast_tool: 建立 get_weather_forecast；驗證 7 天範圍、呼叫預報並濃縮時段。
#   - make_location_search_tool: 建立 search_location；依語系查地名，無結果回報 empty。
# =============================================================================


def make_weather_forecast_tool(forecast_service: ForecastServiceProtocol) -> ToolSpec:
    """建立 get_weather_forecast 唯讀工具規格，與首頁共用 CachedForecastService 快取。"""

    async def handle(args: GetWeatherForecastArgs, ctx: ToolContext) -> ToolOutput:
        """驗證日期與座標預設值、查詢預報並整理成供模型與前端使用的回傳結果。"""

        target_day = args.day or ctx.selected_date or ctx.effective_today
        today = ctx.effective_today
        max_day = today + timedelta(days=6)
        if not today <= target_day <= max_day:
            return ToolOutput(
                for_llm={
                    "status": "invalid_args",
                    "error_code": "date_out_of_range",
                    "message": (
                        f"Forecast date {target_day.isoformat()} is out of range. "
                        f"Supported range is {today.isoformat()} to {max_day.isoformat()}."
                    ),
                },
                for_ui=ToolUiTrace(
                    tool_name="get_weather_forecast",
                    status="invalid_args",
                    i18n_key="ai.trace.weather",
                    display_data={"date": target_day.isoformat(), "code": "date_out_of_range"},
                ),
            )

        latitude, longitude, location_name = _resolve_location(args, ctx)
        if latitude is None or longitude is None:
            return ToolOutput(
                for_llm={
                    "status": "missing_location",
                    "message": (
                        "No fishing location is selected and no coordinates were provided. "
                        "Ask the user to pick a location or specify a waterbody/city name."
                    ),
                },
                for_ui=ToolUiTrace(
                    tool_name="get_weather_forecast",
                    status="missing_location",
                    i18n_key="ai.trace.weather",
                    display_data={"date": target_day.isoformat()},
                ),
            )

        weather = await forecast_service.get_daily_weather(latitude, longitude, target_day)
        pressure_trend = _compute_pressure_trend(weather.hours)
        sampled_hours = _sample_hours(weather.hours)
        current_time_taipei = ctx.now.astimezone(TAIPEI_TZ).strftime("%Y-%m-%d %H:%M")

        return ToolOutput(
            for_llm={
                "status": "ok",
                "date": weather.date.isoformat(),
                "timezone": weather.timezone,
                "current_time_taipei": current_time_taipei,
                "location": {
                    "name": location_name,
                    "latitude": round(latitude, 4),
                    "longitude": round(longitude, 4),
                },
                "pressure_trend": pressure_trend,
                "summary": {
                    "weather_code": weather.summary.weather_code,
                    "temperature_min_c": weather.summary.temperature_min_c,
                    "temperature_max_c": weather.summary.temperature_max_c,
                    "precipitation_probability_max_pct": (
                        weather.summary.precipitation_probability_max_pct
                    ),
                    "wind_speed_max_mps": weather.summary.wind_speed_max_mps,
                    "wind_gusts_max_mps": weather.summary.wind_gusts_max_mps,
                },
                "hours": sampled_hours,
            },
            for_ui=ToolUiTrace(
                tool_name="get_weather_forecast",
                status="ok",
                i18n_key="ai.trace.weather",
                display_data={
                    "date": weather.date.isoformat(),
                    "location_name": location_name,
                    "pressure_trend": pressure_trend,
                },
            ),
        )

    return ToolSpec(
        name="get_weather_forecast",
        description=(
            "查詢指定地點與日期的淡水釣魚天氣預報（含當日高低溫、最大風速陣風、"
            "降雨機率、每 3 小時趨勢與氣壓變化）。"
            "僅支援今日起 7 天內；若使用者未指定新地點或日期，可省略參數自動採用目前畫面選擇。"
        ),
        args_model=GetWeatherForecastArgs,
        handler=handle,
        i18n_key="ai.trace.weather",
    )


def make_location_search_tool(weather_service: LocationSearchProtocol) -> ToolSpec:
    """建立 search_location 唯讀工具規格，供模型將使用者口述地名解析為精準座標。"""

    async def handle(args: SearchLocationArgs, ctx: ToolContext) -> ToolOutput:
        """依地名查詢座標候選清單；查無結果時回報 empty 且禁止捏造座標。"""

        language = "zh" if ctx.locale == "zh-TW" else "en"
        results = await weather_service.search_locations(args.query, language)
        trimmed = results[: args.limit]
        if not trimmed:
            return ToolOutput(
                for_llm={
                    "status": "empty",
                    "query": args.query,
                    "locations": [],
                    "note": (
                        "No matching locations were found. Ask the user to clarify the city or "
                        "select a spot on the map instead of guessing coordinates."
                    ),
                },
                for_ui=ToolUiTrace(
                    tool_name="search_location",
                    status="empty",
                    i18n_key="ai.trace.location",
                    display_data={"query": args.query, "count": 0},
                ),
            )

        locations = [
            {
                "name": item.name,
                "region": item.region,
                "country": item.country,
                "latitude": round(item.latitude, 4),
                "longitude": round(item.longitude, 4),
            }
            for item in trimmed
        ]
        return ToolOutput(
            for_llm={
                "status": "ok",
                "query": args.query,
                "locations": locations,
            },
            for_ui=ToolUiTrace(
                tool_name="search_location",
                status="ok",
                i18n_key="ai.trace.location",
                display_data={
                    "query": args.query,
                    "count": len(locations),
                    "top_name": locations[0]["name"],
                },
            ),
        )

    return ToolSpec(
        name="search_location",
        description=(
            "將使用者提到的水域、鄉鎮或城市名稱轉成經緯度座標候選清單。"
            "當使用者詢問特定新地點（非目前畫面選定釣點）時，應先呼叫此工具定位，再查天氣或附近魚獲。"
        ),
        args_model=SearchLocationArgs,
        handler=handle,
        i18n_key="ai.trace.location",
    )


# =============================================================================
# 天氣資料處理純函式
# 用途：處理座標預設回退、逐時預報抽樣與氣壓趨勢判斷，不依賴外部 I/O。
# 串接模組：由 make_weather_forecast_tool 內部 handle() 呼叫。
# 函式職責：
#   - _resolve_location: 優先取 args 座標；省略時改取 ToolContext.selected_location。
#   - _sample_hours: 每 3 小時抽樣一筆代表時段，縮減送給模型的 Token 數量。
#   - _compute_pressure_trend: 比較當日前段與後段平均氣壓差，判定 rising／falling／steady。
# =============================================================================


def _resolve_location(
    args: GetWeatherForecastArgs,
    ctx: ToolContext,
) -> tuple[float | None, float | None, str | None]:
    """優先採用模型顯式傳入的座標，省略時回退至使用者畫面選定的地點。"""

    if args.latitude is not None and args.longitude is not None:
        return args.latitude, args.longitude, None
    if ctx.selected_location is not None:
        return (
            ctx.selected_location.latitude,
            ctx.selected_location.longitude,
            ctx.selected_location.name,
        )
    return None, None, None


def _sample_hours(hours: list[WeatherHour]) -> list[dict[str, Any]]:
    """將逐時預報濃縮為每 3 小時代表時段，大幅節省模型 Token 同時保留全天節奏。"""

    sampled = [hour for hour in hours if hour.time.hour % SAMPLE_HOUR_STEP == 0]
    if not sampled:
        sampled = hours[::SAMPLE_HOUR_STEP]
    return [
        {
            "hour": hour.time.strftime("%H:%M"),
            "temp_c": hour.temperature_c,
            "pressure_hpa": hour.pressure_hpa,
            "rain_pct": hour.precipitation_probability_pct,
            "wind_mps": hour.wind_speed_mps,
            "wind_deg": hour.wind_direction_deg,
            "is_day": hour.is_day,
        }
        for hour in sampled
    ]


def _compute_pressure_trend(hours: list[WeatherHour]) -> PressureTrend:
    """比較當日前段與後段有效氣壓平均值，判斷氣壓為上升、下降或持平。"""

    pressures = [hour.pressure_hpa for hour in hours if hour.pressure_hpa is not None]
    if len(pressures) < 2:
        return "unknown"
    split = max(1, len(pressures) // 3)
    early_avg = sum(pressures[:split]) / split
    late_avg = sum(pressures[-split:]) / split
    delta = late_avg - early_avg
    if delta >= PRESSURE_TREND_THRESHOLD_HPA:
        return "rising"
    if delta <= -PRESSURE_TREND_THRESHOLD_HPA:
        return "falling"
    return "steady"
