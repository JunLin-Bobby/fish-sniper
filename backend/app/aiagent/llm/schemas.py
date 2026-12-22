"""與供應商無關的 LLM 請求與串流事件資料契約。"""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field

ReasoningEffort = Literal["none", "low", "medium"]
FinishReason = Literal["stop", "tool_calls", "max_tokens", "safety"]


# =============================================================================
# 對話與工具迴圈訊息模型（LLMMessage）
# 用途：以四種固定角色描述送進模型的對話歷程，不綁定任何供應商格式。
# 串接模組：
#   - 建立方：未來 memory.py 與 orchestrator.py。
#   - 轉換方：gemini_client.py（_build_contents）將此清單轉為 Gemini Content。
# 模型職責：
#   - UserMessage: 使用者發出的單則文字提問。
#   - AssistantMessage: 模型先前產出的純文字回覆。
#   - ToolCallMessage: 模型在上一輪要求執行的工具呼叫（含 provider_signature 供回放）。
#   - ToolResultMessage: 後端 ToolExecutor 執行完畢後回傳給模型的結構化結果。
# =============================================================================
class UserMessage(BaseModel):
    """使用者發出的單則對話訊息。"""

    model_config = ConfigDict(extra="forbid")

    role: Literal["user"] = "user"
    content: str = Field(min_length=1)


class AssistantMessage(BaseModel):
    """模型先前產出的純文字回覆。"""

    model_config = ConfigDict(extra="forbid")

    role: Literal["assistant"] = "assistant"
    content: str


class ToolCallMessage(BaseModel):
    """模型先前要求執行工具的紀錄，用於多輪工具迴圈回放。"""

    model_config = ConfigDict(extra="forbid")

    role: Literal["tool_call"] = "tool_call"
    call_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    arguments: dict[str, Any] = Field(default_factory=dict)
    provider_signature: str | None = None


class ToolResultMessage(BaseModel):
    """工具執行完畢後回傳給模型的結構化結果（Observation）。"""

    model_config = ConfigDict(extra="forbid")

    role: Literal["tool_result"] = "tool_result"
    call_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    result: dict[str, Any]


LLMMessage = Annotated[
    UserMessage | AssistantMessage | ToolCallMessage | ToolResultMessage,
    Field(discriminator="role"),
]


# =============================================================================
# 單次模型呼叫輸入模型（LLMToolDeclaration、LLMRequest）
# 用途：打包系統提示詞、訊息清單、工具規格與推論參數，送給 LLMClient.stream_turn。
# 串接模組：
#   - tools/registry.py（ToolRegistry.declarations）產生 LLMToolDeclaration 清單。
#   - gemini_client.py（_build_config、_build_tools）讀取欄位轉成 Gemini 設定。
# 模型職責：
#   - LLMToolDeclaration: 描述單一工具的名稱、用途說明與 JSON Schema 參數規格。
#   - LLMRequest: 承載單次模型請求的全部輸入、工具清單與輸出上限。
# =============================================================================
class LLMToolDeclaration(BaseModel):
    """提供給模型參考的中性工具宣告，不含任何帳號或實作細節。"""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1)
    description: str = Field(min_length=1)
    parameters_json_schema: dict[str, Any] = Field(default_factory=dict)


class LLMRequest(BaseModel):
    """單次模型呼叫的標準化請求內容與推論設定。"""

    model_config = ConfigDict(extra="forbid")

    system_prompt: str = ""
    messages: list[LLMMessage] = Field(min_length=1)
    tools: list[LLMToolDeclaration] = Field(default_factory=list)
    model: str | None = None
    reasoning_effort: ReasoningEffort | None = None
    temperature: float | None = Field(default=None, ge=0.0, le=1.0, allow_inf_nan=False)
    max_output_tokens: int = Field(default=1024, gt=0, le=8192)


# =============================================================================
# 單次串流輸出事件模型（LLMUsage、LLMStreamEvent）
# 用途：統一模型串流輸出的事件格式，隔離各家 SDK 原始 chunk 結構。
# 串接模組：
#   - 產出方：gemini_client.py（_stream_once）透過 yield 逐顆送出事件。
#   - 消費方：未來 orchestrator.py 讀取事件以轉發 SSE 或觸發工具執行。
# 模型職責：
#   - LLMUsage: 記錄單次呼叫消耗的 input_tokens 與 output_tokens。
#   - TextDeltaEvent: 模型即時吐出的單段文字增量。
#   - ToolCallEvent: 模型要求執行的完整工具呼叫（分段參數已先組裝驗證完成）。
#   - TurnCompletedEvent: 單次呼叫的結尾事件，回報 finish_reason 與 usage。
# =============================================================================
class LLMUsage(BaseModel):
    """單次模型呼叫的 Token 用量統計。"""

    model_config = ConfigDict(extra="forbid")

    input_tokens: int = Field(default=0, ge=0)
    output_tokens: int = Field(default=0, ge=0)


class TextDeltaEvent(BaseModel):
    """模型串流輸出的增量文字片段。"""

    model_config = ConfigDict(extra="forbid")

    type: Literal["text_delta"] = "text_delta"
    text: str


class ToolCallEvent(BaseModel):
    """模型發出的完整工具呼叫；分段串流參數須先組裝驗證後才發出。"""

    model_config = ConfigDict(extra="forbid")

    type: Literal["tool_call"] = "tool_call"
    call_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    arguments: dict[str, Any] = Field(default_factory=dict)
    provider_signature: str | None = None


class TurnCompletedEvent(BaseModel):
    """單次模型請求結束事件，攜帶結束原因與 Token 用量。"""

    model_config = ConfigDict(extra="forbid")

    type: Literal["turn_completed"] = "turn_completed"
    finish_reason: FinishReason
    usage: LLMUsage = Field(default_factory=LLMUsage)


LLMStreamEvent = Annotated[
    TextDeltaEvent | ToolCallEvent | TurnCompletedEvent,
    Field(discriminator="type"),
]
