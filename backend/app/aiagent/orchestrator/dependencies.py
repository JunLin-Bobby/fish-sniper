"""FastAPI 依賴組裝層：將 LLM、Tools、Memory、Quota 與既有服務串接成 Orchestrator。"""

from __future__ import annotations

import logging
from typing import Annotated

from fastapi import Depends, HTTPException

from app.aiagent.llm.gemini_client import GeminiLLMClient
from app.aiagent.memory.memory import AiMemoryService
from app.aiagent.memory.quota import AiQuotaGuard, InMemoryRpmLimiter
from app.aiagent.memory.supabase_repository import SupabaseAiRepository
from app.aiagent.orchestrator.orchestrator import AgentOrchestrator
from app.aiagent.tools import ToolExecutor, build_default_tool_registry
from app.catch_logs.dependencies import CatchLogServiceDependency
from app.core.config import Settings, get_settings
from app.db.client import create_supabase_rest_client
from app.db.errors import DatabaseConfigurationError
from app.fish_species.dependencies import FishSpeciesRepositoryDependency
from app.weather.dependencies import ForecastServiceDependency, WeatherServiceDependency

logger = logging.getLogger(__name__)

# =============================================================================
# 進程級共用物件（同 weather/dependencies.py 的 _shared_cache，跨請求保留狀態）
# 用途：在單一後端程序記憶體內跨請求保存 RPM 滑動視窗與對應的設定鍵。
# =============================================================================
_shared_rpm_limiter: InMemoryRpmLimiter | None = None
_shared_rpm_limit_value: int | None = None


# =============================================================================
# AI 代理依賴組裝工廠（供未來 router.py 透過 FastAPI Depends 注入）
# 用途：集中讀取 core/config.py 與既有模組依賴，不在 service 或 orchestrator 內讀環境變數。
# 串接模組：
#   - 消費方：未來 aiagent/router.py（純 CRUD 端點注入 Memory／Quota，串流端點注入 Orchestrator）。
#   - 依賴方：core/config.py、db/client.py、weather/dependencies.py、catch_logs/dependencies.py、
#             fish_species/dependencies.py、aiagent/{llm,tools,memory,orchestrator}。
# 函式職責：
#   - get_rpm_limiter: 取得或延遲初始化進程共用的 InMemoryRpmLimiter。
#   - get_llm_client: 依 Settings 建立 GeminiLLMClient（缺金鑰不阻礙非 AI 路由啟動）。
#   - get_ai_repository: 建立連接 SupabaseRestClient 的 SupabaseAiRepository。
#   - get_ai_quota_guard: 組合 InMemoryRpmLimiter 與 SupabaseAiRepository 成 AiQuotaGuard。
#   - get_ai_memory_service: 組合 Repository 與 CatchLogService（附件驗權預載）成 AiMemoryService。
#   - get_agent_orchestrator: 註冊 6 個真實唯讀工具並組裝完整 AgentOrchestrator。
# =============================================================================
def get_rpm_limiter(settings: Annotated[Settings, Depends(get_settings)]) -> InMemoryRpmLimiter:
    """回傳單一後端程序共用的每分鐘限流器；設定變更時重建以利測試。"""

    global _shared_rpm_limiter, _shared_rpm_limit_value
    if _shared_rpm_limiter is None or _shared_rpm_limit_value != settings.ai_rpm_limit:
        _shared_rpm_limiter = InMemoryRpmLimiter(max_requests=settings.ai_rpm_limit)
        _shared_rpm_limit_value = settings.ai_rpm_limit
    return _shared_rpm_limiter


def get_llm_client(settings: Annotated[Settings, Depends(get_settings)]) -> GeminiLLMClient:
    """依環境設定建立 GeminiLLMClient 實例。"""

    return GeminiLLMClient(
        api_key=settings.gemini_api_key,
        default_model=settings.gemini_model,
        timeout_seconds=settings.ai_llm_timeout_seconds,
    )


def get_ai_repository(
    settings: Annotated[Settings, Depends(get_settings)],
) -> SupabaseAiRepository:
    """建立存取 AI 三張資料表與 RPC 的 SupabaseAiRepository。"""

    try:
        return SupabaseAiRepository(create_supabase_rest_client(settings))
    except DatabaseConfigurationError as exc:
        logger.warning("AI database failed: category=configuration")
        raise HTTPException(
            status_code=503,
            detail="AI service storage is temporarily unavailable.",
        ) from exc


def get_ai_quota_guard(
    settings: Annotated[Settings, Depends(get_settings)],
    rpm_limiter: Annotated[InMemoryRpmLimiter, Depends(get_rpm_limiter)],
    repository: Annotated[SupabaseAiRepository, Depends(get_ai_repository)],
) -> AiQuotaGuard:
    """組裝同時具備記憶體 RPM 與資料庫 RPD 檢查的 AiQuotaGuard。"""

    return AiQuotaGuard(
        rpm_limiter=rpm_limiter,
        usage_repository=repository,
        daily_limit=settings.ai_rpd_limit,
    )


def get_ai_memory_service(
    settings: Annotated[Settings, Depends(get_settings)],
    repository: Annotated[SupabaseAiRepository, Depends(get_ai_repository)],
    catch_log_service: CatchLogServiceDependency,
) -> AiMemoryService:
    """組裝四層記憶協調服務，並注入 CatchLogService 供聊天室附件驗權預載。"""

    return AiMemoryService(
        repository=repository,
        catch_log_reader=catch_log_service,
        daily_brief_ttl_seconds=settings.ai_daily_brief_ttl_seconds,
    )


def get_agent_orchestrator(
    settings: Annotated[Settings, Depends(get_settings)],
    llm_client: Annotated[GeminiLLMClient, Depends(get_llm_client)],
    memory: Annotated[AiMemoryService, Depends(get_ai_memory_service)],
    quota_guard: Annotated[AiQuotaGuard, Depends(get_ai_quota_guard)],
    forecast_service: ForecastServiceDependency,
    weather_service: WeatherServiceDependency,
    catch_log_service: CatchLogServiceDependency,
    species_repo: FishSpeciesRepositoryDependency,
) -> AgentOrchestrator:
    """透過 build_default_tool_registry 掛載 6 個真實服務工具並組裝 AgentOrchestrator。"""

    registry = build_default_tool_registry(
        forecast_service=forecast_service,
        weather_service=weather_service,
        catch_log_service=catch_log_service,
        species_repo=species_repo,
    )
    executor = ToolExecutor(registry)
    return AgentOrchestrator(
        llm_client=llm_client,
        tool_registry=registry,
        tool_executor=executor,
        memory=memory,
        quota_guard=quota_guard,
        max_steps=settings.ai_max_steps,
        total_timeout_seconds=settings.ai_total_timeout_seconds,
    )


AiMemoryServiceDependency = Annotated[AiMemoryService, Depends(get_ai_memory_service)]
AiQuotaGuardDependency = Annotated[AiQuotaGuard, Depends(get_ai_quota_guard)]
AgentOrchestratorDependency = Annotated[AgentOrchestrator, Depends(get_agent_orchestrator)]
