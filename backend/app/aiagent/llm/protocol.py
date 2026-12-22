"""與供應商無關的 LLM 客戶端協定介面。"""

from collections.abc import AsyncIterator
from typing import Protocol

from app.aiagent.llm.schemas import LLMRequest, LLMStreamEvent


# =============================================================================
# 供應商無關的模型傳輸協定（Protocol）
# 用途：定義單次 LLM 串流呼叫介面，讓 Orchestrator 不綁定特定供應商 SDK。
# 串接模組：
#   - 實作方：gemini_client.py（GeminiLLMClient）與測試用假客戶端。
#   - 使用方：未來 orchestrator.py 透過此協定呼叫模型。
#   - 資料型別：schemas.py（LLMRequest、LLMStreamEvent）。
# 方法職責：
#   - stream_turn: 送出單次 LLMRequest，持續產出標準事件並以 TurnCompletedEvent 結尾。
# =============================================================================
class LLMClient(Protocol):
    """代理迴圈依賴的模型傳輸協定，方便替換供應商或於測試注入假實作。"""

    def stream_turn(self, request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        """送出單次模型請求，持續產出標準化串流事件並以 TurnCompletedEvent 結尾。"""
        ...
