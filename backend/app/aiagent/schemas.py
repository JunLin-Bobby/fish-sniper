"""AI 代理對外 HTTP 請求／回應模型與 SSE 串流事件序列化工具。"""

from __future__ import annotations

import json
from datetime import date
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.aiagent.memory.quota import QuotaSnapshot
from app.aiagent.memory.supabase_repository import (
    AiMessageRecord,
    DailyBriefCacheRecord,
    MessageRole,
)
from app.aiagent.orchestrator.events import (
    AgentDoneEvent,
    AgentErrorEvent,
    AgentEvent,
    AgentTextDeltaEvent,
    AgentToolFinishedEvent,
    AgentToolStartedEvent,
)
from app.aiagent.tools.context import Locale, SelectedLocation
from app.aiagent.tools.registry import ToolUiTrace

MAX_CHAT_MESSAGE_CHARS = 1000
MAX_ATTACHED_CATCH_LOG_IDS = 3
MAX_LOCATION_NAME_CHARS = 120


# =============================================================================
# 對外 HTTP 請求模型（AiLocationInput、DailyBriefStreamRequest、ChatStreamRequest）
# 用途：在 API 入口層驗證所有前端送入的座標、日期、語系、提問長度與附件 UUID 上限。
# 串接模組：
#   - 消費方：aiagent/router.py（POST /daily-brief/stream、POST /chat/stream）。
#   - 依賴方：tools/context.py（Locale、SelectedLocation）。
# 模型職責：
#   - AiLocationInput: 驗證經緯度為有限數值與合理範圍，並轉成不可變的 SelectedLocation。
#   - DailyBriefStreamRequest: 驗證首頁當日建議的座標、日期、語系與強制重算旗標。
#   - ChatStreamRequest: 去除空白後驗證 1–1,000 字提問、選填地點／日期與最多 3 筆魚獲 UUID。
# =============================================================================
class AiLocationInput(BaseModel):
    """前端送入的釣點座標與選填地名，拒絕非有限數值與額外欄位。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    name: str | None = Field(default=None, max_length=MAX_LOCATION_NAME_CHARS)

    def to_selected_location(self) -> SelectedLocation:
        """將 API 請求座標轉為工具層使用的不可變 SelectedLocation。"""

        normalized_name = self.name if self.name else None
        return SelectedLocation(
            latitude=self.latitude,
            longitude=self.longitude,
            name=normalized_name,
        )


class DailyBriefStreamRequest(BaseModel):
    """POST /api/v1/ai/daily-brief/stream 的請求格式。"""

    model_config = ConfigDict(extra="forbid")

    location: AiLocationInput
    forecast_date: date
    locale: Locale = "zh-TW"
    force_refresh: bool = False


class ChatStreamRequest(BaseModel):
    """POST /api/v1/ai/chat/stream 的請求格式，去除首尾空白後須為 1–1,000 字元。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    message: str = Field(min_length=1, max_length=MAX_CHAT_MESSAGE_CHARS)
    locale: Locale = "zh-TW"
    selected_location: AiLocationInput | None = None
    selected_date: date | None = None
    attached_catch_log_ids: list[UUID] = Field(
        default_factory=list,
        max_length=MAX_ATTACHED_CATCH_LOG_IDS,
    )


# =============================================================================
# 對外 HTTP JSON 回應模型（快取查詢、歷史訊息分頁與前導錯誤回應）
# 用途：隔離資料庫原始紀錄與外部 API 契約，不向前端洩漏內部欄位或例外堆疊。
# 串接模組：
#   - 產出方：aiagent/router.py（GET /daily-brief、GET /messages、429／503 錯誤回應）。
#   - 依賴方：memory/quota.py（QuotaSnapshot）、memory/supabase_repository.py、tools/registry.py。
# 模型職責：
#   - DailyBriefResponseItem: 封裝有效當日建議快取內容、軌跡與到期時間。
#   - DailyBriefCacheResponse: 回傳當日建議（無快取時為 None）與當日額度快照。
#   - AiMessageItem: 封裝單筆對話歷史（不含 user_id），將 trace_summary 對外命名為 trace。
#   - AiMessagesResponse: 回傳分頁訊息清單、has_more 與當日額度快照。
#   - AiErrorResponse: 統一 429 額度超限與 503 服務未啟用的結構化錯誤回應。
# =============================================================================
class DailyBriefResponseItem(BaseModel):
    """單筆有效首頁當日建議快取的對外回應模型。"""

    model_config = ConfigDict(extra="forbid")

    content: str
    trace: list[ToolUiTrace] = Field(default_factory=list)
    forecast_date: date
    locale: Locale
    cached: bool = True
    created_at: AwareDatetime
    expires_at: AwareDatetime

    @classmethod
    def from_record(cls, record: DailyBriefCacheRecord) -> DailyBriefResponseItem:
        """將資料庫快取紀錄轉為對外回應模型。"""

        return cls(
            content=record.content,
            trace=list(record.trace_summary),
            forecast_date=record.forecast_date,
            locale=record.locale,
            cached=True,
            created_at=record.created_at,
            expires_at=record.expires_at,
        )


class DailyBriefCacheResponse(BaseModel):
    """GET /api/v1/ai/daily-brief 的回應格式；未命中快取時 brief 為 None。"""

    model_config = ConfigDict(extra="forbid")

    brief: DailyBriefResponseItem | None
    quota: QuotaSnapshot


class AiMessageItem(BaseModel):
    """單筆聊天歷史訊息的對外回應模型，不暴露內部 user_id。"""

    model_config = ConfigDict(extra="forbid")

    id: UUID
    role: MessageRole
    content: str
    trace: list[ToolUiTrace] = Field(default_factory=list)
    created_at: AwareDatetime

    @classmethod
    def from_record(cls, record: AiMessageRecord) -> AiMessageItem:
        """將資料庫 ai_messages 列轉為對外訊息模型。"""

        return cls(
            id=record.id,
            role=record.role,
            content=record.content,
            trace=list(record.trace_summary),
            created_at=record.created_at,
        )


class AiMessagesResponse(BaseModel):
    """GET /api/v1/ai/messages 的分頁回應格式。"""

    model_config = ConfigDict(extra="forbid")

    items: list[AiMessageItem]
    has_more: bool
    quota: QuotaSnapshot


class AiErrorResponse(BaseModel):
    """串流建立前遭限流（429）或服務未設定（503）時回傳的結構化錯誤模型。"""

    model_config = ConfigDict(extra="forbid")

    code: str
    message_key: str
    retry_after_seconds: int | None = None
    quota: QuotaSnapshot | None = None


# =============================================================================
# SSE 串流事件序列化函式（serialize_agent_event_to_sse）
# 用途：將 AgentOrchestrator 產出的內部 AgentEvent 轉為 08-e 規範的標準 SSE 文字框。
# 串接模組：
#   - 呼叫方：aiagent/router.py 的串流生成器。
#   - 依賴方：orchestrator/events.py（五種 AgentEvent 模型）。
# 函式職責：
#   - agent_event_payload: 依 08-e 契約轉成對外 JSON 字典（將 tool_finished 的 trace 攤平）。
#   - serialize_agent_event_to_sse: 產生單行 JSON 的 "event: ...\ndata: ...\n\n" SSE 區塊。
# =============================================================================
def agent_event_payload(event: AgentEvent) -> dict[str, object]:
    """將內部 AgentEvent 轉為符合 08-e 前端契約的 JSON payload 字典。"""

    if isinstance(event, AgentToolStartedEvent):
        return {
            "step": event.step,
            "tool_name": event.tool_name,
            "i18n_key": event.i18n_key,
            "params_summary": event.params_summary,
        }
    if isinstance(event, AgentToolFinishedEvent):
        return {
            "step": event.step,
            "tool_name": event.trace.tool_name,
            "status": event.trace.status,
            "i18n_key": event.trace.i18n_key,
            "display_data": event.trace.display_data,
            "referenced_catch_log_ids": event.trace.referenced_catch_log_ids,
        }
    if isinstance(event, AgentTextDeltaEvent):
        return {"text": event.text}
    if isinstance(event, AgentDoneEvent):
        return {
            "message_id": event.message_id,
            "cached": event.cached,
            "trace": [item.model_dump(mode="json") for item in event.trace],
            "quota": event.quota.model_dump(mode="json") if event.quota is not None else None,
        }
    if isinstance(event, AgentErrorEvent):
        payload: dict[str, object] = {
            "code": event.code,
            "message_key": event.message_key,
        }
        if event.retry_after_seconds is not None:
            payload["retry_after_seconds"] = event.retry_after_seconds
        return payload
    raise TypeError(f"Unsupported AgentEvent type: {type(event)!r}")


def serialize_agent_event_to_sse(event: AgentEvent) -> str:
    """將單顆 AgentEvent 格式化為標準 SSE 訊框（event 名稱＋單行 JSON data）。"""

    payload = agent_event_payload(event)
    data_line = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return f"event: {event.event}\ndata: {data_line}\n\n"
