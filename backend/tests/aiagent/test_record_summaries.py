"""驗證 aiagent/lib/record_summaries.py 與工具層／記憶層共用裝備白名單摘要。"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from app.aiagent.lib.record_summaries import summarize_catch_log
from app.aiagent.llm.schemas import UserMessage
from app.aiagent.memory.memory import AiMemoryService
from app.aiagent.tools.catch_log_tools import (
    GetCatchLogDetailArgs,
    SearchMyCatchLogsArgs,
    make_catch_log_detail_tool,
    make_search_catch_logs_tool,
)
from app.aiagent.tools.context import ToolContext
from app.catch_logs.schemas import CatchLocation, CatchLogPage, CatchLogRecord, CatchMapPage
from app.fish_species.schemas import FishSpecies
from app.gear.schemas import GearSetupSummary
from tests.aiagent.test_memory_and_quota import FakeAttachmentReader, InMemoryAiRepository

TAIPEI_OFFSET = timezone(timedelta(hours=8))
USER_A = UUID("00000000-0000-4000-8000-0000000000a1")


def _make_record(*, with_gear: bool = True, lure_name: str | None = "VIB 46S") -> CatchLogRecord:
    """建立含魚種、座標與選配裝備套裝的測試魚獲紀錄。"""

    now = datetime(2026, 12, 22, 9, 30, tzinfo=TAIPEI_OFFSET)
    species_id = uuid4()
    setup_id = uuid4() if with_gear else None
    gear_setup = (
        GearSetupSummary(
            id=setup_id,
            name="溪流微物組",
            rod_name="EXPRIDE 265UL+",
            reel_name="VANFORD C2000S",
            lure_name=lure_name,
        )
        if setup_id is not None
        else None
    )
    return CatchLogRecord(
        id=uuid4(),
        user_id=USER_A,
        species_id=species_id,
        species=FishSpecies(
            id=species_id,
            name_zh_tw="線鱧",
            name_en="Striped Snakehead",
            is_active=True,
        ),
        gear_setup_id=setup_id,
        gear_setup=gear_setup,
        caught_at=now,
        created_at=now,
        updated_at=now,
        fishing_method="lure",
        length_cm=42.5,
        weight_g=820.0,
        location=CatchLocation(latitude=25.05634, longitude=121.60416),
        notes="草邊慢拖中魚" * 50,
    )


class _SingleRecordCatchService:
    """提供單筆魚獲的輕量唯讀測試服務。"""

    def __init__(self, record: CatchLogRecord) -> None:
        self._record = record

    async def list_for_user(self, user_id: UUID, **_: object) -> CatchLogPage:
        items = [self._record] if user_id == self._record.user_id else []
        return CatchLogPage(items=items, limit=10, offset=0, has_more=False)

    async def list_map_markers(self, user_id: UUID, query: object) -> CatchMapPage:
        return CatchMapPage(items=[], limit=10, offset=0, has_more=False)

    async def get_for_user(self, user_id: UUID, log_id: UUID) -> CatchLogRecord:
        return self._record


def _ctx(locale: str = "zh-TW") -> ToolContext:
    return ToolContext(
        user_id=USER_A,
        locale=locale,  # type: ignore[arg-type]
        now=datetime(2026, 12, 22, 12, 0, tzinfo=TAIPEI_OFFSET),
    )


def test_summarize_catch_log_includes_gear_setup_and_excludes_user_id() -> None:
    """確認共用白名單包含裝備套裝與路亞、截斷備註、四捨五入座標，且不含 user_id。"""

    record = _make_record(with_gear=True, lure_name="VIB 46S")
    zh_summary = summarize_catch_log(record, "zh-TW", max_notes_chars=20)
    en_summary = summarize_catch_log(record, "en", max_notes_chars=20)

    assert "user_id" not in zh_summary
    assert zh_summary["species_name"] == "線鱧"
    assert en_summary["species_name"] == "Striped Snakehead"
    assert zh_summary["location"] == {"latitude": 25.0563, "longitude": 121.6042}
    assert zh_summary["gear_setup"] == {
        "name": "溪流微物組",
        "rod_name": "EXPRIDE 265UL+",
        "reel_name": "VANFORD C2000S",
        "lure_name": "VIB 46S",
    }
    assert zh_summary["notes"].endswith("…")
    assert len(zh_summary["notes"]) <= 21


def test_catch_tools_and_attached_memory_both_expose_gear_setup() -> None:
    """確認魚獲查詢工具與聊天室魚獲附件皆透過共用 helper 帶出綁定的套裝與路亞名稱。"""

    record_with_lure = _make_record(with_gear=True, lure_name="VIB 46S")
    record_without_lure = _make_record(with_gear=True, lure_name=None)
    ctx = _ctx("zh-TW")

    async def run() -> None:
        service = _SingleRecordCatchService(record_with_lure)
        search_tool = make_search_catch_logs_tool(service)
        detail_tool = make_catch_log_detail_tool(service)

        search_out = await search_tool.handler(SearchMyCatchLogsArgs(), ctx)
        assert search_out.for_llm["items"][0]["gear_setup"]["lure_name"] == "VIB 46S"

        detail_out = await detail_tool.handler(
            GetCatchLogDetailArgs(log_id=record_with_lure.id), ctx
        )
        assert detail_out.for_llm["record"]["gear_setup"]["rod_name"] == "EXPRIDE 265UL+"

        memory = AiMemoryService(
            repository=InMemoryAiRepository(),
            catch_log_reader=FakeAttachmentReader([record_with_lure, record_without_lure]),
        )
        working = await memory.build_chat_memory(
            ctx,
            "我之前都用什麼餌釣的？",
            attached_catch_log_ids=[record_with_lure.id, record_without_lure.id],
        )
        latest = working.messages[-1]
        assert isinstance(latest, UserMessage)
        assert "gear=溪流微物組(EXPRIDE 265UL+ / VANFORD C2000S / VIB 46S)" in latest.content
        assert "gear=溪流微物組(EXPRIDE 265UL+ / VANFORD C2000S)" in latest.content
        assert str(USER_A) not in latest.content

    asyncio.run(run())
