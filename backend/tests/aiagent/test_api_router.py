"""08-e AI 代理對外 API 與 SSE 串流整合測試（驗證 JWT、契約、快取、限流與隔離）。"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator, Callable
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from fastapi.testclient import TestClient

from app.aiagent.llm.errors import LLMTimeoutError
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
from app.aiagent.orchestrator.dependencies import (
    get_agent_orchestrator,
    get_ai_memory_service,
    get_ai_quota_guard,
)
from app.aiagent.orchestrator.orchestrator import AgentOrchestrator
from app.aiagent.tools import ToolExecutor, build_default_tool_registry
from app.auth.jwt import create_access_token
from app.catch_logs.schemas import CatchLocation, CatchLogRecord, CatchMapMarker
from app.core.config import Settings, get_settings
from app.main import create_app
from app.users.dependencies import get_users_repository
from app.users.schemas import UserRecord
from tests.aiagent.test_memory_and_quota import FakeAttachmentReader, InMemoryAiRepository
from tests.aiagent.test_orchestrator import ScriptedLLMClient, _turn_error, _turn_events
from tests.aiagent.test_tools import BASS, FakeCatchLogService, FakeSpeciesRepo, FakeWeatherBackend
from tests.fakes import InMemoryUsersRepository

TAIPEI_OFFSET = timezone(timedelta(hours=8))

USER_A = UserRecord(
    id=UUID("11111111-1111-1111-1111-111111111111"),
    google_sub="google-sub-angler-a",
    email="angler-a@example.com",
)
USER_B = UserRecord(
    id=UUID("22222222-2222-2222-2222-222222222222"),
    google_sub="google-sub-angler-b",
    email="angler-b@example.com",
)


def _auth_headers(settings: Settings, user: UserRecord = USER_A) -> dict[str, str]:
    """為指定測試使用者建立 Bearer JWT 標頭。"""

    token = create_access_token(settings, user_id=user.id, email=user.email)
    return {"Authorization": f"Bearer {token}"}


def _parse_sse(raw_body: str) -> list[tuple[str, dict[str, Any]]]:
    """將原始 SSE 文字串流解析為 (event_name, payload_dict) 清單。"""

    parsed: list[tuple[str, dict[str, Any]]] = []
    blocks = [block.strip() for block in raw_body.strip().split("\n\n") if block.strip()]
    for block in blocks:
        event_name = ""
        data_lines: list[str] = []
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line.split(":", 1)[1].strip()
            elif line.startswith("data:"):
                data_lines.append(line.split(":", 1)[1].strip())
        assert event_name, f"Missing event name in SSE block: {block!r}"
        assert len(data_lines) == 1, f"Expected single-line JSON data in SSE block: {block!r}"
        parsed.append((event_name, json.loads(data_lines[0])))
    return parsed


def _make_catch_record(log_id: UUID, user_id: UUID, notes: str) -> CatchLogRecord:
    """建立含私密備註與座標的測試魚獲紀錄。"""

    now = datetime(2026, 12, 16, 6, 30, tzinfo=TAIPEI_OFFSET)
    return CatchLogRecord(
        id=log_id,
        user_id=user_id,
        caught_at=now,
        fishing_method="lure",
        species_id=BASS.id,
        species=BASS,
        length_cm=38.5,
        weight_g=920,
        location=CatchLocation(latitude=23.8612, longitude=120.9154),
        notes=notes,
        photo_count=1,
        created_at=now,
        updated_at=now,
    )


def _build_api_harness(
    turns: list[Callable[[LLMRequest], AsyncIterator[LLMStreamEvent]]] | None = None,
    *,
    gemini_api_key: str = "test-gemini-key",
    ai_rpm_limit: int = 60,
    ai_rpd_limit: int = 100,
    attachments: list[CatchLogRecord] | None = None,
) -> tuple[TestClient, Settings, InMemoryAiRepository, ScriptedLLMClient]:
    """組裝完整 FastAPI app 與可離線控制之 AI 依賴鏈。"""

    settings = Settings(
        _env_file=None,
        jwt_secret_key="ai-router-test-secret-at-least-32-bytes",
        gemini_api_key=gemini_api_key,
        ai_rpm_limit=ai_rpm_limit,
        ai_rpd_limit=ai_rpd_limit,
    )
    repo = InMemoryAiRepository()
    llm_client = ScriptedLLMClient(turns or [])
    weather_backend = FakeWeatherBackend()
    catch_service = FakeCatchLogService(
        markers=[
            CatchMapMarker(
                id=UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
                caught_at=datetime(2026, 12, 16, 6, 30, tzinfo=TAIPEI_OFFSET),
                species=BASS,
                location=CatchLocation(latitude=23.8615, longitude=120.9158),
            )
        ]
    )
    species_repo = FakeSpeciesRepo()
    registry = build_default_tool_registry(
        forecast_service=weather_backend,
        weather_service=weather_backend,
        catch_log_service=catch_service,
        species_repo=species_repo,
    )
    executor = ToolExecutor(registry)
    attachment_reader = FakeAttachmentReader(attachments)
    memory = AiMemoryService(repository=repo, catch_log_reader=attachment_reader)
    quota_guard = AiQuotaGuard(
        rpm_limiter=InMemoryRpmLimiter(max_requests=ai_rpm_limit),
        usage_repository=repo,
        daily_limit=ai_rpd_limit,
    )
    orchestrator = AgentOrchestrator(
        llm_client=llm_client,
        tool_registry=registry,
        tool_executor=executor,
        memory=memory,
        quota_guard=quota_guard,
    )

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_users_repository] = lambda: InMemoryUsersRepository(
        [USER_A, USER_B]
    )
    app.dependency_overrides[get_ai_memory_service] = lambda: memory
    app.dependency_overrides[get_ai_quota_guard] = lambda: quota_guard
    app.dependency_overrides[get_agent_orchestrator] = lambda: orchestrator
    return TestClient(app), settings, repo, llm_client


def test_all_ai_routes_require_bearer_jwt() -> None:
    """所有五個 /api/v1/ai 端點未帶 Bearer JWT 時一律回傳 401。"""

    client, _settings, _repo, _llm = _build_api_harness()
    today = date.today().isoformat()

    assert client.get(
        f"/api/v1/ai/daily-brief?latitude=23.86&longitude=120.91&forecast_date={today}"
    ).status_code == 401
    assert client.post(
        "/api/v1/ai/daily-brief/stream",
        json={
            "location": {"latitude": 23.86, "longitude": 120.91},
            "forecast_date": today,
            "locale": "zh-TW",
        },
    ).status_code == 401
    assert client.get("/api/v1/ai/messages").status_code == 401
    assert (
        client.post("/api/v1/ai/chat/stream", json={"message": "今天適合釣魚嗎？"}).status_code
        == 401
    )
    assert client.delete("/api/v1/ai/messages").status_code == 401


def test_request_validation_rejects_extra_fields_bounds_and_whitespace() -> None:
    """入口驗證須拒絕額外欄位、純空白／超長訊息、超過 3 筆附件、非法座標與無效分頁上限。"""

    client, settings, _repo, _llm = _build_api_harness()
    headers = _auth_headers(settings)
    today = date.today().isoformat()

    # 額外未宣告欄位（extra="forbid"）
    assert client.post(
        "/api/v1/ai/chat/stream",
        headers=headers,
        json={"message": "你好", "user_id": str(USER_B.id)},
    ).status_code == 422

    # 純空白與超長 1001 字元訊息
    assert client.post(
        "/api/v1/ai/chat/stream",
        headers=headers,
        json={"message": "   \n\t  "},
    ).status_code == 422
    assert client.post(
        "/api/v1/ai/chat/stream",
        headers=headers,
        json={"message": "釣" * 1001},
    ).status_code == 422

    # 附件超過 3 筆 UUID
    assert client.post(
        "/api/v1/ai/chat/stream",
        headers=headers,
        json={
            "message": "分析這幾筆",
            "attached_catch_log_ids": [
                "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1",
                "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2",
                "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3",
                "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4",
            ],
        },
    ).status_code == 422

    # 座標超出範圍與 NaN
    assert client.get(
        f"/api/v1/ai/daily-brief?latitude=95&longitude=120.91&forecast_date={today}",
        headers=headers,
    ).status_code == 422
    assert client.get(
        f"/api/v1/ai/daily-brief?latitude=NaN&longitude=120.91&forecast_date={today}",
        headers=headers,
    ).status_code == 422

    # 分頁 limit 邊界
    assert client.get("/api/v1/ai/messages?limit=0", headers=headers).status_code == 422
    assert client.get("/api/v1/ai/messages?limit=51", headers=headers).status_code == 422


def test_unconfigured_gemini_key_returns_503_without_blocking_other_routes() -> None:
    """缺少 GEMINI_API_KEY 時串流端點回傳 503 service_unconfigured，唯讀與健康檢查不受影響。"""

    client, settings, _repo, _llm = _build_api_harness(gemini_api_key="")
    headers = _auth_headers(settings)
    today = date.today().isoformat()

    assert client.get("/health").status_code == 200
    assert client.get("/api/v1/ai/messages", headers=headers).status_code == 200

    chat_res = client.post(
        "/api/v1/ai/chat/stream",
        headers=headers,
        json={"message": "今天適合釣魚嗎？"},
    )
    assert chat_res.status_code == 503
    assert chat_res.json() == {
        "code": "service_unconfigured",
        "message_key": "ai.error.service_unconfigured",
    }

    brief_res = client.post(
        "/api/v1/ai/daily-brief/stream",
        headers=headers,
        json={
            "location": {"latitude": 23.8612, "longitude": 120.9154, "name": "日月潭"},
            "forecast_date": today,
            "locale": "zh-TW",
        },
    )
    assert brief_res.status_code == 503
    assert brief_res.json()["code"] == "service_unconfigured"

    # 確認沒有扣到每日額度
    msg_res = client.get("/api/v1/ai/messages", headers=headers)
    assert msg_res.json()["quota"]["used"] == 0


def test_daily_brief_cache_miss_stream_hit_invalidation_and_force_refresh() -> None:
    """驗證首頁當日建議完整生命週期：快取未命中→串流寫入→快取命中不扣額度→魚獲變動失效→強制重算。"""

    today = datetime.now(TAIPEI_OFFSET).date()
    turns = [
        # 第一次生成：呼叫天氣工具
        _turn_events(
            ToolCallEvent(
                call_id="c1",
                name="get_weather_forecast",
                arguments={"day": today.isoformat()},
            ),
            TurnCompletedEvent(
                finish_reason="tool_calls",
                usage=LLMUsage(input_tokens=100, output_tokens=20),
            ),
        ),
        _turn_events(
            TextDeltaEvent(text="今日日月潭微風，"),
            TextDeltaEvent(text="建議清晨 06:00–08:30 作釣。"),
            TurnCompletedEvent(
                finish_reason="stop",
                usage=LLMUsage(input_tokens=160, output_tokens=30),
            ),
        ),
        # 第三次（force_refresh=True）再次生成
        _turn_events(
            TextDeltaEvent(text="已重新整理最新午後策略。"),
            TurnCompletedEvent(
                finish_reason="stop",
                usage=LLMUsage(input_tokens=90, output_tokens=18),
            ),
        ),
    ]
    client, settings, repo, llm_client = _build_api_harness(turns=turns)
    headers = _auth_headers(settings)
    today_iso = today.isoformat()

    # 1. GET 未命中快取，不呼叫 LLM、不扣額度
    miss_res = client.get(
        f"/api/v1/ai/daily-brief?latitude=23.8612&longitude=120.9154&forecast_date={today_iso}",
        headers=headers,
    )
    assert miss_res.status_code == 200
    assert miss_res.json()["brief"] is None
    assert miss_res.json()["quota"]["used"] == 0
    assert len(llm_client.requests) == 0

    # 2. POST 串流生成：檢查 SSE 標頭與標準事件格式
    stream_res = client.post(
        "/api/v1/ai/daily-brief/stream",
        headers=headers,
        json={
            "location": {"latitude": 23.8612, "longitude": 120.9154, "name": "日月潭"},
            "forecast_date": today_iso,
            "locale": "zh-TW",
        },
    )
    assert stream_res.status_code == 200
    assert stream_res.headers["content-type"].startswith("text/event-stream")
    assert stream_res.headers["cache-control"] == "no-cache"
    assert stream_res.headers["x-accel-buffering"] == "no"

    events = _parse_sse(stream_res.text)
    names = [name for name, _ in events]
    assert names == ["tool_started", "tool_finished", "text_delta", "text_delta", "done"]

    # 驗證 tool_finished 已攤平為 08-e 規格欄位
    finished_payload = events[1][1]
    assert finished_payload["step"] == 1
    assert finished_payload["tool_name"] == "get_weather_forecast"
    assert finished_payload["status"] == "ok"
    assert finished_payload["i18n_key"] == "ai.trace.weather"
    assert isinstance(finished_payload["display_data"], dict)
    assert isinstance(finished_payload["referenced_catch_log_ids"], list)

    done_payload = events[-1][1]
    assert done_payload["cached"] is False
    assert done_payload["quota"]["used"] == 1
    assert len(done_payload["trace"]) == 1
    assert len(llm_client.requests) == 2

    # 3. GET 命中快取，不扣額度
    hit_res = client.get(
        f"/api/v1/ai/daily-brief?latitude=23.8612&longitude=120.9154&forecast_date={today_iso}",
        headers=headers,
    )
    assert hit_res.status_code == 200
    hit_body = hit_res.json()
    assert hit_body["brief"]["cached"] is True
    assert hit_body["brief"]["content"] == "今日日月潭微風，建議清晨 06:00–08:30 作釣。"
    assert hit_body["quota"]["used"] == 1

    # 4. POST 串流命中快取：不重打 LLM、不重複扣額度
    cached_stream_res = client.post(
        "/api/v1/ai/daily-brief/stream",
        headers=headers,
        json={
            "location": {"latitude": 23.8612, "longitude": 120.9154, "name": "日月潭"},
            "forecast_date": today_iso,
            "locale": "zh-TW",
        },
    )
    assert cached_stream_res.status_code == 200
    cached_events = _parse_sse(cached_stream_res.text)
    assert [name for name, _ in cached_events] == ["text_delta", "done"]
    assert cached_events[-1][1]["cached"] is True
    assert cached_events[-1][1]["quota"]["used"] == 1
    assert len(llm_client.requests) == 2

    # 5. force_refresh=True 強制重算，消耗第 2 次額度
    refresh_res = client.post(
        "/api/v1/ai/daily-brief/stream",
        headers=headers,
        json={
            "location": {"latitude": 23.8612, "longitude": 120.9154, "name": "日月潭"},
            "forecast_date": today_iso,
            "locale": "zh-TW",
            "force_refresh": True,
        },
    )
    assert refresh_res.status_code == 200
    refresh_events = _parse_sse(refresh_res.text)
    assert refresh_events[-1][1]["cached"] is False
    assert refresh_events[-1][1]["quota"]["used"] == 2
    assert len(llm_client.requests) == 3

    # 6. 魚獲指紋變更後（例如新增魚獲），GET 自動失效回傳 brief: null
    repo.fingerprints[USER_A.id] = "count=1:latest=2026-12-18T08:00:00Z"
    invalidated_res = client.get(
        f"/api/v1/ai/daily-brief?latitude=23.8612&longitude=120.9154&forecast_date={today_iso}",
        headers=headers,
    )
    assert invalidated_res.status_code == 200
    assert invalidated_res.json()["brief"] is None


def test_chat_stream_attachments_history_pagination_clear_and_user_isolation() -> None:
    """驗證聊天室 SSE 串流、附件擁有權過濾、歷史向上分頁、清空不重置額度與跨帳號隔離。"""

    own_log_id = UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1")
    other_log_id = UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2")
    attachments = [
        _make_catch_record(own_log_id, USER_A.id, "木棧橋墩慢拖中魚"),
        _make_catch_record(other_log_id, USER_B.id, "他人私密標點"),
    ]
    turns = [
        # 第一輪提問：先查日月潭座標，再回答
        _turn_events(
            ToolCallEvent(call_id="loc-1", name="search_location", arguments={"query": "日月潭"}),
            TurnCompletedEvent(
                finish_reason="tool_calls",
                usage=LLMUsage(input_tokens=120, output_tokens=15),
            ),
        ),
        _turn_events(
            TextDeltaEvent(text="已參考你的木棧橋墩紀錄，"),
            TextDeltaEvent(text="日月潭今天適合出釣！"),
            TurnCompletedEvent(
                finish_reason="stop",
                usage=LLMUsage(input_tokens=180, output_tokens=25),
            ),
        ),
        # 第二輪追問：直接回覆（用於測分頁）
        _turn_events(
            TextDeltaEvent(text="建議帶 3.5 吋軟蟲與米諾。"),
            TurnCompletedEvent(
                finish_reason="stop",
                usage=LLMUsage(input_tokens=140, output_tokens=20),
            ),
        ),
    ]
    client, settings, _repo, llm_client = _build_api_harness(turns=turns, attachments=attachments)
    headers_a = _auth_headers(settings, USER_A)
    headers_b = _auth_headers(settings, USER_B)

    # 1. 送出含自己＋他人附件 ID 的聊天請求
    chat_res = client.post(
        "/api/v1/ai/chat/stream",
        headers=headers_a,
        json={
            "message": "  今天適合去日月潭釣魚嗎？  ",
            "locale": "zh-TW",
            "attached_catch_log_ids": [str(own_log_id), str(other_log_id)],
        },
    )
    assert chat_res.status_code == 200
    assert chat_res.headers["content-type"].startswith("text/event-stream")
    events = _parse_sse(chat_res.text)
    assert [name for name, _ in events] == [
        "tool_started",
        "tool_finished",
        "text_delta",
        "text_delta",
        "done",
    ]
    assert events[-1][1]["message_id"] is not None
    assert events[-1][1]["quota"]["used"] == 1

    # 確認模型收到的 user prompt 只有本人魚獲純文字，不含他人私密備註
    first_user_msg = llm_client.requests[0].messages[-1]
    assert "木棧橋墩慢拖中魚" in first_user_msg.content
    assert "他人私密標點" not in first_user_msg.content

    # 2. 送出第二輪提問，累積 4 則訊息（2 問 2 答）
    chat_res_2 = client.post(
        "/api/v1/ai/chat/stream",
        headers=headers_a,
        json={"message": "那要帶什麼餌？", "locale": "zh-TW"},
    )
    assert chat_res_2.status_code == 200
    assert _parse_sse(chat_res_2.text)[-1][1]["quota"]["used"] == 2

    # 3. 驗證 GET /messages 分頁（limit=2）且不洩漏 user_id
    page1 = client.get("/api/v1/ai/messages?limit=2", headers=headers_a)
    assert page1.status_code == 200
    p1_data = page1.json()
    assert len(p1_data["items"]) == 2
    assert p1_data["has_more"] is True
    assert p1_data["quota"]["used"] == 2
    assert "user_id" not in p1_data["items"][0]
    assert p1_data["items"][0]["content"] == "那要帶什麼餌？"
    assert p1_data["items"][1]["content"] == "建議帶 3.5 吋軟蟲與米諾。"

    before_id = p1_data["items"][0]["id"]
    page2 = client.get(f"/api/v1/ai/messages?limit=2&before_id={before_id}", headers=headers_a)
    assert page2.status_code == 200
    p2_data = page2.json()
    assert len(p2_data["items"]) == 2
    assert p2_data["has_more"] is False
    assert p2_data["items"][0]["content"] == "今天適合去日月潭釣魚嗎？"
    assert len(p2_data["items"][1]["trace"]) == 1

    # 4. 跨帳號隔離：USER_B 看不到 USER_A 的任何對話或額度
    user_b_msgs = client.get("/api/v1/ai/messages", headers=headers_b)
    assert user_b_msgs.status_code == 200
    assert user_b_msgs.json()["items"] == []
    assert user_b_msgs.json()["quota"]["used"] == 0

    # 5. DELETE /messages 清空歷史，但當日額度維持 used=2 不重置
    del_res = client.delete("/api/v1/ai/messages", headers=headers_a)
    assert del_res.status_code == 204
    assert del_res.content == b""

    after_clear = client.get("/api/v1/ai/messages", headers=headers_a)
    assert after_clear.status_code == 200
    assert after_clear.json()["items"] == []
    assert after_clear.json()["quota"]["used"] == 2


def test_prestream_rate_limit_and_daily_quota_return_429_json() -> None:
    """觸發每分鐘限流或每日額度上限時，應在建立 SSE 前直接回傳 HTTP 429 JSON。"""

    # 測試每日上限（ai_rpd_limit=1）
    rpd_turns = [
        _turn_events(
            TextDeltaEvent(text="第一筆回覆"),
            TurnCompletedEvent(
                finish_reason="stop",
                usage=LLMUsage(input_tokens=10, output_tokens=5),
            ),
        )
    ]
    client_rpd, settings_rpd, _repo_rpd, llm_rpd = _build_api_harness(
        turns=rpd_turns,
        ai_rpd_limit=1,
    )
    headers_rpd = _auth_headers(settings_rpd)

    ok_res = client_rpd.post(
        "/api/v1/ai/chat/stream",
        headers=headers_rpd,
        json={"message": "第一次詢問"},
    )
    assert ok_res.status_code == 200

    blocked_rpd = client_rpd.post(
        "/api/v1/ai/chat/stream",
        headers=headers_rpd,
        json={"message": "第二次詢問"},
    )
    assert blocked_rpd.status_code == 429
    assert blocked_rpd.headers["content-type"].startswith("application/json")
    assert int(blocked_rpd.headers["retry-after"]) >= 1
    body_rpd = blocked_rpd.json()
    assert body_rpd["code"] == "quota_exceeded"
    assert body_rpd["message_key"] == "ai.error.quota_exceeded"
    assert body_rpd["quota"]["remaining"] == 0
    assert len(llm_rpd.requests) == 1

    # 測試每分鐘限流（ai_rpm_limit=1）
    rpm_turns = [
        _turn_events(
            TextDeltaEvent(text="第一筆回覆"),
            TurnCompletedEvent(
                finish_reason="stop",
                usage=LLMUsage(input_tokens=10, output_tokens=5),
            ),
        )
    ]
    client_rpm, settings_rpm, _repo_rpm, llm_rpm = _build_api_harness(
        turns=rpm_turns,
        ai_rpm_limit=1,
        ai_rpd_limit=100,
    )
    headers_rpm = _auth_headers(settings_rpm)

    assert client_rpm.post(
        "/api/v1/ai/chat/stream",
        headers=headers_rpm,
        json={"message": "第一次詢問"},
    ).status_code == 200

    blocked_rpm = client_rpm.post(
        "/api/v1/ai/chat/stream",
        headers=headers_rpm,
        json={"message": "連點第二次"},
    )
    assert blocked_rpm.status_code == 429
    assert blocked_rpm.headers["content-type"].startswith("application/json")
    assert int(blocked_rpm.headers["retry-after"]) >= 1
    body_rpm = blocked_rpm.json()
    assert body_rpm["code"] == "rate_limited"
    assert body_rpm["message_key"] == "ai.error.rate_limited"
    assert len(llm_rpm.requests) == 1


def test_midstream_llm_timeout_emits_safe_sse_error_without_saving_partial_chat() -> None:
    """串流中途若上游逾時，SSE 須推送安全 error 事件且不將半截訊息寫入 ai_messages。"""

    turns = [
        _turn_error(LLMTimeoutError("gemini")),
    ]
    client, settings, _repo, _llm = _build_api_harness(turns=turns)
    headers = _auth_headers(settings)

    res = client.post(
        "/api/v1/ai/chat/stream",
        headers=headers,
        json={"message": "今天會咬嗎？"},
    )
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")
    events = _parse_sse(res.text)
    assert events == [
        ("error", {"code": "timeout", "message_key": "ai.error.timeout"}),
    ]

    # 失敗的對話不寫入 ai_messages 污染歷史視窗
    history = client.get("/api/v1/ai/messages", headers=headers)
    assert history.status_code == 200
    assert history.json()["items"] == []

