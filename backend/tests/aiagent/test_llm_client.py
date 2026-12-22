"""LLM Client Adapter（GeminiLLMClient 與中性協定）的離線單元測試。"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator, Callable
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from google.genai import errors as genai_errors
from google.genai import types

from app.aiagent.llm import (
    AssistantMessage,
    GeminiLLMClient,
    LLMAuthError,
    LLMClient,
    LLMContentBlockedError,
    LLMInvalidToolCallError,
    LLMRateLimitError,
    LLMRequest,
    LLMStreamEvent,
    LLMTimeoutError,
    LLMToolDeclaration,
    LLMUpstreamError,
    LLMUsage,
    TextDeltaEvent,
    ToolCallEvent,
    ToolCallMessage,
    ToolResultMessage,
    TurnCompletedEvent,
    UserMessage,
)
from app.core.config import Settings
from app.main import app


class FakeAsyncModels:
    """模擬 google-genai client.aio.models，用於記錄呼叫參數並回放事件或錯誤。"""

    def __init__(self, handlers: list[Callable[..., Any]]) -> None:
        """依序注入每次 generate_content_stream 呼叫要執行的處理函式。"""

        self._handlers = list(handlers)
        self.calls: list[dict[str, Any]] = []

    async def generate_content_stream(
        self,
        *,
        model: str,
        contents: Any,
        config: Any = None,
    ) -> AsyncIterator[Any]:
        """記錄參數並委派給下一個測試處理函式。"""

        self.calls.append({"model": model, "contents": contents, "config": config})
        if not self._handlers:
            raise AssertionError("Unexpected extra generate_content_stream call.")
        handler = self._handlers.pop(0)
        result = handler(model=model, contents=contents, config=config)
        if asyncio.iscoroutine(result):
            return await result
        return result


def make_fake_sdk(handlers: list[Callable[..., Any]]) -> tuple[Any, FakeAsyncModels]:
    """建立可注入 GeminiLLMClient 的模擬 SDK 物件。"""

    models = FakeAsyncModels(handlers)
    sdk = SimpleNamespace(aio=SimpleNamespace(models=models))
    return sdk, models


async def _aiter(items: list[Any]) -> AsyncIterator[Any]:
    """將固定清單轉成非同步迭代器模擬串流回應。"""

    for item in items:
        yield item


def _make_chunk(
    *,
    parts: list[Any] | None = None,
    finish_reason: Any = None,
    usage: Any = None,
    block_reason: Any = None,
) -> Any:
    """組裝最小可用的模擬 Gemini 串流 chunk。"""

    candidates = []
    if parts is not None or finish_reason is not None:
        candidates.append(
            SimpleNamespace(
                content=SimpleNamespace(parts=parts or []),
                finish_reason=finish_reason,
            )
        )
    prompt_feedback = (
        SimpleNamespace(block_reason=block_reason) if block_reason is not None else None
    )
    return SimpleNamespace(
        candidates=candidates,
        usage_metadata=usage,
        prompt_feedback=prompt_feedback,
    )


def _collect(client: LLMClient, request: LLMRequest) -> list[LLMStreamEvent]:
    """同步執行非同步 stream_turn 並收集全部事件。"""

    async def run() -> list[LLMStreamEvent]:
        events: list[LLMStreamEvent] = []
        async for event in client.stream_turn(request):
            events.append(event)
        return events

    return asyncio.run(run())


def test_gemini_client_maps_roles_streams_text_and_filters_thoughts() -> None:
    """驗證四種角色轉換、合併連續工具訊息、過濾思考文字與彙整 Token 用量。"""

    chunks = [
        _make_chunk(parts=[SimpleNamespace(text="內部推理不應輸出", thought=True)]),
        _make_chunk(parts=[SimpleNamespace(text="明天東北風增強，", thought=False)]),
        _make_chunk(
            parts=[SimpleNamespace(text="建議清晨改釣背風灣。", thought=False)],
            finish_reason=types.FinishReason.STOP,
            usage=SimpleNamespace(
                prompt_token_count=120,
                candidates_token_count=35,
                thoughts_token_count=15,
            ),
        ),
    ]
    sdk, models = make_fake_sdk([lambda **_: _aiter(chunks)])
    client = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-2.5-flash",
        timeout_seconds=15.0,
        retry_backoff_seconds=0.0,
        sdk_client=sdk,
    )
    request = LLMRequest(
        system_prompt="你是淡水釣魚策略助手。",
        messages=[
            UserMessage(content="明天去翡翠附近怎麼釣？"),
            ToolCallMessage(
                call_id="c1",
                name="get_weather_forecast",
                arguments={"day": "2026-12-15"},
                provider_signature="c2lnMQ==",
            ),
            ToolCallMessage(
                call_id="c2",
                name="search_my_catch_logs",
                arguments={"query": "黑鱸"},
            ),
            ToolResultMessage(call_id="c1", name="get_weather_forecast", result={"wind_mps": 5.2}),
            ToolResultMessage(call_id="c2", name="search_my_catch_logs", result={"items": []}),
            AssistantMessage(content="我先查好天氣與魚獲了。"),
            UserMessage(content="請給建議"),
        ],
        tools=[
            LLMToolDeclaration(
                name="get_weather_forecast",
                description="查詢預報",
                parameters_json_schema={"type": "object", "properties": {}},
            )
        ],
        reasoning_effort="low",
        temperature=0.3,
        max_output_tokens=512,
    )

    events = _collect(client, request)

    assert events == [
        TextDeltaEvent(text="明天東北風增強，"),
        TextDeltaEvent(text="建議清晨改釣背風灣。"),
        TurnCompletedEvent(
            finish_reason="stop",
            usage=LLMUsage(input_tokens=120, output_tokens=50),
        ),
    ]
    assert len(models.calls) == 1
    sent = models.calls[0]
    assert sent["model"] == "gemini-2.5-flash"
    assert [c.role for c in sent["contents"]] == ["user", "model", "user", "model", "user"]
    assert len(sent["contents"][1].parts) == 2
    assert sent["contents"][1].parts[0].thought_signature == b"sig1"
    assert len(sent["contents"][2].parts) == 2
    assert sent["config"].system_instruction == "你是淡水釣魚策略助手。"
    assert sent["config"].temperature == 0.3
    assert sent["config"].max_output_tokens == 512
    assert sent["config"].thinking_config.thinking_level == types.ThinkingLevel.LOW
    assert len(sent["config"].tools[0].function_declarations) == 1


def test_gemini_client_synthesizes_unique_call_ids_for_multiple_tool_calls() -> None:
    """驗證 Gemini 回傳多筆未帶 id 的工具呼叫時，自動補上不重複的合成 ID。"""

    chunks = [
        _make_chunk(
            parts=[
                SimpleNamespace(
                    function_call=SimpleNamespace(id=None, name="get_weather_forecast", args={}),
                    thought_signature=b"sig-a",
                ),
                SimpleNamespace(
                    function_call=SimpleNamespace(
                        id="",
                        name="search_my_catch_logs",
                        args={"query": "黑鱸"},
                    ),
                    thought_signature=None,
                ),
            ],
            finish_reason=types.FinishReason.STOP,
            usage=SimpleNamespace(prompt_token_count=40, candidates_token_count=12),
        )
    ]
    sdk, _ = make_fake_sdk([lambda **_: _aiter(chunks)])
    client = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-2.5-flash",
        retry_backoff_seconds=0.0,
        sdk_client=sdk,
    )

    events = _collect(client, LLMRequest(messages=[UserMessage(content="查天氣跟魚獲")]))

    tool_events = [event for event in events if isinstance(event, ToolCallEvent)]
    assert len(tool_events) == 2
    assert tool_events[0].call_id != tool_events[1].call_id
    assert tool_events[0].name == "get_weather_forecast"
    assert tool_events[0].provider_signature == "c2lnLWE="
    assert tool_events[1].arguments == {"query": "黑鱸"}
    assert events[-1] == TurnCompletedEvent(
        finish_reason="tool_calls",
        usage=LLMUsage(input_tokens=40, output_tokens=12),
    )


def test_gemini_client_aggregates_streamed_partial_tool_call_arguments() -> None:
    """驗證分段串流的工具參數組裝完成後才發出單一 ToolCallEvent。"""

    chunks = [
        _make_chunk(
            parts=[
                SimpleNamespace(
                    function_call=SimpleNamespace(
                        id="fc-1",
                        name="search_my_catch_logs",
                        args=None,
                        partial_args=[
                            SimpleNamespace(json_path="$.query", string_value="黑"),
                        ],
                        will_continue=True,
                    )
                )
            ]
        ),
        _make_chunk(
            parts=[
                SimpleNamespace(
                    function_call=SimpleNamespace(
                        id=None,
                        name=None,
                        args=None,
                        partial_args=[
                            SimpleNamespace(json_path="$.query", string_value="鱸"),
                            SimpleNamespace(json_path="$.days_back", number_value=30),
                        ],
                        will_continue=False,
                    )
                )
            ],
            finish_reason=types.FinishReason.STOP,
        ),
    ]
    sdk, _ = make_fake_sdk([lambda **_: _aiter(chunks)])
    client = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-2.5-flash",
        retry_backoff_seconds=0.0,
        sdk_client=sdk,
    )

    events = _collect(client, LLMRequest(messages=[UserMessage(content="找黑鱸")]))

    assert events[0] == ToolCallEvent(
        call_id="fc-1",
        name="search_my_catch_logs",
        arguments={"query": "黑鱸", "days_back": 30},
    )
    assert isinstance(events[1], TurnCompletedEvent)
    assert events[1].finish_reason == "tool_calls"


def test_gemini_client_rejects_invalid_tool_calls() -> None:
    """驗證非法 JSON 參數、未完成分段呼叫與 MALFORMED_FUNCTION_CALL 皆轉譯為統一例外。"""

    malformed_json_chunk = _make_chunk(
        parts=[SimpleNamespace(function_call=SimpleNamespace(name="search", args="{bad json"))]
    )
    incomplete_chunk = _make_chunk(
        parts=[
            SimpleNamespace(
                function_call=SimpleNamespace(
                    name="search",
                    args=None,
                    partial_args=[SimpleNamespace(json_path="$.query", string_value="bass")],
                    will_continue=True,
                )
            )
        ]
    )
    malformed_finish_chunk = _make_chunk(finish_reason=types.FinishReason.MALFORMED_FUNCTION_CALL)

    for chunk in (malformed_json_chunk, incomplete_chunk, malformed_finish_chunk):
        sdk, _ = make_fake_sdk([lambda c=chunk, **_: _aiter([c])])
        client = GeminiLLMClient(
            api_key="test-key",
            default_model="gemini-2.5-flash",
            retry_backoff_seconds=0.0,
            sdk_client=sdk,
        )
        with pytest.raises(LLMInvalidToolCallError):
            _collect(client, LLMRequest(messages=[UserMessage(content="test")]))


def test_gemini_client_retries_once_on_5xx_before_output_only() -> None:
    """驗證尚未輸出事件前遇到 5xx 會重試一次；已輸出文字後中斷則絕不重試。"""

    server_error = genai_errors.ServerError(503, {"error": {"message": "overloaded"}})
    ok_chunks = [_make_chunk(parts=[SimpleNamespace(text="恢復成功")], finish_reason="STOP")]

    sdk_retry, models_retry = make_fake_sdk(
        [
            lambda **_: (_ for _ in ()).throw(server_error),
            lambda **_: _aiter(ok_chunks),
        ]
    )
    client_retry = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-2.5-flash",
        retry_backoff_seconds=0.0,
        sdk_client=sdk_retry,
    )
    events = _collect(client_retry, LLMRequest(messages=[UserMessage(content="hi")]))
    assert events[0] == TextDeltaEvent(text="恢復成功")
    assert len(models_retry.calls) == 2

    async def partial_then_fail() -> AsyncIterator[Any]:
        yield _make_chunk(parts=[SimpleNamespace(text="前半段")])
        raise server_error

    sdk_no_retry, models_no_retry = make_fake_sdk([lambda **_: partial_then_fail()])
    client_no_retry = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-2.5-flash",
        retry_backoff_seconds=0.0,
        sdk_client=sdk_no_retry,
    )
    with pytest.raises(LLMUpstreamError):
        _collect(client_no_retry, LLMRequest(messages=[UserMessage(content="hi")]))
    assert len(models_no_retry.calls) == 1


def test_gemini_client_does_not_retry_429_and_preserves_retry_after() -> None:
    """驗證上游 429 不重試，且正確保留 Retry-After 秒數。"""

    response = httpx.Response(429, headers={"Retry-After": "12"})
    rate_error = genai_errors.ClientError(
        429,
        {"error": {"message": "RESOURCE_EXHAUSTED"}},
        response=response,
    )
    sdk, models = make_fake_sdk([lambda **_: (_ for _ in ()).throw(rate_error)])
    client = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-2.5-flash",
        retry_backoff_seconds=0.0,
        sdk_client=sdk,
    )

    with pytest.raises(LLMRateLimitError) as exc_info:
        _collect(client, LLMRequest(messages=[UserMessage(content="hi")]))

    assert exc_info.value.retry_after_seconds == 12.0
    assert len(models.calls) == 1


def test_gemini_client_translates_timeout_and_retries_once() -> None:
    """驗證單次請求逾時會重試一次，兩次皆逾時則轉譯為 LLMTimeoutError。"""

    async def slow_stream(**_: Any) -> AsyncIterator[Any]:
        await asyncio.sleep(0.2)
        return _aiter([])

    sdk, models = make_fake_sdk([slow_stream, slow_stream])
    client = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-2.5-flash",
        timeout_seconds=0.03,
        retry_backoff_seconds=0.0,
        sdk_client=sdk,
    )

    with pytest.raises(LLMTimeoutError):
        _collect(client, LLMRequest(messages=[UserMessage(content="hi")]))

    assert len(models.calls) == 2


def test_gemini_client_drops_unsupported_thinking_config_with_warning(
    caplog: pytest.LogCaptureFixture,
) -> None:
    """驗證所選模型不支援思考預算時記錄警告並自動略過該參數重試一次。"""

    thinking_error = genai_errors.ClientError(
        400,
        {"error": {"message": "thinking_config is not supported for this model"}},
    )
    ok_chunks = [_make_chunk(parts=[SimpleNamespace(text="正常回覆")], finish_reason="STOP")]
    sdk, models = make_fake_sdk(
        [
            lambda **_: (_ for _ in ()).throw(thinking_error),
            lambda **_: _aiter(ok_chunks),
        ]
    )
    client = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-legacy-flash",
        retry_backoff_seconds=0.0,
        sdk_client=sdk,
    )

    with caplog.at_level(logging.WARNING):
        events = _collect(
            client,
            LLMRequest(messages=[UserMessage(content="hi")], reasoning_effort="medium"),
        )

    assert events[0] == TextDeltaEvent(text="正常回覆")
    assert len(models.calls) == 2
    assert models.calls[0]["config"].thinking_config is not None
    assert models.calls[1]["config"].thinking_config is None
    assert "thinking_config" in caplog.text


def test_gemini_client_handles_safety_blocking_and_redacts_secrets() -> None:
    """驗證安全攔截轉譯、缺金鑰／驗證錯誤與例外訊息絕不洩漏 API 金鑰。"""

    blocked_sdk, _ = make_fake_sdk(
        [lambda **_: _aiter([_make_chunk(block_reason="SAFETY")])]
    )
    blocked_client = GeminiLLMClient(
        api_key="test-key",
        default_model="gemini-2.5-flash",
        retry_backoff_seconds=0.0,
        sdk_client=blocked_sdk,
    )
    with pytest.raises(LLMContentBlockedError):
        _collect(blocked_client, LLMRequest(messages=[UserMessage(content="hi")]))

    secret_key = "AIzaSy-SUPER-SECRET-KEY-99999"
    auth_error = genai_errors.ClientError(
        401,
        {"error": {"message": f"API key {secret_key} is invalid for prompt secret-spot"}},
    )
    auth_sdk, auth_models = make_fake_sdk([lambda **_: (_ for _ in ()).throw(auth_error)])
    auth_client = GeminiLLMClient(
        api_key=secret_key,
        default_model="gemini-2.5-flash",
        retry_backoff_seconds=0.0,
        sdk_client=auth_sdk,
    )
    with pytest.raises(LLMAuthError) as exc_info:
        _collect(auth_client, LLMRequest(messages=[UserMessage(content="secret-spot")]))

    assert secret_key not in str(exc_info.value)
    assert "secret-spot" not in str(exc_info.value)
    assert len(auth_models.calls) == 1


def test_missing_gemini_api_key_fails_on_call_without_breaking_app_startup() -> None:
    """驗證缺少 GEMINI_API_KEY 時不影響既有設定與 /health 啟動，僅在呼叫 LLM 時回報驗證錯誤。"""

    settings = Settings(_env_file=None)
    assert settings.gemini_api_key == ""
    assert settings.gemini_model == "gemini-4-hydrogen"
    assert settings.ai_llm_timeout_seconds == 30.0

    client = GeminiLLMClient(
        api_key=settings.gemini_api_key,
        default_model=settings.gemini_model,
        timeout_seconds=settings.ai_llm_timeout_seconds,
    )
    with pytest.raises(LLMAuthError):
        _collect(client, LLMRequest(messages=[UserMessage(content="hi")]))

    with TestClient(app) as http_client:
        response = http_client.get("/health")
    assert response.status_code == 200


def test_fake_client_implements_neutral_llm_protocol() -> None:
    """驗證假客戶端可直接滿足 LLMClient 協定，供上層迴圈無外部依賴測試。"""

    class FakeLLMClient:
        """最小假客戶端，固定回傳一段文字與完成事件。"""

        async def stream_turn(self, request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
            """回傳固定串流事件序列。"""

            assert request.messages
            yield TextDeltaEvent(text="mock-ok")
            yield TurnCompletedEvent(
                finish_reason="stop",
                usage=LLMUsage(input_tokens=10, output_tokens=5),
            )

    fake: LLMClient = FakeLLMClient()
    events = _collect(fake, LLMRequest(messages=[UserMessage(content="ping")]))
    assert events == [
        TextDeltaEvent(text="mock-ok"),
        TurnCompletedEvent(
            finish_reason="stop",
            usage=LLMUsage(input_tokens=10, output_tokens=5),
        ),
    ]
