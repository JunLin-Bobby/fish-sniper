"""AI 策略代理推論協調器（AgentOrchestrator），串接 Memory、LLMClient 與 Tools。"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from datetime import date
from time import monotonic
from typing import Any
from uuid import UUID, uuid4

from app.aiagent.llm.errors import (
    LLMAuthError,
    LLMClientError,
    LLMContentBlockedError,
    LLMInvalidToolCallError,
    LLMRateLimitError,
    LLMTimeoutError,
)
from app.aiagent.llm.protocol import LLMClient
from app.aiagent.llm.schemas import (
    LLMMessage,
    LLMRequest,
    ReasoningEffort,
    TextDeltaEvent,
    ToolCallEvent,
    ToolCallMessage,
    ToolResultMessage,
    TurnCompletedEvent,
    UserMessage,
)
from app.aiagent.memory.memory import (
    AiMemoryService,
    DailyBriefLookupResult,
    PromptMode,
    WorkingMemory,
)
from app.aiagent.memory.quota import AiQuotaGuard, QuotaExceededError, QuotaSnapshot
from app.aiagent.orchestrator.events import (
    AgentDoneEvent,
    AgentErrorEvent,
    AgentEvent,
    AgentTextDeltaEvent,
    AgentToolFinishedEvent,
    AgentToolStartedEvent,
)
from app.aiagent.tools.context import ToolContext
from app.aiagent.tools.registry import ToolExecutor, ToolOutput, ToolRegistry, ToolUiTrace

logger = logging.getLogger(__name__)

# =============================================================================
# 推論迴圈預設常數（對應 08-b-agent-orchestrator.md，可由 core/config.py 覆寫）
# =============================================================================
DEFAULT_MAX_STEPS = 4
DEFAULT_TOTAL_TIMEOUT_SECONDS = 60.0
CHAT_REASONING_EFFORT: ReasoningEffort = "low"
DAILY_BRIEF_REASONING_EFFORT: ReasoningEffort = "low"
CHAT_MAX_OUTPUT_TOKENS = 2400
DAILY_BRIEF_MAX_OUTPUT_TOKENS = 1500

SAFE_PARAM_SUMMARY_KEYS = ("query", "day", "days_back", "radius_km", "keyword", "limit")


# =============================================================================
# 單次迴圈執行彙整結構（_LoopOutcome）
# 用途：在多輪 LLM 與工具往返期間累加最終文字、工具軌跡、Token 用量與降級旗標。
# 串接模組：僅於本檔案內由 _run_loop 寫入，並由 run_chat 與 run_daily_brief 讀取持久化。
# =============================================================================
@dataclass
class _LoopOutcome:
    """單次代理推論迴圈的執行摘要與統計結果。"""

    text_chunks: list[str] = field(default_factory=list)
    traces: list[ToolUiTrace] = field(default_factory=list)
    input_tokens: int = 0
    output_tokens: int = 0
    steps: int = 0
    degraded: bool = False
    failed: bool = False

    @property
    def final_text(self) -> str:
        """將全部文字增量合併為最終完整回覆字串。"""

        return "".join(self.text_chunks).strip()


# =============================================================================
# AgentOrchestrator：多輪推論迴圈與雙模式（chat／daily_brief）總協調器
# 用途：協調 08-d（記憶與額度）、08-a（模型串流）與 08-c（工具執行），控制步數、逾時、
#       去重、收斂與中斷不污染資料庫。
# 串接模組：
#   - 呼叫方：未來 router.py（POST /chat/stream、POST /daily-brief/stream）。
#   - 依賴方：llm/protocol.py（LLMClient）、tools/registry.py（ToolRegistry、ToolExecutor）、
#             memory/memory.py（AiMemoryService）、memory/quota.py（AiQuotaGuard）、events.py。
# 方法職責：
#   - run_chat: 處理 #ai 對話；組裝 WorkingMemory、跑多輪迴圈、成功後存 ai_messages 與用量。
#   - run_daily_brief: 處理 #home 當日建議；先查快取（命中不扣額度）、未命中才跑迴圈並寫快取。
#   - _run_loop: 兩模式共用的核心推論迴圈（max_steps、總逾時、tools=[] 最終收斂與異常降級）。
#   - _execute_tool_calls: 套用請求內去重並以 asyncio.gather 並行執行同輪工具呼叫。
#   - _log_run_summary: 寫入不含使用者提問與私密備註的安全結構化日誌。
# =============================================================================
class AgentOrchestrator:
    """統一協調記憶組裝、多輪模型呼叫與工具執行的單一代理協調器。"""

    def __init__(
        self,
        *,
        llm_client: LLMClient,
        tool_registry: ToolRegistry,
        tool_executor: ToolExecutor,
        memory: AiMemoryService,
        quota_guard: AiQuotaGuard,
        max_steps: int = DEFAULT_MAX_STEPS,
        total_timeout_seconds: float = DEFAULT_TOTAL_TIMEOUT_SECONDS,
    ) -> None:
        """注入模型客戶端、工具註冊表、工具執行器、記憶服務與額度守門。"""

        self._llm_client = llm_client
        self._tool_registry = tool_registry
        self._tool_executor = tool_executor
        self._memory = memory
        self._quota_guard = quota_guard
        self._max_steps = max(1, max_steps)
        self._total_timeout_seconds = max(1.0, total_timeout_seconds)

    async def run_chat(
        self,
        ctx: ToolContext,
        user_message: str,
        *,
        attached_catch_log_ids: list[UUID] | None = None,
        quota_snapshot: QuotaSnapshot | None = None,
    ) -> AsyncIterator[AgentEvent]:
        """執行 #ai 戰術對話串流；僅在整輪順利完成時寫入 ai_messages 並累加 Token。"""

        request_id = uuid4().hex[:12]
        started = monotonic()
        outcome = _LoopOutcome()

        try:
            active_quota = quota_snapshot
            if active_quota is None:
                try:
                    active_quota = await self._quota_guard.check_and_reserve(
                        ctx.user_id,
                        ctx.effective_today,
                    )
                except QuotaExceededError as exc:
                    yield _map_quota_error(exc)
                    return

            working_memory = await self._memory.build_chat_memory(
                ctx,
                user_message,
                attached_catch_log_ids=attached_catch_log_ids,
            )

            async for event in self._run_loop(
                working_memory=working_memory,
                ctx=ctx,
                mode="chat",
                max_output_tokens=CHAT_MAX_OUTPUT_TOKENS,
                reasoning_effort=CHAT_REASONING_EFFORT,
                outcome=outcome,
            ):
                yield event

            if outcome.failed:
                self._log_run_summary(
                    request_id=request_id,
                    mode="chat",
                    outcome=outcome,
                    elapsed_ms=_elapsed_ms(started),
                    status="failed",
                )
                return

            saved_message_id: str | None = None
            if outcome.final_text:
                saved_assistant = await self._memory.save_chat_turn(
                    ctx.user_id,
                    user_content=user_message,
                    assistant_content=outcome.final_text,
                    traces=outcome.traces,
                )
                saved_message_id = str(saved_assistant.id)

            await self._quota_guard.record_tokens(
                ctx.user_id,
                ctx.effective_today,
                input_tokens=outcome.input_tokens,
                output_tokens=outcome.output_tokens,
            )
            self._log_run_summary(
                request_id=request_id,
                mode="chat",
                outcome=outcome,
                elapsed_ms=_elapsed_ms(started),
                status="degraded" if outcome.degraded else "completed",
            )
            yield AgentDoneEvent(
                message_id=saved_message_id,
                cached=False,
                trace=outcome.traces,
                quota=active_quota,
            )
        except asyncio.CancelledError:
            self._log_run_summary(
                request_id=request_id,
                mode="chat",
                outcome=outcome,
                elapsed_ms=_elapsed_ms(started),
                status="cancelled",
            )
            raise

    async def run_daily_brief(
        self,
        ctx: ToolContext,
        *,
        latitude: float,
        longitude: float,
        location_name: str | None,
        forecast_date: date,
        force_refresh: bool = False,
        prechecked_lookup: DailyBriefLookupResult | None = None,
        quota_snapshot: QuotaSnapshot | None = None,
    ) -> AsyncIterator[AgentEvent]:
        """執行 #home 當日建議串流；快取命中時直接回傳且不扣每日次數。"""

        request_id = uuid4().hex[:12]
        started = monotonic()
        outcome = _LoopOutcome()

        try:
            lookup = prechecked_lookup
            if lookup is None:
                lookup = await self._memory.lookup_daily_brief(
                    ctx,
                    latitude=latitude,
                    longitude=longitude,
                    forecast_date=forecast_date,
                )

            if not force_refresh and lookup.hit and lookup.record is not None:
                snapshot = quota_snapshot or await self._quota_guard.get_snapshot(
                    ctx.user_id,
                    ctx.effective_today,
                )
                yield AgentTextDeltaEvent(text=lookup.record.content)
                self._log_run_summary(
                    request_id=request_id,
                    mode="daily_brief",
                    outcome=outcome,
                    elapsed_ms=_elapsed_ms(started),
                    status="cache_hit",
                )
                yield AgentDoneEvent(
                    message_id=None,
                    cached=True,
                    trace=lookup.record.trace_summary,
                    quota=snapshot,
                )
                return

            active_quota = quota_snapshot
            if active_quota is None:
                try:
                    active_quota = await self._quota_guard.check_and_reserve(
                        ctx.user_id,
                        ctx.effective_today,
                    )
                except QuotaExceededError as exc:
                    yield _map_quota_error(exc)
                    return

            working_memory = await self._memory.build_daily_brief_memory(
                ctx,
                latitude=latitude,
                longitude=longitude,
                location_name=location_name,
                forecast_date=forecast_date,
            )

            async for event in self._run_loop(
                working_memory=working_memory,
                ctx=ctx,
                mode="daily_brief",
                max_output_tokens=DAILY_BRIEF_MAX_OUTPUT_TOKENS,
                reasoning_effort=DAILY_BRIEF_REASONING_EFFORT,
                outcome=outcome,
            ):
                yield event

            if outcome.failed:
                self._log_run_summary(
                    request_id=request_id,
                    mode="daily_brief",
                    outcome=outcome,
                    elapsed_ms=_elapsed_ms(started),
                    status="failed",
                )
                return

            # 降級結果（如工具失敗或達步數收斂）不寫入長效快取，讓使用者可立即重試。
            if outcome.final_text and not outcome.degraded:
                await self._memory.save_daily_brief(
                    ctx,
                    latitude=latitude,
                    longitude=longitude,
                    forecast_date=forecast_date,
                    content=outcome.final_text,
                    traces=outcome.traces,
                    fingerprint=lookup.current_fingerprint,
                )

            await self._quota_guard.record_tokens(
                ctx.user_id,
                ctx.effective_today,
                input_tokens=outcome.input_tokens,
                output_tokens=outcome.output_tokens,
            )
            self._log_run_summary(
                request_id=request_id,
                mode="daily_brief",
                outcome=outcome,
                elapsed_ms=_elapsed_ms(started),
                status="degraded" if outcome.degraded else "completed",
            )
            yield AgentDoneEvent(
                message_id=None,
                cached=False,
                trace=outcome.traces,
                quota=active_quota,
            )
        except asyncio.CancelledError:
            self._log_run_summary(
                request_id=request_id,
                mode="daily_brief",
                outcome=outcome,
                elapsed_ms=_elapsed_ms(started),
                status="cancelled",
            )
            raise

    async def _run_loop(
        self,
        *,
        working_memory: WorkingMemory,
        ctx: ToolContext,
        mode: PromptMode,
        max_output_tokens: int,
        reasoning_effort: ReasoningEffort,
        outcome: _LoopOutcome,
    ) -> AsyncIterator[AgentEvent]:
        """執行共用推論迴圈：多輪工具呼叫、去重、達步數上限時改以 tools=[] 收斂。"""

        messages: list[LLMMessage] = list(working_memory.messages)
        tool_declarations = self._tool_registry.declarations()
        seen_calls: dict[str, ToolOutput] = {}
        invalid_tool_retries = 0

        try:
            async with asyncio.timeout(self._total_timeout_seconds):
                for step in range(1, self._max_steps + 1):
                    outcome.steps = step
                    request = LLMRequest(
                        system_prompt=working_memory.system_prompt,
                        messages=messages,
                        tools=tool_declarations,
                        reasoning_effort=reasoning_effort,
                        max_output_tokens=max_output_tokens,
                    )

                    step_tool_calls: list[ToolCallEvent] = []
                    step_text_chunks: list[str] = []
                    try:
                        async for llm_event in self._llm_client.stream_turn(request):
                            if isinstance(llm_event, TextDeltaEvent):
                                step_text_chunks.append(llm_event.text)
                                yield AgentTextDeltaEvent(text=llm_event.text)
                            elif isinstance(llm_event, ToolCallEvent):
                                step_tool_calls.append(llm_event)
                            elif isinstance(llm_event, TurnCompletedEvent):
                                outcome.input_tokens += llm_event.usage.input_tokens
                                outcome.output_tokens += llm_event.usage.output_tokens
                    except LLMInvalidToolCallError as exc:
                        if invalid_tool_retries < 1 and step < self._max_steps:
                            invalid_tool_retries += 1
                            outcome.degraded = True
                            messages.append(
                                UserMessage(
                                    content=(
                                        "The previous tool call had invalid JSON arguments. "
                                        "Please retry with valid JSON arguments or answer directly."
                                    )
                                )
                            )
                            continue
                        outcome.failed = True
                        yield _map_llm_error(exc)
                        return
                    except LLMClientError as exc:
                        outcome.failed = True
                        yield _map_llm_error(exc)
                        return

                    if step_text_chunks:
                        outcome.text_chunks.extend(step_text_chunks)

                    # 本輪沒有要求呼叫工具，代表模型已完成回覆。
                    if not step_tool_calls:
                        return

                    # 走到第 max_steps 步仍想叫工具：不再執行新工具，改以 tools=[] 強制收斂。
                    if step == self._max_steps:
                        outcome.degraded = True
                        async for event in self._run_convergence_turn(
                            system_prompt=working_memory.system_prompt,
                            messages=messages,
                            max_output_tokens=max_output_tokens,
                            reasoning_effort=reasoning_effort,
                            outcome=outcome,
                        ):
                            yield event
                        return

                    for call in step_tool_calls:
                        spec = self._tool_registry.get(call.name)
                        yield AgentToolStartedEvent(
                            step=step,
                            tool_name=call.name,
                            i18n_key=spec.i18n_key if spec else "ai.trace.unknown_tool",
                            params_summary=_summarize_tool_params(call.arguments),
                        )

                    results = await self._execute_tool_calls(
                        tool_calls=step_tool_calls,
                        ctx=ctx,
                        seen_calls=seen_calls,
                    )

                    # 先寫入本輪全部 ToolCallMessage，再寫入全部 ToolResultMessage，
                    # 確保 Gemini 並行工具呼叫維持在同一 model turn（保留首筆 thought_signature）。
                    for call, output, _was_duplicate in results:
                        outcome.traces.append(output.for_ui)
                        if output.for_ui.status in ("error", "timeout"):
                            outcome.degraded = True
                        yield AgentToolFinishedEvent(step=step, trace=output.for_ui)

                    for call, _output, _was_duplicate in results:
                        messages.append(
                            ToolCallMessage(
                                call_id=call.call_id,
                                name=call.name,
                                arguments=call.arguments,
                                provider_signature=call.provider_signature,
                            )
                        )
                    for call, output, was_duplicate in results:
                        llm_payload = dict(output.for_llm)
                        if was_duplicate:
                            llm_payload["duplicate_call_note"] = (
                                "Already queried with identical arguments in this request; "
                                "synthesize your answer directly from these results."
                            )
                        messages.append(
                            ToolResultMessage(
                                call_id=call.call_id,
                                name=call.name,
                                result=llm_payload,
                            )
                        )
        except TimeoutError:
            outcome.failed = True
            yield AgentErrorEvent(code="timeout", message_key="ai.error.timeout")

    async def _run_convergence_turn(
        self,
        *,
        system_prompt: str,
        messages: list[LLMMessage],
        max_output_tokens: int,
        reasoning_effort: ReasoningEffort,
        outcome: _LoopOutcome,
    ) -> AsyncIterator[AgentEvent]:
        """達步數上限時以 tools=[] 進行最後一次總結呼叫，避免無窮迴圈。"""

        convergence_messages: list[LLMMessage] = [
            *messages,
            UserMessage(
                content=(
                    "You have reached the tool lookup limit for this request. "
                    "Do not call more tools. Summarize your fishing strategy directly based on "
                    "the observations already gathered, and note any missing details clearly."
                )
            ),
        ]
        request = LLMRequest(
            system_prompt=system_prompt,
            messages=convergence_messages,
            tools=[],
            reasoning_effort=reasoning_effort,
            max_output_tokens=max_output_tokens,
        )
        try:
            async for llm_event in self._llm_client.stream_turn(request):
                if isinstance(llm_event, TextDeltaEvent):
                    outcome.text_chunks.append(llm_event.text)
                    yield AgentTextDeltaEvent(text=llm_event.text)
                elif isinstance(llm_event, TurnCompletedEvent):
                    outcome.input_tokens += llm_event.usage.input_tokens
                    outcome.output_tokens += llm_event.usage.output_tokens
        except LLMClientError as exc:
            outcome.failed = True
            yield _map_llm_error(exc)

    async def _execute_tool_calls(
        self,
        *,
        tool_calls: list[ToolCallEvent],
        ctx: ToolContext,
        seen_calls: dict[str, ToolOutput],
    ) -> list[tuple[ToolCallEvent, ToolOutput, bool]]:
        """針對單輪工具呼叫套用去重並以 asyncio.gather 並行執行。"""

        indexed_results: dict[int, tuple[ToolCallEvent, ToolOutput, bool]] = {}
        pending: list[tuple[int, str, ToolCallEvent]] = []
        in_flight_keys: dict[str, int] = {}

        for idx, call in enumerate(tool_calls):
            cache_key = _tool_call_cache_key(call.name, call.arguments)
            if cache_key in seen_calls:
                indexed_results[idx] = (call, seen_calls[cache_key], True)
                continue
            if cache_key in in_flight_keys:
                # 同一輪中模型重複下達相同工具與參數，待首筆完成後直接共用結果。
                pending.append((idx, cache_key, call))
                continue
            in_flight_keys[cache_key] = idx
            pending.append((idx, cache_key, call))

        unique_to_run = [
            (idx, cache_key, call)
            for idx, cache_key, call in pending
            if in_flight_keys[cache_key] == idx
        ]
        if unique_to_run:
            outputs = await asyncio.gather(
                *(
                    self._tool_executor.execute(call.name, call.arguments, ctx)
                    for _, _, call in unique_to_run
                )
            )
            for (idx, cache_key, call), output in zip(unique_to_run, outputs, strict=True):
                seen_calls[cache_key] = output
                indexed_results[idx] = (call, output, False)

        for idx, cache_key, call in pending:
            if idx not in indexed_results:
                indexed_results[idx] = (call, seen_calls[cache_key], True)

        return [indexed_results[idx] for idx in range(len(tool_calls))]

    def _log_run_summary(
        self,
        *,
        request_id: str,
        mode: PromptMode,
        outcome: _LoopOutcome,
        elapsed_ms: int,
        status: str,
    ) -> None:
        """記錄不含個人提問全文與魚獲備註的安全結構化執行指標。"""

        tools_used = [trace.tool_name for trace in outcome.traces]
        log_fn = logger.warning if status == "failed" else logger.info
        log_fn(
            "AI agent run finished: request_id=%s mode=%s status=%s steps=%d "
            "tools=%s input_tokens=%d output_tokens=%d elapsed_ms=%d",
            request_id,
            mode,
            status,
            outcome.steps,
            tools_used,
            outcome.input_tokens,
            outcome.output_tokens,
            elapsed_ms,
        )


# =============================================================================
# 協調器輔助純函式
# 用途：產生工具去重鍵、過濾對外顯示的參數摘要，以及將例外轉成前端安全錯誤事件。
# 串接模組：由 AgentOrchestrator 內部呼叫；依賴 llm/errors.py、quota.py 與 events.py。
# 函式職責：
#   - _tool_call_cache_key: 將工具名稱與排序後的參數 JSON 轉為去重鍵，避免模型原地重打工具。
#   - _summarize_tool_params: 萃取安全簡短的參數摘要放進 tool_started 事件。
#   - _map_llm_error: 將 LLMClientError 子類別轉為標準 AgentErrorEvent（含 message_key）。
#   - _map_quota_error: 將 QuotaExceededError 轉為標準 AgentErrorEvent。
#   - _elapsed_ms: 計算單調時鐘耗時（毫秒）。
# =============================================================================
def _tool_call_cache_key(name: str, arguments: dict[str, Any]) -> str:
    """以工具名稱與排序鍵 JSON 建立請求內去重鍵。"""

    normalized = json.dumps(arguments, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return f"{name}:{normalized}"


def _summarize_tool_params(arguments: dict[str, Any]) -> dict[str, Any]:
    """保留安全可公開的簡短查詢條件供前端 tool_started 進度提示使用。"""

    summary: dict[str, Any] = {}
    for key in SAFE_PARAM_SUMMARY_KEYS:
        value = arguments.get(key)
        if value is not None and value != "":
            summary[key] = value
    return summary


def _map_llm_error(exc: LLMClientError) -> AgentErrorEvent:
    """將 08-a 內部例外轉譯為標準 AgentErrorEvent，不暴露內部細節。"""

    if isinstance(exc, LLMAuthError):
        return AgentErrorEvent(
            code="service_unconfigured",
            message_key="ai.error.service_unconfigured",
        )
    if isinstance(exc, LLMRateLimitError):
        retry_after = (
            int(exc.retry_after_seconds) if exc.retry_after_seconds is not None else None
        )
        return AgentErrorEvent(
            code="rate_limited",
            message_key="ai.error.rate_limited",
            retry_after_seconds=retry_after,
        )
    if isinstance(exc, LLMTimeoutError):
        return AgentErrorEvent(code="timeout", message_key="ai.error.timeout")
    if isinstance(exc, LLMContentBlockedError):
        return AgentErrorEvent(code="content_blocked", message_key="ai.error.content_blocked")
    return AgentErrorEvent(code="llm_unavailable", message_key="ai.error.llm_unavailable")


def _map_quota_error(exc: QuotaExceededError) -> AgentErrorEvent:
    """將限流或每日額度超限轉為標準 AgentErrorEvent。"""

    message_key = (
        "ai.error.rate_limited" if exc.code == "rate_limited" else "ai.error.quota_exceeded"
    )
    return AgentErrorEvent(
        code=exc.code,
        message_key=message_key,
        retry_after_seconds=exc.retry_after_seconds,
    )


def _elapsed_ms(started: float) -> int:
    """計算自 started 起經過的毫秒數。"""

    return max(0, int((monotonic() - started) * 1000))
