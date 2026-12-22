"""LLM 供應商傳輸層的統一內部例外。"""


# =============================================================================
# LLM 傳輸層統一內部例外階層
# 用途：將各供應商 SDK 例外轉成固定分類，讓上層 Orchestrator 與 Router 決定降級或回應碼。
# 串接模組：
#   - 拋出方：gemini_client.py（_classify_stream_error、_translate_api_error）。
#   - 捕捉方：未來 orchestrator.py 與 router.py。
# 例外職責：
#   - LLMClientError: 所有 LLM 例外基底類別；僅保存 provider 與安全分類，不含金鑰或提問全文。
#   - LLMAuthError: API 金鑰缺少、無效或權限不足（401／403）。
#   - LLMRateLimitError: 上游回傳 429 或配額耗盡，保留 retry_after_seconds。
#   - LLMTimeoutError: 單次模型請求超過逾時上限（408／504／TimeoutError）。
#   - LLMUpstreamError: 上游 5xx、網路中斷或非預期回應。
#   - LLMContentBlockedError: 輸入或輸出遭供應商安全政策攔截且無可用內容。
#   - LLMInvalidToolCallError: 模型產出無效 JSON 工具參數、缺工具名稱或中斷分段呼叫。
# =============================================================================
class LLMClientError(RuntimeError):
    """LLM 呼叫失敗基底例外；僅保留安全錯誤分類，不包含金鑰或使用者輸入。"""

    def __init__(self, provider: str, category: str, detail: str | None = None) -> None:
        """建立包含供應商與安全分類的例外訊息。"""

        suffix = f" ({detail})" if detail else ""
        super().__init__(f"{provider}: {category}{suffix}")
        self.provider = provider
        self.category = category


class LLMAuthError(LLMClientError):
    """API 金鑰缺少、無效或權限不足。"""

    def __init__(self, provider: str, detail: str | None = None) -> None:
        """記錄驗證相關失敗。"""

        super().__init__(provider, "auth_error", detail)


class LLMRateLimitError(LLMClientError):
    """上游回傳 429 或配額耗盡，選擇性保留重試等待秒數。"""

    def __init__(
        self,
        provider: str,
        *,
        retry_after_seconds: float | None = None,
        detail: str | None = None,
    ) -> None:
        """記錄限流錯誤與上游建議的等待秒數。"""

        super().__init__(provider, "rate_limited", detail)
        self.retry_after_seconds = retry_after_seconds


class LLMTimeoutError(LLMClientError):
    """單次模型請求逾時。"""

    def __init__(self, provider: str, detail: str | None = None) -> None:
        """記錄逾時錯誤。"""

        super().__init__(provider, "timeout", detail)


class LLMUpstreamError(LLMClientError):
    """上游 5xx、暫時性網路中斷或非預期回應。"""

    def __init__(self, provider: str, detail: str | None = None) -> None:
        """記錄上游暫時性失敗。"""

        super().__init__(provider, "upstream_error", detail)


class LLMContentBlockedError(LLMClientError):
    """回應遭供應商安全政策攔截且無可用內容。"""

    def __init__(self, provider: str, detail: str | None = None) -> None:
        """記錄安全攔截失敗。"""

        super().__init__(provider, "content_blocked", detail)


class LLMInvalidToolCallError(LLMClientError):
    """模型產出無法解析的工具參數或缺少工具名稱。"""

    def __init__(self, provider: str, detail: str | None = None) -> None:
        """記錄非法工具呼叫。"""

        super().__init__(provider, "invalid_tool_call", detail)
