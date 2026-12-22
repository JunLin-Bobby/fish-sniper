"""AI 策略代理的唯讀工具模組與預設註冊表組裝入口。"""

from app.aiagent.tools.catch_log_tools import (
    CatchLogReadProtocol,
    make_catch_log_detail_tool,
    make_nearby_catch_logs_tool,
    make_search_catch_logs_tool,
)
from app.aiagent.tools.context import SelectedLocation, ToolContext
from app.aiagent.tools.registry import (
    ToolExecutor,
    ToolOutput,
    ToolRegistry,
    ToolSpec,
    ToolStatus,
    ToolUiTrace,
)
from app.aiagent.tools.species_tools import FishSpeciesReadProtocol, make_fish_species_tool
from app.aiagent.tools.weather_tools import (
    ForecastServiceProtocol,
    LocationSearchProtocol,
    make_location_search_tool,
    make_weather_forecast_tool,
)


# =============================================================================
# 預設工具註冊表組裝入口
# 用途：將 6 個唯讀工具一次註冊進 ToolRegistry，避免組裝層重複列舉每個工廠函式。
# 串接模組：
#   - 呼叫方：未來 aiagent/dependencies.py 傳入專案真實服務；test_tools.py 傳入假服務。
#   - 依賴方：weather_tools.py、catch_log_tools.py、species_tools.py、registry.py。
# 函式職責：
#   - build_default_tool_registry: 建立 6 個 ToolSpec 並回傳已註冊完成的 ToolRegistry。
# =============================================================================
def build_default_tool_registry(
    *,
    forecast_service: ForecastServiceProtocol,
    weather_service: LocationSearchProtocol,
    catch_log_service: CatchLogReadProtocol,
    species_repo: FishSpeciesReadProtocol,
) -> ToolRegistry:
    """一次組裝並註冊 FishSniper 第一版全部 6 個唯讀工具。"""

    return ToolRegistry(
        [
            make_weather_forecast_tool(forecast_service),
            make_location_search_tool(weather_service),
            make_search_catch_logs_tool(catch_log_service),
            make_nearby_catch_logs_tool(catch_log_service),
            make_catch_log_detail_tool(catch_log_service),
            make_fish_species_tool(species_repo),
        ]
    )


__all__ = [
    "SelectedLocation",
    "ToolContext",
    "ToolExecutor",
    "ToolOutput",
    "ToolRegistry",
    "ToolSpec",
    "ToolStatus",
    "ToolUiTrace",
    "build_default_tool_registry",
    "make_catch_log_detail_tool",
    "make_fish_species_tool",
    "make_location_search_tool",
    "make_nearby_catch_logs_tool",
    "make_search_catch_logs_tool",
    "make_weather_forecast_tool",
]
