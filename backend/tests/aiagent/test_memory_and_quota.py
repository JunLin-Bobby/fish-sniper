"""AI 代理 Memory、當日建議快取、限流額度與 SupabaseAiRepository 的離線單元測試。"""

from __future__ import annotations

import asyncio
import json
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from uuid import UUID, uuid4

import httpx
import pytest

from app.aiagent.llm.schemas import AssistantMessage, UserMessage
from app.aiagent.memory.memory import (
    AiMemoryService,
    compute_brief_expires_at,
    estimate_tokens,
    make_location_key,
    trim_history_messages,
)
from app.aiagent.memory.quota import AiQuotaGuard, InMemoryRpmLimiter, QuotaExceededError
from app.aiagent.memory.supabase_repository import (
    AiMessagePage,
    AiMessageRecord,
    DailyBriefCacheRecord,
    DailyUsageRecord,
    SupabaseAiRepository,
)
from app.aiagent.tools.context import SelectedLocation, ToolContext
from app.aiagent.tools.registry import ToolUiTrace
from app.catch_logs.schemas import CatchLocation, CatchLogRecord
from app.catch_logs.service import CatchLogNotFoundError
from app.db.client import SupabaseRestClient
from app.fish_species.schemas import FishSpecies

TAIPEI_OFFSET = timezone(timedelta(hours=8))
USER_A = UUID("11111111-1111-1111-1111-111111111111")
USER_B = UUID("22222222-2222-2222-2222-222222222222")
BASS = FishSpecies(
    id=UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
    name_zh_tw="黑鱸",
    name_en="Largemouth Bass",
    alias_zh_tw="大口黑鱸",
    is_active=True,
    is_unknown=False,
)


def _make_ctx(
    *,
    user_id: UUID = USER_A,
    locale: Literal["zh-TW", "en"] = "zh-TW",
    now: datetime | None = None,
) -> ToolContext:
    """建立固定時間與地點的測試 ToolContext。"""

    return ToolContext(
        user_id=user_id,
        locale=locale,
        now=now or datetime(2026, 12, 17, 15, 0, tzinfo=TAIPEI_OFFSET),
        selected_location=SelectedLocation(latitude=23.8612, longitude=120.9154, name="日月潭"),
        selected_date=date(2026, 12, 17),
    )


def _make_catch_record(
    *,
    user_id: UUID = USER_A,
    notes: str | None = "清晨岸邊米諾中魚",
) -> CatchLogRecord:
    """建立測試用魚獲紀錄供聊天室附件預載測試。"""

    ts = datetime(2026, 12, 15, 6, 30, tzinfo=TAIPEI_OFFSET)
    return CatchLogRecord(
        id=uuid4(),
        user_id=user_id,
        created_at=ts,
        updated_at=ts,
        caught_at=ts,
        species_id=BASS.id,
        species=BASS,
        fishing_method="lure",
        length_cm=40.0,
        weight_g=1000.0,
        notes=notes,
        location=CatchLocation(latitude=23.8612, longitude=120.9154),
    )


class InMemoryAiRepository:
    """離線記憶體版 AI Repository，實作 Memory 與 Usage 兩個 Protocol 供服務測試。"""

    def __init__(self) -> None:
        """初始化獨立的對話、快取、魚獲指紋與每日額度儲存。"""

        self.messages: list[AiMessageRecord] = []
        self.briefs: dict[tuple[UUID, str, date, str], DailyBriefCacheRecord] = {}
        self.fingerprints: dict[UUID, str] = {}
        self.usage: dict[tuple[UUID, date], DailyUsageRecord] = {}

    async def list_messages(
        self,
        user_id: UUID,
        *,
        limit: int,
        before_id: UUID | None = None,
    ) -> AiMessagePage:
        """模擬依擁有者與游標分頁讀取對話。"""

        owned = [msg for msg in self.messages if msg.user_id == user_id]
        if before_id is not None:
            idx = next((i for i, m in enumerate(owned) if m.id == before_id), None)
            if idx is None:
                return AiMessagePage(items=[], has_more=False)
            owned = owned[:idx]
        has_more = len(owned) > limit
        return AiMessagePage(items=owned[-limit:], has_more=has_more)

    async def list_recent_messages(self, user_id: UUID, *, limit: int) -> list[AiMessageRecord]:
        """回傳該帳號最新 N 則對話（時間由舊到新）。"""

        owned = [msg for msg in self.messages if msg.user_id == user_id]
        return owned[-limit:] if limit > 0 else []

    async def append_chat_turn(
        self,
        user_id: UUID,
        *,
        user_content: str,
        assistant_content: str,
        trace_summary: list[ToolUiTrace],
    ) -> tuple[AiMessageRecord, AiMessageRecord]:
        """新增本輪 user 與 assistant 訊息。"""

        base_ts = datetime(2026, 12, 17, 15, 0, tzinfo=TAIPEI_OFFSET) + timedelta(
            seconds=len(self.messages)
        )
        u_row = AiMessageRecord(
            id=uuid4(),
            user_id=user_id,
            role="user",
            content=user_content,
            trace_summary=[],
            created_at=base_ts,
        )
        a_row = AiMessageRecord(
            id=uuid4(),
            user_id=user_id,
            role="assistant",
            content=assistant_content,
            trace_summary=trace_summary,
            created_at=base_ts + timedelta(milliseconds=1),
        )
        self.messages.extend([u_row, a_row])
        return u_row, a_row

    async def clear_messages(self, user_id: UUID) -> None:
        """只刪除指定帳號的對話，保留其他帳號與每日用量。"""

        self.messages = [msg for msg in self.messages if msg.user_id != user_id]

    async def get_daily_brief_cache(
        self,
        user_id: UUID,
        *,
        location_key: str,
        forecast_date: date,
        locale: Literal["zh-TW", "en"],
    ) -> DailyBriefCacheRecord | None:
        """讀取當日建議快取。"""

        return self.briefs.get((user_id, location_key, forecast_date, locale))

    async def upsert_daily_brief_cache(
        self,
        record: DailyBriefCacheRecord,
    ) -> DailyBriefCacheRecord:
        """覆寫當日建議快取。"""

        key = (record.user_id, record.location_key, record.forecast_date, record.locale)
        self.briefs[key] = record
        return record

    async def get_catch_logs_fingerprint(self, user_id: UUID) -> str:
        """回傳該帳號當前的模擬魚獲指紋。"""

        return self.fingerprints.get(user_id, "0:none")

    async def get_daily_usage(self, user_id: UUID, usage_date: date) -> DailyUsageRecord:
        """查詢當日用量。"""

        return self.usage.get(
            (user_id, usage_date),
            DailyUsageRecord(user_id=user_id, usage_date=usage_date),
        )

    async def reserve_daily_quota(
        self,
        user_id: UUID,
        usage_date: date,
        *,
        daily_limit: int,
    ) -> DailyUsageRecord | None:
        """模擬資料庫原子檢查並遞增 1 次每日額度。"""

        current = await self.get_daily_usage(user_id, usage_date)
        if current.request_count >= daily_limit:
            return None
        updated = current.model_copy(update={"request_count": current.request_count + 1})
        self.usage[(user_id, usage_date)] = updated
        return updated

    async def record_token_usage(
        self,
        user_id: UUID,
        usage_date: date,
        *,
        input_tokens: int,
        output_tokens: int,
    ) -> None:
        """累加當日 Token 用量。"""

        current = await self.get_daily_usage(user_id, usage_date)
        self.usage[(user_id, usage_date)] = current.model_copy(
            update={
                "input_tokens": current.input_tokens + input_tokens,
                "output_tokens": current.output_tokens + output_tokens,
            }
        )


class FakeAttachmentReader:
    """模擬只讀本人紀錄的魚獲查詢器。"""

    def __init__(self, records: list[CatchLogRecord]) -> None:
        """保存測試紀錄清單。"""

        self._records = records

    async def get_for_user(self, user_id: UUID, log_id: UUID) -> CatchLogRecord:
        """只回傳屬於 user_id 的紀錄，否則拋出 CatchLogNotFoundError。"""

        for record in self._records:
            if record.user_id == user_id and record.id == log_id:
                return record
        raise CatchLogNotFoundError()


def test_chat_memory_trims_history_by_turns_and_budget_without_tool_json() -> None:
    """確認歷史超過 10 則與 Token 預算時由舊往新裁剪、永留新提問且不帶舊工具 JSON。"""

    repo = InMemoryAiRepository()
    service = AiMemoryService(
        repository=repo,
        catch_log_reader=FakeAttachmentReader([]),
        history_limit=10,
        history_token_budget=4000,
    )

    async def run() -> None:
        trace = [
            ToolUiTrace(
                tool_name="get_weather_forecast",
                status="ok",
                i18n_key="ai.trace.weather",
                display_data={"raw_secret_marker": "SHOULD_NOT_ENTER_PROMPT"},
            )
        ]
        for idx in range(7):
            await service.save_chat_turn(
                USER_A,
                user_content=f"第 {idx} 次提問",
                assistant_content=f"第 {idx} 次回覆",
                traces=trace,
            )

        # 前端分頁仍可讀到完整 14 則歷史
        page = await service.list_chat_history(USER_A, limit=20)
        assert len(page.items) == 14
        assert page.has_more is False

        # 送進模型的 Working Memory 僅取最近 10 則歷史 + 最新提問（共 11 則）
        working = await service.build_chat_memory(_make_ctx(), "今天適合釣黑鱸嗎？")
        assert len(working.messages) == 11
        assert working.messages[0] == UserMessage(content="第 2 次提問")
        assert working.messages[-2] == AssistantMessage(content="第 6 次回覆")
        assert working.messages[-1] == UserMessage(content="今天適合釣黑鱸嗎？")

        # 舊工具 trace 不進歷史訊息，且程序記憶包含無資料主動追問規則
        dumped_messages = json.dumps([m.model_dump() for m in working.messages], ensure_ascii=False)
        assert "SHOULD_NOT_ENTER_PROMPT" not in dumped_messages
        assert "慣用釣法" in working.system_prompt or "偏好的釣法" in working.system_prompt
        assert "日月潭" in working.system_prompt

    asyncio.run(run())

    # 測試嚴格 Token 預算裁剪（保留較新訊息）
    now = datetime(2026, 12, 17, 15, 0, tzinfo=TAIPEI_OFFSET)
    long_records = [
        AiMessageRecord(
            id=uuid4(),
            user_id=USER_A,
            role="user",
            content="舊" * 150,
            created_at=now,
        ),
        AiMessageRecord(
            id=uuid4(),
            user_id=USER_A,
            role="assistant",
            content="新回覆",
            created_at=now + timedelta(seconds=1),
        ),
    ]
    trimmed = trim_history_messages(long_records, max_messages=10, token_budget=20)
    assert trimmed == [AssistantMessage(content="新回覆")]
    assert estimate_tokens("hello world") >= 1
    assert estimate_tokens("") == 0


def test_chat_memory_preloads_owned_attachments_as_text_only() -> None:
    """確認聊天室魚獲附件只預載本人紀錄純文字摘要、忽略他人 UUID 且最多 3 筆。"""

    mine1 = _make_catch_record(user_id=USER_A, notes="用米諾中魚")
    mine2 = _make_catch_record(user_id=USER_A, notes="用軟蟲貼底")
    other = _make_catch_record(user_id=USER_B, notes="別人的秘密釣點")
    repo = InMemoryAiRepository()
    service = AiMemoryService(
        repository=repo,
        catch_log_reader=FakeAttachmentReader([mine1, mine2, other]),
    )

    async def run() -> None:
        working = await service.build_chat_memory(
            _make_ctx(user_id=USER_A),
            "我今天想用類似釣法，適合嗎？",
            attached_catch_log_ids=[mine1.id, other.id, mine1.id, mine2.id],
        )
        latest = working.messages[-1]
        assert isinstance(latest, UserMessage)
        assert "用米諾中魚" in latest.content
        assert "用軟蟲貼底" in latest.content
        assert "別人的秘密釣點" not in latest.content
        assert str(USER_A) not in latest.content
        assert "我今天想用類似釣法，適合嗎？" in latest.content

    asyncio.run(run())


def test_daily_brief_cache_hits_expires_and_invalidates_on_catch_fingerprint_change() -> None:
    """確認當日建議快取命中、過期、跨日截斷，且魚獲變動改變指紋後自動失效。"""

    repo = InMemoryAiRepository()
    repo.fingerprints[USER_A] = "3:2026-12-16T08:00:00.000000Z"
    service = AiMemoryService(
        repository=repo,
        catch_log_reader=FakeAttachmentReader([]),
        daily_brief_ttl_seconds=10_800,
    )
    day = date(2026, 12, 17)
    base_now = datetime(2026, 12, 17, 10, 0, tzinfo=TAIPEI_OFFSET)

    async def run() -> None:
        ctx = _make_ctx(now=base_now)
        miss = await service.lookup_daily_brief(
            ctx,
            latitude=23.86124,
            longitude=120.91541,
            forecast_date=day,
        )
        assert miss.hit is False
        assert miss.current_fingerprint == "3:2026-12-16T08:00:00.000000Z"

        await service.save_daily_brief(
            ctx,
            latitude=23.86124,
            longitude=120.91541,
            forecast_date=day,
            content="今日氣壓微降，建議傍晚釣背風岸。",
            traces=[],
            fingerprint=miss.current_fingerprint,
        )

        # 2 小時後同地點（四位小數一致）且指紋不變 → 命中快取
        hit = await service.lookup_daily_brief(
            _make_ctx(now=base_now + timedelta(hours=2)),
            latitude=23.86121,
            longitude=120.91544,
            forecast_date=day,
        )
        assert hit.hit is True
        assert hit.record is not None
        assert "氣壓微降" in hit.record.content

        # 超過 3 小時 TTL → 快取過期失效
        expired = await service.lookup_daily_brief(
            _make_ctx(now=base_now + timedelta(hours=3, minutes=1)),
            latitude=23.8612,
            longitude=120.9154,
            forecast_date=day,
        )
        assert expired.hit is False

        # 模擬使用者新增魚獲導致指紋變動 → 即使仍在 3 小時內也立即失效
        repo.fingerprints[USER_A] = "4:2026-12-17T10:30:00.000000Z"
        invalidated = await service.lookup_daily_brief(
            _make_ctx(now=base_now + timedelta(minutes=35)),
            latitude=23.8612,
            longitude=120.9154,
            forecast_date=day,
        )
        assert invalidated.hit is False
        assert invalidated.current_fingerprint == "4:2026-12-17T10:30:00.000000Z"

    asyncio.run(run())

    # 22:30 產生的今日快取不應跨過隔日 00:00
    late_now = datetime(2026, 12, 17, 22, 30, tzinfo=TAIPEI_OFFSET)
    expires = compute_brief_expires_at(late_now, forecast_date=day, ttl_seconds=10_800)
    assert expires == datetime(2026, 12, 18, 0, 0, tzinfo=TAIPEI_OFFSET)
    assert make_location_key(23.86124, 120.91549) == "23.8612,120.9155"


def test_clear_chat_isolates_accounts_and_preserves_daily_quota() -> None:
    """確認清除對話只刪本人紀錄且不重設當日額度計數。"""

    repo = InMemoryAiRepository()
    memory = AiMemoryService(repository=repo, catch_log_reader=FakeAttachmentReader([]))
    guard = AiQuotaGuard(
        rpm_limiter=InMemoryRpmLimiter(max_requests=60),
        usage_repository=repo,
        daily_limit=100,
    )
    today = date(2026, 12, 17)

    async def run() -> None:
        await guard.check_and_reserve(USER_A, today)
        await memory.save_chat_turn(
            USER_A, user_content="A 提問", assistant_content="A 回覆", traces=[]
        )
        await memory.save_chat_turn(
            USER_B, user_content="B 提問", assistant_content="B 回覆", traces=[]
        )

        await memory.clear_chat_history(USER_A)

        a_page = await memory.list_chat_history(USER_A)
        b_page = await memory.list_chat_history(USER_B)
        snapshot = await guard.get_snapshot(USER_A, today)
        assert a_page.items == []
        assert len(b_page.items) == 2
        assert snapshot.used == 1
        assert snapshot.remaining == 99

    asyncio.run(run())


def test_quota_guard_enforces_rpm_sliding_window_and_rpd_limit() -> None:
    """確認記憶體 RPM 滑動視窗與每日 RPD 上限皆正確攔截並回報重試秒數與重置時間。"""

    clock_value = [1000.0]
    rpm = InMemoryRpmLimiter(
        max_requests=2,
        window_seconds=60.0,
        clock=lambda: clock_value[0],
    )
    repo = InMemoryAiRepository()
    fixed_now = datetime(2026, 12, 17, 23, 0, tzinfo=TAIPEI_OFFSET)
    guard = AiQuotaGuard(
        rpm_limiter=rpm,
        usage_repository=repo,
        daily_limit=3,
        now_provider=lambda: fixed_now,
    )
    today = date(2026, 12, 17)

    async def run() -> None:
        s1 = await guard.check_and_reserve(USER_A, today)
        s2 = await guard.check_and_reserve(USER_A, today)
        assert (s1.used, s2.used) == (1, 2)

        # 同分鐘第 3 次觸發 RPM 限流
        with pytest.raises(QuotaExceededError) as rpm_exc:
            await guard.check_and_reserve(USER_A, today)
        assert rpm_exc.value.code == "rate_limited"
        assert rpm_exc.value.retry_after_seconds == 60

        # 前進 61 秒後 RPM 視窗重置，第 3 次成功用完每日 RPD
        clock_value[0] += 61.0
        s3 = await guard.check_and_reserve(USER_A, today)
        assert s3.used == 3
        assert s3.remaining == 0

        # 第 4 次觸發每日 RPD 上限（距離台北隔日 00:00 為 3600 秒）
        with pytest.raises(QuotaExceededError) as rpd_exc:
            await guard.check_and_reserve(USER_A, today)
        assert rpd_exc.value.code == "quota_exceeded"
        assert rpd_exc.value.retry_after_seconds == 3600
        assert rpd_exc.value.quota is not None
        assert rpd_exc.value.quota.resets_at == datetime(2026, 12, 18, 0, 0, tzinfo=TAIPEI_OFFSET)

        # Token 累加不影響次數
        await guard.record_tokens(USER_A, today, input_tokens=150, output_tokens=80)
        usage = await repo.get_daily_usage(USER_A, today)
        assert (usage.input_tokens, usage.output_tokens) == (150, 80)

    asyncio.run(run())


def test_supabase_ai_repository_sends_owner_scoped_postgrest_and_rpc_requests() -> None:
    """確認 SupabaseAiRepository 所有查詢皆帶入 user_id 過濾並正確解析 PostgREST／RPC 回應。"""

    recorded_requests: list[tuple[str, str, dict[str, str]]] = []
    msg1_id = uuid4()
    msg2_id = uuid4()
    ts1 = "2026-12-17T07:00:00+00:00"
    ts2 = "2026-12-17T07:01:00+00:00"

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path.removeprefix("/rest/v1/")
        params = dict(request.url.params)
        recorded_requests.append((request.method, path, params))

        if request.method == "GET" and path == "ai_messages":
            return httpx.Response(
                200,
                json=[
                    {
                        "id": str(msg2_id),
                        "user_id": str(USER_A),
                        "role": "assistant",
                        "content": "回覆",
                        "trace_summary": [],
                        "created_at": ts2,
                    },
                    {
                        "id": str(msg1_id),
                        "user_id": str(USER_A),
                        "role": "user",
                        "content": "提問",
                        "trace_summary": [],
                        "created_at": ts1,
                    },
                ],
            )
        if request.method == "POST" and path == "rpc/get_catch_logs_fingerprint":
            return httpx.Response(200, json="5:2026-12-17T06:00:00.000000Z")
        if request.method == "POST" and path == "rpc/reserve_ai_daily_quota":
            body = json.loads(request.content)
            return httpx.Response(
                200,
                json={
                    "allowed": True,
                    "usage": {
                        "user_id": body["p_user_id"],
                        "usage_date": body["p_usage_date"],
                        "request_count": 1,
                        "input_tokens": 0,
                        "output_tokens": 0,
                        "updated_at": ts2,
                    },
                },
            )
        if request.method == "DELETE" and path == "ai_messages":
            return httpx.Response(204)
        raise AssertionError(f"Unexpected request: {request.method} {path}")

    client = SupabaseRestClient(
        supabase_url="https://example.supabase.co",
        secret_key="test-secret-key",
        transport=httpx.MockTransport(handler),
    )
    repo = SupabaseAiRepository(client)

    async def run() -> None:
        recent = await repo.list_recent_messages(USER_A, limit=10)
        assert [m.role for m in recent] == ["user", "assistant"]
        assert recorded_requests[0][2]["user_id"] == f"eq.{USER_A}"

        fp = await repo.get_catch_logs_fingerprint(USER_A)
        assert fp == "5:2026-12-17T06:00:00.000000Z"

        reserved = await repo.reserve_daily_quota(USER_A, date(2026, 12, 17), daily_limit=100)
        assert reserved is not None
        assert reserved.request_count == 1

        await repo.clear_messages(USER_A)
        assert recorded_requests[-1][0] == "DELETE"
        assert recorded_requests[-1][2]["user_id"] == f"eq.{USER_A}"

    asyncio.run(run())
