"""AI 策略代理對外 FastAPI 路由：提供快取查詢、歷史分頁、清除對話與 SSE 串流端點。"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from datetime import date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import JSONResponse, StreamingResponse

from app.aiagent.memory.quota import QuotaExceededError
from app.aiagent.orchestrator.dependencies import (
    AgentOrchestratorDependency,
    AiMemoryServiceDependency,
    AiQuotaGuardDependency,
)
from app.aiagent.orchestrator.events import AgentErrorEvent, AgentEvent
from app.aiagent.schemas import (
    AiErrorResponse,
    AiMessageItem,
    AiMessagesResponse,
    ChatStreamRequest,
    DailyBriefCacheResponse,
    DailyBriefResponseItem,
    DailyBriefStreamRequest,
    serialize_agent_event_to_sse,
)
from app.aiagent.tools.context import TAIPEI_TZ, Locale, SelectedLocation, ToolContext
from app.auth.dependencies import CurrentUserDependency
from app.core.config import Settings, get_settings
from app.db.errors import DatabaseUnavailableError

logger = logging.getLogger(__name__)

# =============================================================================
# 路由常數與 SSE 回應標頭
# 用途：統一掛載於 /api/v1/ai，並為所有串流端點附上反向代理防緩衝標頭。
# =============================================================================
SSE_MEDIA_TYPE = "text/event-stream"
SSE_HEADERS = {
    "Cache-Control": "no-cache",
    "X-Accel-Buffering": "no",
}

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])


# =============================================================================
# 路由前導輔助函式（錯誤回應、串流包裝與時間上下文）
# 用途：在建立 SSE 串流前統一處理 503 未設定金鑰、429 額度超限與斷線回收。
# 串接模組：
#   - 呼叫方：下方五個 FastAPI 端點函式。
#   - 依賴方：schemas.py（AiErrorResponse、serialize_agent_event_to_sse）、memory/quota.py。
# 函式職責：
#   - _now_taipei: 取得含 Asia/Taipei 時區的當前時間供 ToolContext 與額度日期使用。
#   - _service_unconfigured_response: 缺少 GEMINI_API_KEY 時回傳 HTTP 503 JSON。
#   - _quota_exceeded_response: 觸發 RPM 或 RPD 上限時回傳 HTTP 429 JSON 與 Retry-After 標頭。
#   - _sse_event_stream: 將 AgentEvent 轉成 SSE 訊框，偵測斷線並關閉底層非同步生成器。
# =============================================================================
def _now_taipei() -> datetime:
    """回傳目前台北時區時間（含 tzinfo）。"""

    return datetime.now(TAIPEI_TZ)


def _service_unconfigured_response() -> JSONResponse:
    """當後端未設定 GEMINI_API_KEY 時回傳 HTTP 503 結構化錯誤。"""

    body = AiErrorResponse(
        code="service_unconfigured",
        message_key="ai.error.service_unconfigured",
    )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content=body.model_dump(mode="json", exclude_none=True),
    )


def _quota_exceeded_response(exc: QuotaExceededError) -> JSONResponse:
    """在進入代理迴圈前攔截 RPM 或 RPD 超額，直接回傳 HTTP 429 JSON。"""

    message_key = (
        "ai.error.rate_limited" if exc.code == "rate_limited" else "ai.error.quota_exceeded"
    )
    body = AiErrorResponse(
        code=exc.code,
        message_key=message_key,
        retry_after_seconds=exc.retry_after_seconds,
        quota=exc.quota,
    )
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content=body.model_dump(mode="json", exclude_none=True),
        headers={"Retry-After": str(exc.retry_after_seconds)},
    )


async def _sse_event_stream(
    request: Request,
    events: AsyncIterator[AgentEvent],
) -> AsyncIterator[str]:
    """將 Orchestrator 產出的 AgentEvent 序列化為 SSE，並於連線中斷時立即回收生成器。"""

    try:
        async for event in events:
            if await request.is_disconnected():
                break
            yield serialize_agent_event_to_sse(event)
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Unexpected error during AI SSE stream.")
        yield serialize_agent_event_to_sse(
            AgentErrorEvent(code="internal_error", message_key="ai.error.internal_error")
        )
    finally:
        aclose = getattr(events, "aclose", None)
        if callable(aclose):
            await aclose()


# =============================================================================
# 唯讀與 CRUD 端點（直接存取 Memory 與 QuotaGuard，不經由 Orchestrator 與 LLM）
# 用途：提供首頁快取查詢、單一對話視窗歷史分頁與清空對話紀錄。
# 串接模組：
#   - 依賴方：CurrentUserDependency、AiMemoryServiceDependency、AiQuotaGuardDependency。
# 端點職責：
#   - get_daily_brief: GET /api/v1/ai/daily-brief，僅讀快取與額度快照，不呼叫 LLM、不扣次數。
#   - list_messages: GET /api/v1/ai/messages，依 limit 與 before_id 向上分頁讀取對話。
#   - clear_messages: DELETE /api/v1/ai/messages，清空該帳號 ai_messages，不影響每日額度。
# =============================================================================
@router.get("/daily-brief", response_model=DailyBriefCacheResponse)
async def get_daily_brief(
    current_user: CurrentUserDependency,
    memory: AiMemoryServiceDependency,
    quota_guard: AiQuotaGuardDependency,
    latitude: Annotated[float, Query(ge=-90, le=90, allow_inf_nan=False)],
    longitude: Annotated[float, Query(ge=-180, le=180, allow_inf_nan=False)],
    forecast_date: Annotated[date, Query()],
    locale: Annotated[Locale, Query()] = "zh-TW",
) -> DailyBriefCacheResponse:
    """查詢目前地點、日期與語系是否存在有效且魚獲指紋一致的快取；不呼叫模型、不扣額度。"""

    ctx = ToolContext(
        user_id=current_user.id,
        locale=locale,
        now=_now_taipei(),
        selected_location=SelectedLocation(latitude=latitude, longitude=longitude),
        selected_date=forecast_date,
    )
    try:
        lookup, quota = await asyncio.gather(
            memory.lookup_daily_brief(
                ctx,
                latitude=latitude,
                longitude=longitude,
                forecast_date=forecast_date,
            ),
            quota_guard.get_snapshot(current_user.id, ctx.effective_today),
        )
    except DatabaseUnavailableError as exc:
        logger.warning("AI daily brief lookup failed: category=database_unavailable")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service storage is temporarily unavailable.",
        ) from exc

    brief = (
        DailyBriefResponseItem.from_record(lookup.record)
        if lookup.hit and lookup.record is not None
        else None
    )
    return DailyBriefCacheResponse(brief=brief, quota=quota)


@router.get("/messages", response_model=AiMessagesResponse)
async def list_messages(
    current_user: CurrentUserDependency,
    memory: AiMemoryServiceDependency,
    quota_guard: AiQuotaGuardDependency,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    before_id: Annotated[UUID | None, Query()] = None,
) -> AiMessagesResponse:
    """分頁讀取登入帳號於單一對話視窗的歷史訊息與當日剩餘額度。"""

    today = _now_taipei().date()
    try:
        page, quota = await asyncio.gather(
            memory.list_chat_history(current_user.id, limit=limit, before_id=before_id),
            quota_guard.get_snapshot(current_user.id, today),
        )
    except DatabaseUnavailableError as exc:
        logger.warning("AI message history query failed: category=database_unavailable")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service storage is temporarily unavailable.",
        ) from exc

    return AiMessagesResponse(
        items=[AiMessageItem.from_record(record) for record in page.items],
        has_more=page.has_more,
        quota=quota,
    )


@router.delete("/messages", status_code=status.HTTP_204_NO_CONTENT)
async def clear_messages(
    current_user: CurrentUserDependency,
    memory: AiMemoryServiceDependency,
) -> Response:
    """清空登入帳號的單一對話視窗紀錄，不重置每日額度且不影響魚獲資料。"""

    try:
        await memory.clear_chat_history(current_user.id)
    except DatabaseUnavailableError as exc:
        logger.warning("AI clear messages failed: category=database_unavailable")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service storage is temporarily unavailable.",
        ) from exc

    return Response(status_code=status.HTTP_204_NO_CONTENT)


# =============================================================================
# SSE 串流端點（經由入口檢查與 AgentOrchestrator 執行多輪工具與模型串流）
# 用途：提供首頁當日建議串流與 #ai 戰術對話串流，入口先攔截 503 與 429。
# 串接模組：
#   - 依賴方：CurrentUserDependency、Settings、AiMemoryServiceDependency、
#             AiQuotaGuardDependency、AgentOrchestratorDependency。
# 端點職責：
#   - stream_daily_brief: POST /api/v1/ai/daily-brief/stream，命中快取不扣額度，未命中才預佔額度。
#   - stream_chat: POST /api/v1/ai/chat/stream，先檢金鑰與預佔額度，再以 SSE 推送對話串流。
# =============================================================================
@router.post("/daily-brief/stream", response_model=None)
async def stream_daily_brief(
    request: Request,
    payload: DailyBriefStreamRequest,
    current_user: CurrentUserDependency,
    settings: Annotated[Settings, Depends(get_settings)],
    memory: AiMemoryServiceDependency,
    quota_guard: AiQuotaGuardDependency,
    orchestrator: AgentOrchestratorDependency,
) -> StreamingResponse | JSONResponse:
    """以 SSE 串流產生首頁當日建議；未過期且魚獲指紋一致的快取命中時不扣每日額度。"""

    if not settings.gemini_api_key.strip():
        return _service_unconfigured_response()

    selected_location = payload.location.to_selected_location()
    ctx = ToolContext(
        user_id=current_user.id,
        locale=payload.locale,
        now=_now_taipei(),
        selected_location=selected_location,
        selected_date=payload.forecast_date,
    )

    try:
        lookup = await memory.lookup_daily_brief(
            ctx,
            latitude=selected_location.latitude,
            longitude=selected_location.longitude,
            forecast_date=payload.forecast_date,
        )
        if not payload.force_refresh and lookup.hit and lookup.record is not None:
            quota_snapshot = await quota_guard.get_snapshot(current_user.id, ctx.effective_today)
        else:
            quota_snapshot = await quota_guard.check_and_reserve(
                current_user.id,
                ctx.effective_today,
            )
    except QuotaExceededError as exc:
        return _quota_exceeded_response(exc)
    except DatabaseUnavailableError as exc:
        logger.warning("AI daily brief stream precheck failed: category=database_unavailable")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service storage is temporarily unavailable.",
        ) from exc

    events = orchestrator.run_daily_brief(
        ctx,
        latitude=selected_location.latitude,
        longitude=selected_location.longitude,
        location_name=selected_location.name,
        forecast_date=payload.forecast_date,
        force_refresh=payload.force_refresh,
        prechecked_lookup=lookup,
        quota_snapshot=quota_snapshot,
    )
    return StreamingResponse(
        _sse_event_stream(request, events),
        media_type=SSE_MEDIA_TYPE,
        headers=SSE_HEADERS,
    )


@router.post("/chat/stream", response_model=None)
async def stream_chat(
    request: Request,
    payload: ChatStreamRequest,
    current_user: CurrentUserDependency,
    settings: Annotated[Settings, Depends(get_settings)],
    quota_guard: AiQuotaGuardDependency,
    orchestrator: AgentOrchestratorDependency,
) -> StreamingResponse | JSONResponse:
    """以 SSE 串流執行 #ai 單一對話視窗提問，支援最多 3 筆個人魚獲純文字附件。"""

    if not settings.gemini_api_key.strip():
        return _service_unconfigured_response()

    selected_location = (
        payload.selected_location.to_selected_location()
        if payload.selected_location is not None
        else None
    )
    ctx = ToolContext(
        user_id=current_user.id,
        locale=payload.locale,
        now=_now_taipei(),
        selected_location=selected_location,
        selected_date=payload.selected_date,
    )

    try:
        quota_snapshot = await quota_guard.check_and_reserve(
            current_user.id,
            ctx.effective_today,
        )
    except QuotaExceededError as exc:
        return _quota_exceeded_response(exc)
    except DatabaseUnavailableError as exc:
        logger.warning("AI chat stream quota check failed: category=database_unavailable")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service storage is temporarily unavailable.",
        ) from exc

    events = orchestrator.run_chat(
        ctx,
        payload.message,
        attached_catch_log_ids=payload.attached_catch_log_ids,
        quota_snapshot=quota_snapshot,
    )
    return StreamingResponse(
        _sse_event_stream(request, events),
        media_type=SSE_MEDIA_TYPE,
        headers=SSE_HEADERS,
    )
