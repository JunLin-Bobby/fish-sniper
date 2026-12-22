"""Gemini API（google-genai）的 LLMClient 實作與串流事件轉譯。"""

from __future__ import annotations

import asyncio
import base64
import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any
from uuid import uuid4

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.aiagent.llm.errors import (
    LLMAuthError,
    LLMClientError,
    LLMContentBlockedError,
    LLMInvalidToolCallError,
    LLMRateLimitError,
    LLMTimeoutError,
    LLMUpstreamError,
)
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

logger = logging.getLogger(__name__)

PROVIDER_NAME = "gemini"

SAFETY_FINISH_REASONS = {
    "SAFETY",
    "RECITATION",
    "BLOCKLIST",
    "PROHIBITED_CONTENT",
    "SPII",
    "MODEL_ARMOR",
    "IMAGE_SAFETY",
    "IMAGE_PROHIBITED_CONTENT",
    "IMAGE_RECITATION",
}

INVALID_TOOL_FINISH_REASONS = {
    "MALFORMED_FUNCTION_CALL",
    "UNEXPECTED_TOOL_CALL",
}


# =============================================================================
# GeminiLLMClient：對接 google-genai SDK 的單次串流呼叫實作
# 用途：實作 protocol.py 的 LLMClient，完成單次請求轉換、串流事件轉譯、逾時與重試。
# 串接模組：
#   - google.genai（AsyncModels.generate_content_stream）：發送遠端 Gemini 串流請求。
#   - schemas.py：接收 LLMRequest，產出 TextDeltaEvent、ToolCallEvent、TurnCompletedEvent。
#   - errors.py：拋出脫敏後的統一內部例外（LLMAuthError、LLMRateLimitError 等）。
#   - core/config.py：於組裝端注入 GEMINI_API_KEY、GEMINI_MODEL 與逾時秒數。
# 方法職責：
#   - __init__: 儲存金鑰、預設模型與逾時設定，延遲建立連線以避免缺金鑰時阻礙開機。
#   - stream_turn: 公開入口；套用 asyncio.timeout，在尚未吐出事件前處理思考降級與 1 次重試。
#   - _stream_once: 執行單次底層串流讀取，過濾思考文字、組裝工具呼叫並以 TurnCompletedEvent 結尾。
#   - _get_sdk_client: 首次實際呼叫時建立 google-genai Client；缺少金鑰時拋出 LLMAuthError。
#   - _build_config: 組合系統指令、溫度、工具清單、思考預算與逾時成 GenerateContentConfig。
# =============================================================================


class GeminiLLMClient:
    """以官方 google-genai SDK 實作的 LLMClient，負責串流轉譯、逾時與安全重試。"""

    def __init__(
        self,
        *,
        api_key: str,
        default_model: str,
        timeout_seconds: float = 30.0,
        retry_backoff_seconds: float = 0.5,
        sdk_client: Any | None = None,
    ) -> None:
        """注入金鑰與模型設定；不於初始化階段連線，確保缺金鑰時不影響主服務啟動。"""

        self._api_key = api_key.strip()
        self._default_model = default_model.strip()
        self._timeout_seconds = timeout_seconds
        self._retry_backoff_seconds = retry_backoff_seconds
        self._sdk_client = sdk_client

    async def stream_turn(self, request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        """公開入口：送出單次 Gemini 串流請求，控管逾時、思考參數降級與安全重試。"""

        if self._sdk_client is None and not self._api_key:
            raise LLMAuthError(PROVIDER_NAME, "missing_api_key")
        model = (request.model or self._default_model).strip()
        if not model:
            raise LLMUpstreamError(PROVIDER_NAME, "missing_model")

        contents = _build_contents(request.messages)
        include_thinking = request.reasoning_effort is not None
        transient_retries = 0

        while True:
            emitted_any_event = False
            config = self._build_config(request, include_thinking=include_thinking)
            try:
                async with asyncio.timeout(self._timeout_seconds):
                    async for event in self._stream_once(
                        model=model,
                        contents=contents,
                        config=config,
                    ):
                        emitted_any_event = True
                        yield event
                return
            except Exception as exc:
                # 若尚未吐出任何事件且僅因模型不支援思考參數，關閉該參數後立即重試一次。
                if (
                    include_thinking
                    and not emitted_any_event
                    and isinstance(exc, genai_errors.APIError)
                    and _is_unsupported_thinking_error(exc)
                ):
                    logger.warning(
                        "LLM provider=%s rejected thinking_config; retrying without it.",
                        PROVIDER_NAME,
                    )
                    include_thinking = False
                    continue

                translated, retryable = _classify_stream_error(exc)
                # 只有在「尚未吐出任何事件」且屬於暫時性錯誤（5xx／逾時／斷線）時才重試一次。
                if retryable and not emitted_any_event and transient_retries < 1:
                    transient_retries += 1
                    logger.warning(
                        "LLM provider=%s transient error=%s before output; retrying once.",
                        PROVIDER_NAME,
                        translated.category,
                    )
                    if self._retry_backoff_seconds > 0:
                        await asyncio.sleep(self._retry_backoff_seconds)
                    continue
                logger.warning(
                    "LLM request failed: provider=%s model=%s category=%s summary=%s error_type=%s",
                    PROVIDER_NAME,
                    model,
                    translated.category,
                    str(translated),
                    type(exc).__name__,
                )
                raise translated from exc

    async def _stream_once(
        self,
        *,
        model: str,
        contents: list[types.Content],
        config: types.GenerateContentConfig,
    ) -> AsyncIterator[LLMStreamEvent]:
        """執行單次底層串流讀取，逐 chunk 轉成標準事件並以 TurnCompletedEvent 結尾。"""

        # 建立底層串流連線（此時只是取得生肉串流迭代器，尚未開始逐塊讀取）。
        client = self._get_sdk_client()
        stream = await client.aio.models.generate_content_stream(
            model=model,
            contents=contents,
            config=config,
        )

        # 本輪串流轉譯用的狀態追蹤器與組裝緩衝（供下方將生肉 chunk 轉為熟肉事件時累加與判讀）。
        tool_assembler = _ToolCallAssembler()  # 暫存並拼裝可能分段送來的工具呼叫參數
        emitted_text = False  # 記錄本輪是否曾輸出過文字，供結束時判讀安全攔截
        emitted_tool_calls = False  # 記錄本輪是否曾輸出工具呼叫，供決定 finish_reason
        last_finish_reason: str | None = None  # 記錄 Gemini 最後回報的停止原因
        usage = LLMUsage()  # 記錄最新收到的 Token 用量（通常附在串流尾端 chunk）

        # 逐塊讀取 Gemini 原始回應（GenerateContentResponse），依欄位轉譯為標準事件：
        async for chunk in stream:
            # 1. chunk.usage_metadata：Token 統計（input / output / thoughts）
            if getattr(chunk, "usage_metadata", None) is not None:
                usage = _extract_usage(chunk.usage_metadata)

            # 2. chunk.prompt_feedback：檢查輸入本身是否直接遭安全政策攔截
            _raise_if_prompt_blocked(chunk)

            # 3. chunk.candidates：取出第一個候選回應（部分尾端用量 chunk 可能無 candidates）
            candidates = getattr(chunk, "candidates", None) or []
            if not candidates:
                continue

            candidate = candidates[0]
            # 4. candidate.finish_reason：檢查是否觸發異常停止（如工具格式損壞）並記下結束原因
            finish_reason = _enum_name(getattr(candidate, "finish_reason", None))
            if finish_reason and finish_reason != "FINISH_REASON_UNSPECIFIED":
                last_finish_reason = finish_reason
                if finish_reason in INVALID_TOOL_FINISH_REASONS:
                    raise LLMInvalidToolCallError(PROVIDER_NAME, finish_reason.lower())

            # 5. candidate.content.parts：依序處理本塊內的思考片段、文字片段與工具呼叫
            parts = getattr(getattr(candidate, "content", None), "parts", None) or []
            for part in parts:
                # 5a. part.thought：略過模型內部推理草稿，不當作最終回覆輸出
                if getattr(part, "thought", False):
                    continue

                # 5b. part.text：一般回覆文字，立即轉成 TextDeltaEvent 串流吐出
                text = getattr(part, "text", None)
                if isinstance(text, str) and text:
                    emitted_text = True
                    yield TextDeltaEvent(text=text)

                # 5c. part.function_call：交由組裝器驗證／合併分段參數，完整後才吐出 ToolCallEvent
                tool_event = tool_assembler.consume_part(part)
                if tool_event is not None:
                    emitted_tool_calls = True
                    yield tool_event

        # 6. 串流收尾：確認沒有未完成的分段工具，並吐出最終的 TurnCompletedEvent
        tool_assembler.ensure_complete()
        resolved_finish_reason = _resolve_finish_reason(
            last_finish_reason,
            emitted_text=emitted_text,
            emitted_tool_calls=emitted_tool_calls,
        )
        yield TurnCompletedEvent(finish_reason=resolved_finish_reason, usage=usage)

    def _get_sdk_client(self) -> Any:
        """延遲建立 google-genai Client，避免服務啟動階段就要求 API 金鑰。"""

        if self._sdk_client is not None:
            return self._sdk_client
        if not self._api_key:
            raise LLMAuthError(PROVIDER_NAME, "missing_api_key")
        timeout_ms = max(1, int(self._timeout_seconds * 1000))
        self._sdk_client = genai.Client(
            api_key=self._api_key,
            http_options=types.HttpOptions(timeout=timeout_ms),
        )
        return self._sdk_client

    def _build_config(
        self,
        request: LLMRequest,
        *,
        include_thinking: bool,
    ) -> types.GenerateContentConfig:
        """組裝單次請求要送給 Gemini 的 GenerateContentConfig。"""

        timeout_ms = max(1, int(self._timeout_seconds * 1000))
        thinking_config = (
            _build_thinking_config(request.reasoning_effort) if include_thinking else None
        )
        return types.GenerateContentConfig(
            system_instruction=request.system_prompt or None,
            temperature=request.temperature,
            max_output_tokens=request.max_output_tokens,
            tools=_build_tools(request.tools),
            thinking_config=thinking_config,
            http_options=types.HttpOptions(timeout=timeout_ms),
        )


# =============================================================================
# 請求格式轉換純函式（LLMRequest -> google.genai.types）
# 用途：將中性請求物件轉成 Gemini SDK 所需的 Content、Tool 與 ThinkingConfig。
# 串接模組：
#   - 呼叫方：GeminiLLMClient.stream_turn、_build_config。
#   - 依賴方：schemas.py、google.genai.types。
# 函式職責：
#   - _build_contents: 將四種角色轉成 Content 列表，並合併連續同輪工具呼叫與結果。
#   - _build_tools: 將 LLMToolDeclaration 清單轉成 Gemini FunctionDeclaration；空清單回傳 None。
#   - _build_thinking_config: 將 reasoning_effort（none／low／medium）轉為 ThinkingConfig。
#   - _encode_signature: 將 Gemini 二進位 thought_signature 編碼為 Base64 字串。
#   - _decode_signature: 將 Base64 字串還原為二進位 thought_signature 供下一輪回放。
# =============================================================================


def _build_contents(messages: list[LLMMessage]) -> list[types.Content]:
    """將四種標準訊息角色轉成 Gemini Content 列表，並合併連續同輪的工具訊息。"""

    contents: list[types.Content] = []
    for msg in messages:
        if isinstance(msg, UserMessage):
            contents.append(
                types.Content(role="user", parts=[types.Part.from_text(text=msg.content)])
            )
            continue
        if isinstance(msg, AssistantMessage):
            contents.append(
                types.Content(role="model", parts=[types.Part.from_text(text=msg.content)])
            )
            continue
        if isinstance(msg, ToolCallMessage):
            part = types.Part(
                function_call=types.FunctionCall(
                    id=msg.call_id,
                    name=msg.name,
                    args=msg.arguments,
                ),
                thought_signature=_decode_signature(msg.provider_signature),
            )
            if (
                contents
                and contents[-1].role == "model"
                and contents[-1].parts
                and contents[-1].parts[-1].function_call is not None
            ):
                contents[-1].parts.append(part)
            else:
                contents.append(types.Content(role="model", parts=[part]))
            continue
        if isinstance(msg, ToolResultMessage):
            part = types.Part(
                function_response=types.FunctionResponse(
                    id=msg.call_id,
                    name=msg.name,
                    response=msg.result,
                )
            )
            if (
                contents
                and contents[-1].role == "user"
                and contents[-1].parts
                and contents[-1].parts[-1].function_response is not None
            ):
                contents[-1].parts.append(part)
            else:
                contents.append(types.Content(role="user", parts=[part]))
    return contents


def _build_tools(declarations: list[LLMToolDeclaration]) -> list[types.Tool] | None:
    """將中性工具宣告清單轉成 Gemini Tool 定義；空清單時回傳 None 以停用工具。"""

    if not declarations:
        return None
    function_declarations = [
        types.FunctionDeclaration(
            name=tool.name,
            description=tool.description,
            parameters_json_schema=tool.parameters_json_schema or {"type": "object"},
        )
        for tool in declarations
    ]
    return [types.Tool(function_declarations=function_declarations)]


def _build_thinking_config(effort: ReasoningEffort | None) -> types.ThinkingConfig | None:
    """將中性推論強度列舉映射為 Gemini ThinkingConfig。"""

    if effort is None:
        return None
    if effort == "none":
        return types.ThinkingConfig(thinking_budget=0)
    if effort == "low":
        return types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW)
    return types.ThinkingConfig(thinking_level=types.ThinkingLevel.MEDIUM)


def _encode_signature(raw: bytes | None) -> str | None:
    """將 Gemini 二進位 thought_signature 轉為 Base64 字串以存入中性事件。"""

    if not raw:
        return None
    return base64.b64encode(raw).decode("ascii")


def _decode_signature(encoded: str | None) -> bytes | None:
    """將 Base64 字串還原為 Gemini 所需的二進位 thought_signature。"""

    if not encoded:
        return None
    try:
        return base64.b64decode(encoded.encode("ascii"))
    except ValueError:
        return None


# =============================================================================
# 分段工具呼叫組裝器（_PendingToolCall、_ToolCallAssembler）
# 用途：處理 Gemini 串流回傳的工具呼叫，確保組裝完整且驗證合法後才發出 ToolCallEvent。
# 串接模組：由 GeminiLLMClient._stream_once 逐 part 呼叫；依賴 schemas.py 與 errors.py。
# 方法職責：
#   - consume_part: 讀取單一 Part；一般工具立即回傳 ToolCallEvent，分段參數則先累積。
#   - ensure_complete: 串流結束時檢查有無未收尾的分段工具，有則拋出 LLMInvalidToolCallError。
#   - _consume_partial: 合併多段 partial_args，待 will_continue 為 False 時產出完整事件。
#   - _next_call_id: 優先使用供應商 call_id；缺少時產生該輪唯一的合成 ID。
# =============================================================================


@dataclass
class _PendingToolCall:
    """暫存分段串流中的單筆工具呼叫，組裝完成後才發出 ToolCallEvent。"""

    call_id: str | None = None
    name: str | None = None
    provider_signature: str | None = None
    args: dict[str, Any] = field(default_factory=dict)


class _ToolCallAssembler:
    """處理單輪串流中的工具呼叫解析、分段參數組裝與缺省 call_id 合成。"""

    def __init__(self) -> None:
        """初始化本輪工具 ID 流水號與分段緩衝狀態。"""

        self._turn_nonce = uuid4().hex[:8]
        self._call_counter = 0
        self._pending: _PendingToolCall | None = None

    def consume_part(self, part: Any) -> ToolCallEvent | None:
        """讀取單一 Gemini Part；若包含完整工具呼叫則回傳 ToolCallEvent，否則回傳 None。"""

        fc = getattr(part, "function_call", None)
        if fc is None:
            return None

        signature = _encode_signature(getattr(part, "thought_signature", None))
        partial_args = getattr(fc, "partial_args", None)
        will_continue = bool(getattr(fc, "will_continue", False))

        # 邊界情形：分段串流參數須先累積，直到 will_continue 為 False 才對外吐出一次。
        if partial_args or will_continue or self._pending is not None:
            return self._consume_partial(fc, signature, partial_args, will_continue)

        # 常見情形：單一 chunk 直接帶完整工具名稱與參數。
        raw_name = getattr(fc, "name", None)
        if not isinstance(raw_name, str) or not raw_name.strip():
            raise LLMInvalidToolCallError(PROVIDER_NAME, "missing_tool_name")
        parsed_args = _parse_tool_arguments(getattr(fc, "args", None))
        return ToolCallEvent(
            call_id=self._next_call_id(getattr(fc, "id", None)),
            name=raw_name.strip(),
            arguments=parsed_args,
            provider_signature=signature,
        )

    def ensure_complete(self) -> None:
        """串流結束時檢查是否仍有未收尾的分段工具呼叫，有則回報非法工具呼叫。"""

        if self._pending is not None:
            raise LLMInvalidToolCallError(PROVIDER_NAME, "incomplete_tool_call")

    def _consume_partial(
        self,
        fc: Any,
        signature: str | None,
        partial_args: Any,
        will_continue: bool,
    ) -> ToolCallEvent | None:
        """累積單筆分段工具呼叫，待最後一段到達時驗證並產出事件。"""

        if self._pending is None:
            self._pending = _PendingToolCall()
        if getattr(fc, "id", None):
            self._pending.call_id = str(fc.id)
        if getattr(fc, "name", None):
            self._pending.name = str(fc.name).strip()
        if signature:
            self._pending.provider_signature = signature
        if getattr(fc, "args", None) is not None:
            self._pending.args.update(_parse_tool_arguments(fc.args))
        for partial in partial_args or []:
            _apply_partial_arg(self._pending.args, partial)

        if will_continue:
            return None

        pending = self._pending
        self._pending = None
        if not pending.name:
            raise LLMInvalidToolCallError(PROVIDER_NAME, "missing_tool_name")
        return ToolCallEvent(
            call_id=self._next_call_id(pending.call_id),
            name=pending.name,
            arguments=pending.args,
            provider_signature=pending.provider_signature,
        )

    def _next_call_id(self, raw_id: Any) -> str:
        """優先沿用供應商提供的 call_id；缺少時補上本輪唯一合成 ID。"""

        if isinstance(raw_id, str) and raw_id.strip():
            return raw_id.strip()
        self._call_counter += 1
        return f"gemini_call_{self._turn_nonce}_{self._call_counter}"


# =============================================================================
# 回應欄位解析與驗證純函式
# 用途：解析工具 JSON 參數、統計 Token 用量、檢查安全攔截並決定標準 finish_reason。
# 串接模組：由 _ToolCallAssembler 與 GeminiLLMClient._stream_once 呼叫。
# 函式職責：
#   - _parse_tool_arguments: 驗證或解析工具參數為 dict；壞 JSON 拋出 LLMInvalidToolCallError。
#   - _apply_partial_arg: 套用單筆 Gemini PartialArg（支援巢狀 json_path 與字串續接）。
#   - _extract_usage: 從 usage_metadata 擷取 input_tokens 與 output_tokens（含思考 Token）。
#   - _raise_if_prompt_blocked: 若 prompt_feedback.block_reason 有值，拋出 LLMContentBlockedError。
#   - _resolve_finish_reason: 決定最終 finish_reason；完全被安全攔截且無內容時拋出例外。
#   - _enum_name: 將列舉或字串統一轉為大寫名稱以便比對。
# =============================================================================


def _parse_tool_arguments(raw_args: Any) -> dict[str, Any]:
    """驗證或解析工具參數為字典；遇非法 JSON 或非物件型別時拋出統一例外。"""

    if raw_args is None:
        return {}
    if isinstance(raw_args, dict):
        return dict(raw_args)
    if isinstance(raw_args, str):
        try:
            parsed = json.loads(raw_args)
        except json.JSONDecodeError as exc:
            raise LLMInvalidToolCallError(PROVIDER_NAME, "malformed_json_args") from exc
        if not isinstance(parsed, dict):
            raise LLMInvalidToolCallError(PROVIDER_NAME, "non_object_args")
        return parsed
    raise LLMInvalidToolCallError(PROVIDER_NAME, "unsupported_args_type")


def _apply_partial_arg(target: dict[str, Any], partial: Any) -> None:
    """套用單筆 Gemini PartialArg 至累積參數字典，支援巢狀路徑與字串續接。"""

    raw_path = getattr(partial, "json_path", None)
    if not isinstance(raw_path, str) or not raw_path.startswith("$."):
        raise LLMInvalidToolCallError(PROVIDER_NAME, "invalid_partial_json_path")
    keys = [segment for segment in raw_path[2:].split(".") if segment]
    if not keys:
        raise LLMInvalidToolCallError(PROVIDER_NAME, "empty_partial_json_path")

    cursor: dict[str, Any] = target
    for key in keys[:-1]:
        existing = cursor.get(key)
        if existing is None:
            existing = {}
            cursor[key] = existing
        if not isinstance(existing, dict):
            raise LLMInvalidToolCallError(PROVIDER_NAME, "conflicting_partial_path")
        cursor = existing

    leaf = keys[-1]
    string_value = getattr(partial, "string_value", None)
    number_value = getattr(partial, "number_value", None)
    bool_value = getattr(partial, "bool_value", None)
    null_value = getattr(partial, "null_value", None)

    if string_value is not None:
        previous = cursor.get(leaf)
        cursor[leaf] = previous + string_value if isinstance(previous, str) else string_value
    elif number_value is not None:
        cursor[leaf] = number_value
    elif bool_value is not None:
        cursor[leaf] = bool_value
    elif null_value is not None:
        cursor[leaf] = None


def _extract_usage(usage_metadata: Any) -> LLMUsage:
    """從 Gemini usage_metadata 擷取標準化 Token 用量（含思考 Token）。"""

    input_tokens = getattr(usage_metadata, "prompt_token_count", None) or 0
    candidates_tokens = getattr(usage_metadata, "candidates_token_count", None) or 0
    thoughts_tokens = getattr(usage_metadata, "thoughts_token_count", None) or 0
    return LLMUsage(
        input_tokens=max(0, int(input_tokens)),
        output_tokens=max(0, int(candidates_tokens) + int(thoughts_tokens)),
    )


def _raise_if_prompt_blocked(chunk: Any) -> None:
    """若整個輸入遭到供應商安全政策攔截，立即拋出 LLMContentBlockedError。"""

    prompt_feedback = getattr(chunk, "prompt_feedback", None)
    block_reason = _enum_name(getattr(prompt_feedback, "block_reason", None))
    if block_reason and block_reason != "BLOCK_REASON_UNSPECIFIED":
        raise LLMContentBlockedError(PROVIDER_NAME, block_reason.lower())


def _resolve_finish_reason(
    last_finish_reason: str | None,
    *,
    emitted_text: bool,
    emitted_tool_calls: bool,
) -> FinishReason:
    """決定單輪結束的標準 finish_reason；若完全被安全攔截且無內容則拋出例外。"""

    if (
        last_finish_reason in SAFETY_FINISH_REASONS
        and not emitted_text
        and not emitted_tool_calls
    ):
        raise LLMContentBlockedError(PROVIDER_NAME, last_finish_reason.lower())

    if emitted_tool_calls:
        return "tool_calls"
    if last_finish_reason == "MAX_TOKENS":
        return "max_tokens"
    if last_finish_reason in SAFETY_FINISH_REASONS:
        return "safety"
    return "stop"


def _enum_name(value: Any) -> str | None:
    """統一取得列舉或字串形式的 FinishReason／BlockReason 大寫名稱。"""

    if value is None:
        return None
    name = getattr(value, "name", None)
    if isinstance(name, str):
        return name.upper()
    return str(value).upper()


# =============================================================================
# 例外分類與脫敏純函式（SDK／網路例外 -> errors.py）
# 用途：將外部例外轉為不含金鑰或提問全文的內部例外，並回報是否允許於未吐字前重試。
# 串接模組：由 GeminiLLMClient.stream_turn 呼叫；依賴 google.genai.errors、httpx 與 errors.py。
# 函式職責：
#   - _classify_stream_error: 統一分類任何串流例外，回傳 (LLMClientError, retryable)。
#   - _translate_api_error: 依 HTTP 狀態碼轉譯 APIError（401/403/429/408/5xx）。
#   - _is_unsupported_thinking_error: 判斷 400 錯誤是否因模型不支援 thinking_config 所致。
#   - _parse_retry_after: 從 429 回應標頭解析 Retry-After 秒數。
# =============================================================================


def _classify_stream_error(exc: Exception) -> tuple[LLMClientError, bool]:
    """將串流過程拋出的任何例外轉譯為 (內部例外, 是否允許未輸出前重試)。"""

    if isinstance(exc, LLMClientError):
        return exc, False
    if isinstance(exc, genai_errors.APIError):
        return _translate_api_error(exc)
    if isinstance(exc, (TimeoutError, httpx.TimeoutException)):
        return LLMTimeoutError(PROVIDER_NAME, "request_timeout"), True
    if isinstance(exc, (httpx.HTTPError, OSError)):
        return LLMUpstreamError(PROVIDER_NAME, "network_error"), True
    return LLMUpstreamError(PROVIDER_NAME, "unexpected_error"), False


def _translate_api_error(exc: genai_errors.APIError) -> tuple[LLMClientError, bool]:
    """依 HTTP 狀態碼分類 google-genai APIError，僅保留安全錯誤碼不輸出原始訊息。"""

    code = exc.code if isinstance(exc.code, int) else 0
    if code in (401, 403):
        return LLMAuthError(PROVIDER_NAME, f"http_{code}"), False
    if code == 429:
        retry_after = _parse_retry_after(getattr(exc, "response", None))
        return LLMRateLimitError(
            PROVIDER_NAME,
            retry_after_seconds=retry_after,
            detail="http_429",
        ), False
    if code in (408, 504):
        return LLMTimeoutError(PROVIDER_NAME, f"http_{code}"), True
    if code >= 500:
        return LLMUpstreamError(PROVIDER_NAME, f"http_{code}"), True
    detail = f"http_{code}" if code else "api_error"
    return LLMUpstreamError(PROVIDER_NAME, detail), False


def _is_unsupported_thinking_error(exc: genai_errors.APIError) -> bool:
    """判斷 400 錯誤是否因所選模型不支援思考預算設定所致。"""

    if exc.code != 400:
        return False
    message = (exc.message or "").lower()
    return "thinking" in message


def _parse_retry_after(response: Any) -> float | None:
    """從上游 HTTP 回應標頭解析 Retry-After 秒數；無法解析時回傳 None。"""

    headers = getattr(response, "headers", None)
    if not headers:
        return None
    raw_value = headers.get("retry-after") or headers.get("Retry-After")
    if raw_value is None:
        return None
    try:
        seconds = float(raw_value)
    except (TypeError, ValueError):
        return None
    return seconds if seconds >= 0 else None
