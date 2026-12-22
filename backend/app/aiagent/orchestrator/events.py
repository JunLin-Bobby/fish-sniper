"""AgentOrchestrator 對外發出的標準串流事件模型（供路由層轉為 SSE）。"""

from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.aiagent.memory.quota import QuotaSnapshot
from app.aiagent.tools.registry import ToolUiTrace

AgentErrorCode = Literal[
    "quota_exceeded",
    "rate_limited",
    "llm_unavailable",
    "timeout",
    "content_blocked",
    "service_unconfigured",
    "internal_error",
]


# =============================================================================
# 代理內部串流事件模型（AgentEvent）
# 用途：隔離 Orchestrator 推論迴圈與 HTTP SSE 格式，統一對外輸出的五種事件結構。
# 串接模組：
#   - 產出方：orchestrator.py（AgentOrchestrator.run_chat、run_daily_brief）。
#   - 消費方：未來 router.py 將每顆事件序列化為 SSE（event + data）推送給前端。
#   - 依賴方：tools/registry.py（ToolUiTrace）、quota.py（QuotaSnapshot）。
# 模型職責：
#   - AgentToolStartedEvent: 通知前端某步驟工具開始執行與精簡查詢參數。
#   - AgentToolFinishedEvent: 通知前端某步驟工具完成並附帶安全 ToolUiTrace。
#   - AgentTextDeltaEvent: 即時推送模型產出的增量文字片段。
#   - AgentDoneEvent: 宣告整次請求正常完成，附帶 message_id、快取狀態、完整軌跡與剩餘額度。
#   - AgentErrorEvent: 通知前端模型失敗、逾時或安全攔截的安全錯誤碼與多語系鍵。
# =============================================================================
class AgentToolStartedEvent(BaseModel):
    """工具開始執行前發出的進度事件。"""

    model_config = ConfigDict(extra="forbid")

    event: Literal["tool_started"] = "tool_started"
    step: int = Field(ge=1)
    tool_name: str = Field(min_length=1)
    i18n_key: str = Field(min_length=1)
    params_summary: dict[str, Any] = Field(default_factory=dict)


class AgentToolFinishedEvent(BaseModel):
    """單一工具執行完畢後發出的查證結果事件。"""

    model_config = ConfigDict(extra="forbid")

    event: Literal["tool_finished"] = "tool_finished"
    step: int = Field(ge=1)
    trace: ToolUiTrace


class AgentTextDeltaEvent(BaseModel):
    """模型生成的即時文字增量事件。"""

    model_config = ConfigDict(extra="forbid")

    event: Literal["text_delta"] = "text_delta"
    text: str


class AgentDoneEvent(BaseModel):
    """整次代理請求成功完成時的結尾事件。"""

    model_config = ConfigDict(extra="forbid")

    event: Literal["done"] = "done"
    message_id: str | None = None
    cached: bool = False
    trace: list[ToolUiTrace] = Field(default_factory=list)
    quota: QuotaSnapshot | None = None


class AgentErrorEvent(BaseModel):
    """模型呼叫失敗、逾時或遭安全攔截時發出的終止事件。"""

    model_config = ConfigDict(extra="forbid")

    event: Literal["error"] = "error"
    code: AgentErrorCode
    message_key: str = Field(min_length=1)
    retry_after_seconds: int | None = Field(default=None, ge=0)


AgentEvent = Annotated[
    AgentToolStartedEvent
    | AgentToolFinishedEvent
    | AgentTextDeltaEvent
    | AgentDoneEvent
    | AgentErrorEvent,
    Field(discriminator="event"),
]
