"""大型語言模型（LLM）供應商抽象與轉接層。"""

from app.aiagent.llm.errors import (
    LLMAuthError,
    LLMClientError,
    LLMContentBlockedError,
    LLMInvalidToolCallError,
    LLMRateLimitError,
    LLMTimeoutError,
    LLMUpstreamError,
)
from app.aiagent.llm.gemini_client import GeminiLLMClient
from app.aiagent.llm.protocol import LLMClient
from app.aiagent.llm.schemas import (
    AssistantMessage,
    FinishReason,
    LLMMessage,
    LLMRequest,
    LLMStreamEvent,
    LLMToolDeclaration,
    LLMUsage,
    ReasoningEffort,
    TextDeltaEvent,
    ToolCallEvent,
    ToolCallMessage,
    ToolResultMessage,
    TurnCompletedEvent,
    UserMessage,
)

__all__ = [
    "AssistantMessage",
    "FinishReason",
    "GeminiLLMClient",
    "LLMAuthError",
    "LLMClient",
    "LLMClientError",
    "LLMContentBlockedError",
    "LLMInvalidToolCallError",
    "LLMMessage",
    "LLMRateLimitError",
    "LLMRequest",
    "LLMStreamEvent",
    "LLMTimeoutError",
    "LLMToolDeclaration",
    "LLMUpstreamError",
    "LLMUsage",
    "ReasoningEffort",
    "TextDeltaEvent",
    "ToolCallEvent",
    "ToolCallMessage",
    "ToolResultMessage",
    "TurnCompletedEvent",
    "UserMessage",
]
