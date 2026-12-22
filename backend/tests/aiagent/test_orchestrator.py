"""AgentOrchestrator 多輪推論迴圈、工具去重、收斂、快取與取消行為的離線單元測試。"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Callable
from datetime import date, datetime, timedelta, timezone
from uuid import UUID, uuid4

from app.aiagent.llm.errors import LLMInvalidToolCallError, LLMRateLimitError
from app.aiagent.llm.schemas import (
    LLMRequest,
    LLMStreamEvent,
    LLMUsage,
    TextDeltaEvent,
    ToolCallEvent,
    TurnCompletedEvent,
)
from app.aiagent.memory.memory import AiMemoryService
from app.aiagent.memory.quota import AiQuotaGuard, InMemoryRpmLimiter
from app.aiagent.orchestrator.events import (
    AgentDoneEvent,
    AgentErrorEvent,
    AgentEvent,
    AgentTextDeltaEvent,
    AgentToolFinishedEvent,
    AgentToolStartedEvent,
)
from app.aiagent.orchestrator.orchestrator import AgentOrchestrator
from app.aiagent.tools import (
    SelectedLocation,
    ToolContext,
    ToolExecutor,
    build_default_tool_registry,
)
from app.catch_logs.schemas import CatchLocation, CatchMapMarker
from app.weather.errors import ProviderError
from tests.aiagent.test_memory_and_quota import FakeAttachmentReader, InMemoryAiRepository
from tests.aiagent.test_tools import BASS, FakeCatchLogService, FakeSpeciesRepo, FakeWeatherBackend

TAIPEI_OFFSET = timezone(timedelta(hours=8))
USER_A = UUID("11111111-1111-1111-1111-111111111111")


class ScriptedLLMClient:
    """依腳本回放多輪 LLM 串流事件或例外的離線假客戶端。"""

    def __init__(self, turns: list[Callable[[LLMRequest], AsyncIterator[LLMStreamEvent]]]) -> None:
        """設定每一輪 stream_turn 要執行的腳本處理函式。"""

        self._turns = list(turns)
        self.requests: list[LLMRequest] = []

    async def stream_turn(self, request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        """記錄送進來的 LLMRequest 並回放下一輪事件。"""

        self.requests.append(request)
        if not self._turns:
            raise AssertionError("Unexpected extra LLM stream_turn call.")
        handler = self._turns.pop(0)
        async for event in handler(request):
            yield event


def _turn_events(*events: LLMStreamEvent) -> Callable[[LLMRequest], AsyncIterator[LLMStreamEvent]]:
    """將固定事件序列包裝為單輪腳本。"""

    async def handler(_request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        for item in events:
            yield item

    return handler


def _turn_error(exc: Exception) -> Callable[[LLMRequest], AsyncIterator[LLMStreamEvent]]:
    """建立會立即拋出指定例外的單輪腳本。"""

    async def handler(_request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        raise exc
        yield  # pragma: no cover

    return handler


def _make_ctx() -> ToolContext:
    """建立固定時間與日月潭地點的測試 ToolContext。"""

    return ToolContext(
        user_id=USER_A,
        locale="zh-TW",
        now=datetime(2026, 12, 17, 14, 0, tzinfo=TAIPEI_OFFSET),
        selected_location=SelectedLocation(latitude=23.8612, longitude=120.9154, name="日月潭"),
        selected_date=date(2026, 12, 17),
    )


def _build_stack(
    turns: list[Callable[[LLMRequest], AsyncIterator[LLMStreamEvent]]],
    *,
    weather_backend: FakeWeatherBackend | None = None,
    catch_service: FakeCatchLogService | None = None,
    max_steps: int = 4,
    total_timeout_seconds: float = 60.0,
) -> tuple[AgentOrchestrator, ScriptedLLMClient, InMemoryAiRepository, FakeWeatherBackend]:
    """一次組裝離線 Orchestrator、假 LLM、記憶體 Repository 與 6 個工具。"""

    weather = weather_backend or FakeWeatherBackend()
    catches = catch_service or FakeCatchLogService()
    registry = build_default_tool_registry(
        forecast_service=weather,
        weather_service=weather,
        catch_log_service=catches,
        species_repo=FakeSpeciesRepo(),
    )
    repo = InMemoryAiRepository()
    memory = AiMemoryService(repository=repo, catch_log_reader=FakeAttachmentReader([]))
    quota = AiQuotaGuard(
        rpm_limiter=InMemoryRpmLimiter(max_requests=60),
        usage_repository=repo,
        daily_limit=100,
    )
    llm = ScriptedLLMClient(turns)
    orchestrator = AgentOrchestrator(
        llm_client=llm,
        tool_registry=registry,
        tool_executor=ToolExecutor(registry),
        memory=memory,
        quota_guard=quota,
        max_steps=max_steps,
        total_timeout_seconds=total_timeout_seconds,
    )
    return orchestrator, llm, repo, weather


async def _drain(stream: AsyncIterator[AgentEvent]) -> list[AgentEvent]:
    """收集整個非同步事件流供斷言。"""

    return [event async for event in stream]


def test_chat_multi_step_and_parallel_tools_persists_history_and_tokens() -> None:
    """驗證三輪工具鏈（先查地名 → 並行查天氣與附近魚獲 → 串流回答）與 Token／對話持久化。"""

    marker = CatchMapMarker(
        id=uuid4(),
        location=CatchLocation(latitude=23.8620, longitude=120.9160),
        caught_at=datetime(2026, 12, 15, 7, 0, tzinfo=TAIPEI_OFFSET),
        species=BASS,
    )
    catch_service = FakeCatchLogService(markers=[(USER_A, marker)])
    orchestrator, llm, repo, weather = _build_stack(
        [
            # Turn 1：查地名
            _turn_events(
                ToolCallEvent(call_id="c1", name="search_location", arguments={"query": "日月潭"}),
                TurnCompletedEvent(
                    finish_reason="tool_calls",
                    usage=LLMUsage(input_tokens=100, output_tokens=20),
                ),
            ),
            # Turn 2：並行查天氣與附近魚獲
            _turn_events(
                ToolCallEvent(
                    call_id="c2",
                    name="get_weather_forecast",
                    arguments={"latitude": 23.8612, "longitude": 120.9154},
                ),
                ToolCallEvent(
                    call_id="c3",
                    name="get_nearby_catch_logs",
                    arguments={"latitude": 23.8612, "longitude": 120.9154, "radius_km": 10},
                ),
                TurnCompletedEvent(
                    finish_reason="tool_calls",
                    usage=LLMUsage(input_tokens=180, output_tokens=30),
                ),
            ),
            # Turn 3：逐字吐出最終策略
            _turn_events(
                TextDeltaEvent(text="日月潭今日氣壓下降，"),
                TextDeltaEvent(text="建議傍晚改釣背風灣黑鱸。"),
                TurnCompletedEvent(
                    finish_reason="stop",
                    usage=LLMUsage(input_tokens=260, output_tokens=45),
                ),
            ),
        ],
        catch_service=catch_service,
    )

    events = asyncio.run(_drain(orchestrator.run_chat(_make_ctx(), "今天適合去日月潭釣魚嗎？")))

    started_tools = [e.tool_name for e in events if isinstance(e, AgentToolStartedEvent)]
    finished_tools = [e.trace.tool_name for e in events if isinstance(e, AgentToolFinishedEvent)]
    text = "".join(e.text for e in events if isinstance(e, AgentTextDeltaEvent))
    done_event = events[-1]

    assert started_tools == ["search_location", "get_weather_forecast", "get_nearby_catch_logs"]
    assert finished_tools == ["search_location", "get_weather_forecast", "get_nearby_catch_logs"]
    assert text == "日月潭今日氣壓下降，建議傍晚改釣背風灣黑鱸。"
    assert isinstance(done_event, AgentDoneEvent)
    assert done_event.message_id is not None
    assert len(done_event.trace) == 3
    assert done_event.quota is not None
    assert done_event.quota.used == 1
    assert len(llm.requests) == 3
    assert weather.weather_calls == 1

    # 驗證已寫入 ai_messages 與累計 3 輪 Token
    assert len(repo.messages) == 2
    assert repo.messages[0].content == "今天適合去日月潭釣魚嗎？"
    assert repo.messages[1].content == text
    usage = asyncio.run(repo.get_daily_usage(USER_A, date(2026, 12, 17)))
    assert (usage.input_tokens, usage.output_tokens) == (540, 95)


def test_orchestrator_converges_with_empty_tools_at_max_steps() -> None:
    """驗證走到第 max_steps 步仍要求叫工具時，停止執行新工具並以 tools=[] 收斂。"""

    orchestrator, llm, _repo, weather = _build_stack(
        [
            # Step 1：正常查天氣
            _turn_events(
                ToolCallEvent(call_id="c1", name="get_weather_forecast", arguments={}),
                TurnCompletedEvent(finish_reason="tool_calls", usage=LLMUsage(input_tokens=50)),
            ),
            # Step 2（已達 max_steps=2）：模型仍試圖呼叫新工具
            _turn_events(
                ToolCallEvent(call_id="c2", name="search_my_catch_logs", arguments={}),
                TurnCompletedEvent(finish_reason="tool_calls", usage=LLMUsage(input_tokens=80)),
            ),
            # 收斂呼叫（必須傳入 tools=[]）
            _turn_events(
                TextDeltaEvent(text="已依目前天氣整理基礎建議，尚未查詢歷史魚獲。"),
                TurnCompletedEvent(
                    finish_reason="stop",
                    usage=LLMUsage(input_tokens=90, output_tokens=25),
                ),
            ),
        ],
        max_steps=2,
    )

    events = asyncio.run(_drain(orchestrator.run_chat(_make_ctx(), "分析今天釣況")))

    assert weather.weather_calls == 1
    assert len(llm.requests) == 3
    assert len(llm.requests[0].tools) == 6
    assert llm.requests[2].tools == []
    assert isinstance(events[-1], AgentDoneEvent)
    assert len(events[-1].trace) == 1  # 第 2 步的工具不該被執行


def test_orchestrator_deduplicates_identical_tool_calls_within_request() -> None:
    """驗證同一請求內以相同參數重複呼叫同一工具時，命中去重不重打底層服務。"""

    orchestrator, llm, _repo, weather = _build_stack(
        [
            _turn_events(
                ToolCallEvent(call_id="c1", name="get_weather_forecast", arguments={}),
                TurnCompletedEvent(finish_reason="tool_calls"),
            ),
            _turn_events(
                ToolCallEvent(call_id="c2", name="get_weather_forecast", arguments={}),
                TurnCompletedEvent(finish_reason="tool_calls"),
            ),
            _turn_events(
                TextDeltaEvent(text="整合結果完畢。"),
                TurnCompletedEvent(finish_reason="stop"),
            ),
        ]
    )

    events = asyncio.run(_drain(orchestrator.run_chat(_make_ctx(), "重複查天氣測試")))

    assert weather.weather_calls == 1
    assert isinstance(events[-1], AgentDoneEvent)
    # 確認第 3 輪收到的第二次工具結果附帶了去重提示
    last_tool_result = llm.requests[2].messages[-1]
    assert "duplicate_call_note" in last_tool_result.result  # type: ignore[union-attr]


def test_daily_brief_cache_hit_skips_llm_and_quota_and_force_refresh_recomputes() -> None:
    """驗證當日建議命中快取時不呼叫模型也不扣每日額度，force_refresh 才重新計算。"""

    orchestrator, llm, repo, _weather = _build_stack(
        [
            _turn_events(
                TextDeltaEvent(text="首版當日建議：清晨氣壓微降適合岸拋。"),
                TurnCompletedEvent(
                    finish_reason="stop",
                    usage=LLMUsage(input_tokens=60, output_tokens=20),
                ),
            ),
            _turn_events(
                TextDeltaEvent(text="強制重算建議：傍晚風勢轉弱。"),
                TurnCompletedEvent(
                    finish_reason="stop",
                    usage=LLMUsage(input_tokens=70, output_tokens=22),
                ),
            ),
        ]
    )
    ctx = _make_ctx()
    day = date(2026, 12, 17)

    async def run() -> None:
        # 1. 首次產生 → 呼叫 LLM、扣 1 次額度、寫入快取
        first = await _drain(
            orchestrator.run_daily_brief(
                ctx,
                latitude=23.8612,
                longitude=120.9154,
                location_name="日月潭",
                forecast_date=day,
            )
        )
        assert isinstance(first[-1], AgentDoneEvent)
        assert first[-1].cached is False
        assert first[-1].quota is not None and first[-1].quota.used == 1
        assert len(llm.requests) == 1

        # 2. 再次請求同地點日期 → 命中快取、不呼叫 LLM、額度維持 1
        second = await _drain(
            orchestrator.run_daily_brief(
                ctx,
                latitude=23.8612,
                longitude=120.9154,
                location_name="日月潭",
                forecast_date=day,
            )
        )
        assert isinstance(second[-1], AgentDoneEvent)
        assert second[-1].cached is True
        assert second[-1].quota is not None and second[-1].quota.used == 1
        assert len(llm.requests) == 1
        assert "".join(e.text for e in second if isinstance(e, AgentTextDeltaEvent)).startswith(
            "首版當日建議"
        )

        # 3. force_refresh=True → 強制呼叫 LLM 並更新快取、額度變為 2
        third = await _drain(
            orchestrator.run_daily_brief(
                ctx,
                latitude=23.8612,
                longitude=120.9154,
                location_name="日月潭",
                forecast_date=day,
                force_refresh=True,
            )
        )
        assert isinstance(third[-1], AgentDoneEvent)
        assert third[-1].cached is False
        assert third[-1].quota is not None and third[-1].quota.used == 2
        assert len(llm.requests) == 2

        usage = await repo.get_daily_usage(USER_A, day)
        assert usage.request_count == 2

    asyncio.run(run())


def test_tool_error_degrades_gracefully_and_skips_daily_brief_cache() -> None:
    """驗證單一工具失敗時迴圈降級作答不中斷，且降級後的當日建議不寫入長效快取。"""

    failing_weather = FakeWeatherBackend(fail_weather=ProviderError("open_meteo", "timeout"))
    orchestrator, _llm, repo, _ = _build_stack(
        [
            _turn_events(
                ToolCallEvent(call_id="c1", name="get_weather_forecast", arguments={}),
                TurnCompletedEvent(finish_reason="tool_calls"),
            ),
            _turn_events(
                TextDeltaEvent(text="天氣暫時無法查詢，建議依現場風勢調整作釣。"),
                TurnCompletedEvent(finish_reason="stop"),
            ),
        ],
        weather_backend=failing_weather,
    )

    events = asyncio.run(
        _drain(
            orchestrator.run_daily_brief(
                _make_ctx(),
                latitude=23.8612,
                longitude=120.9154,
                location_name="日月潭",
                forecast_date=date(2026, 12, 17),
            )
        )
    )

    assert isinstance(events[-1], AgentDoneEvent)
    assert events[-1].trace[0].status == "error"
    assert repo.briefs == {}


def test_client_cancellation_does_not_persist_partial_reply() -> None:
    """驗證前端中途取消串流時，半截文字不寫入 ai_messages 污染後續上下文。"""

    async def slow_stream(_request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        yield TextDeltaEvent(text="前半段回覆…")
        await asyncio.sleep(0.2)
        yield TextDeltaEvent(text="不該出現的後半段")
        yield TurnCompletedEvent(finish_reason="stop")

    orchestrator, _llm, repo, _ = _build_stack([slow_stream])

    async def run() -> None:
        stream = orchestrator.run_chat(_make_ctx(), "中途取消測試")
        first = await anext(stream)
        assert first == AgentTextDeltaEvent(text="前半段回覆…")
        await stream.aclose()

    asyncio.run(run())
    assert repo.messages == []


def test_llm_errors_retry_invalid_tool_once_and_map_rate_limit_and_timeout() -> None:
    """驗證非法工具呼叫退回重試一次、429 映射為標準錯誤事件與總逾時中止。"""

    # 1. LLMInvalidToolCallError 於尚有步數時退回一次提示並恢復成功
    orchestrator_recover, llm_recover, repo_recover, _ = _build_stack(
        [
            _turn_error(LLMInvalidToolCallError("gemini", "malformed_json")),
            _turn_events(
                TextDeltaEvent(text="修正後成功回覆。"),
                TurnCompletedEvent(finish_reason="stop"),
            ),
        ]
    )
    recovered = asyncio.run(_drain(orchestrator_recover.run_chat(_make_ctx(), "測試修正")))
    assert isinstance(recovered[-1], AgentDoneEvent)
    assert len(llm_recover.requests) == 2
    assert len(repo_recover.messages) == 2

    # 2. LLMRateLimitError 立即發出 rate_limited 錯誤事件且不寫入對話表
    orchestrator_rl, _llm, repo_rl, _ = _build_stack(
        [_turn_error(LLMRateLimitError("gemini", retry_after_seconds=15.0))]
    )
    rl_events = asyncio.run(_drain(orchestrator_rl.run_chat(_make_ctx(), "測試限流")))
    assert rl_events == [
        AgentErrorEvent(
            code="rate_limited",
            message_key="ai.error.rate_limited",
            retry_after_seconds=15,
        )
    ]
    assert repo_rl.messages == []

    # 3. 總耗時逾時發出 timeout 錯誤事件且不寫入對話表
    async def hanging_turn(_request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        await asyncio.sleep(0.2)
        yield TurnCompletedEvent(finish_reason="stop")

    orchestrator_to, _llm, repo_to, _ = _build_stack(
        [hanging_turn],
        total_timeout_seconds=1.0,
    )
    orchestrator_to._total_timeout_seconds = 0.03
    to_events = asyncio.run(_drain(orchestrator_to.run_chat(_make_ctx(), "測試總逾時")))
    assert to_events == [AgentErrorEvent(code="timeout", message_key="ai.error.timeout")]
    assert repo_to.messages == []


def test_parallel_tool_calls_are_grouped_before_tool_results_for_gemini_signature_replay() -> None:
    """驗證同輪並行工具呼叫會先連續寫入全部 ToolCallMessage，再寫入全部 ToolResultMessage。"""

    orchestrator, llm_client, _repo, _weather = _build_stack(
        [
            _turn_events(
                ToolCallEvent(
                    call_id="c1",
                    name="get_weather_forecast",
                    arguments={"day": "2026-12-17"},
                    provider_signature="sig-turn-1",
                ),
                ToolCallEvent(
                    call_id="c2",
                    name="get_nearby_catch_logs",
                    arguments={"radius_km": 10},
                    provider_signature=None,
                ),
                TurnCompletedEvent(finish_reason="tool_calls"),
            ),
            _turn_events(
                TextDeltaEvent(text="已完成並行查證。"),
                TurnCompletedEvent(finish_reason="stop"),
            ),
        ]
    )

    events = asyncio.run(_drain(orchestrator.run_chat(_make_ctx(), "今天適合釣魚嗎？")))
    assert isinstance(events[-1], AgentDoneEvent)
    assert len(llm_client.requests) == 2

    turn2_roles = [msg.role for msg in llm_client.requests[1].messages]
    assert turn2_roles == ["user", "tool_call", "tool_call", "tool_result", "tool_result"]

