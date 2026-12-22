"""AI 代理 ToolRegistry、ToolExecutor 與 6 個唯讀工具的離線單元測試。"""

from __future__ import annotations

import asyncio
import json
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import UUID, uuid4

import pytest
from pydantic import BaseModel, ConfigDict

from app.aiagent.tools import (
    SelectedLocation,
    ToolContext,
    ToolExecutor,
    ToolOutput,
    ToolRegistry,
    ToolSpec,
    ToolUiTrace,
    build_default_tool_registry,
)
from app.aiagent.tools.catch_log_tools import _bounding_box, _haversine_km
from app.catch_logs.schemas import (
    CatchLocation,
    CatchLogPage,
    CatchLogRecord,
    CatchMapMarker,
    CatchMapPage,
    CatchMapQuery,
)
from app.catch_logs.service import CatchLogNotFoundError
from app.db.errors import DatabaseUnavailableError
from app.fish_species.schemas import FishSpecies
from app.weather.cached_service import CachedForecastService
from app.weather.errors import ProviderError
from app.weather.memory_cache import MemoryForecastCache
from app.weather.schemas import DailyWeather, LocationSuggestion, WeatherHour, WeatherSummary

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
TILAPIA = FishSpecies(
    id=UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
    name_zh_tw="台灣鯛",
    name_en="Tilapia",
    alias_zh_tw="吳郭魚",
    is_active=True,
    is_unknown=False,
)
UNKNOWN_SPECIES = FishSpecies(
    id=UUID("cccccccc-cccc-cccc-cccc-cccccccccccc"),
    name_zh_tw="不確定",
    name_en="Not sure",
    alias_zh_tw=None,
    is_active=True,
    is_unknown=True,
)


def _make_context(
    *,
    user_id: UUID = USER_A,
    locale: str = "zh-TW",
    with_location: bool = True,
) -> ToolContext:
    """建立固定時間與選填地點的測試 ToolContext。"""

    location = (
        SelectedLocation(latitude=23.8612, longitude=120.9154, name="日月潭")
        if with_location
        else None
    )
    return ToolContext(
        user_id=user_id,
        locale=locale,  # type: ignore[arg-type]
        now=datetime(2026, 12, 16, 14, 30, tzinfo=TAIPEI_OFFSET),
        selected_location=location,
        selected_date=date(2026, 12, 16),
    )


def _make_daily_weather(day: date, *, pressure_delta: float = -4.0) -> DailyWeather:
    """建立 24 小時模擬預報，方便驗證抽樣與氣壓趨勢計算。"""

    hours = [
        WeatherHour(
            time=datetime(day.year, day.month, day.day, hour, 0, tzinfo=TAIPEI_OFFSET),
            temperature_c=18.0 + (hour % 12) * 0.5,
            pressure_hpa=1016.0 + (pressure_delta * hour / 23.0),
            weather_code=2,
            precipitation_probability_pct=20.0,
            wind_speed_mps=3.5,
            wind_direction_deg=45.0,
            wind_gusts_mps=6.0,
            is_day=6 <= hour <= 17,
        )
        for hour in range(24)
    ]
    return DailyWeather(
        date=day,
        timezone="Asia/Taipei",
        summary=WeatherSummary(
            weather_code=2,
            temperature_min_c=18.0,
            temperature_max_c=23.5,
            precipitation_probability_max_pct=20.0,
            wind_speed_max_mps=3.5,
            wind_gusts_max_mps=6.0,
        ),
        hours=hours,
    )


class FakeWeatherBackend:
    """模擬底層天氣與地名服務，記錄呼叫次數並可注入失敗。"""

    def __init__(
        self,
        *,
        fail_weather: Exception | None = None,
        locations: list[LocationSuggestion] | None = None,
    ) -> None:
        """設定模擬回應與例外。"""

        self.weather_calls = 0
        self.location_calls: list[tuple[str, str]] = []
        self.fail_weather = fail_weather
        self.locations = locations if locations is not None else [
            LocationSuggestion(
                name="日月潭",
                region="南投縣",
                country="台灣",
                latitude=23.8612,
                longitude=120.9154,
            )
        ]

    async def get_daily_weather(self, latitude: float, longitude: float, day: date) -> DailyWeather:
        """記錄呼叫次數並回傳模擬逐時預報。"""

        self.weather_calls += 1
        if self.fail_weather is not None:
            raise self.fail_weather
        return _make_daily_weather(day)

    async def search_locations(self, query: str, language: str) -> list[LocationSuggestion]:
        """記錄查詢詞與語系並回傳候選地點。"""

        self.location_calls.append((query, language))
        return list(self.locations)


class FakeCatchLogService:
    """模擬唯讀魚獲服務，支援依 user_id 隔離與記錄查詢參數。"""

    def __init__(
        self,
        records: list[CatchLogRecord] | None = None,
        markers: list[tuple[UUID, CatchMapMarker]] | None = None,
        fail_with: Exception | None = None,
    ) -> None:
        """建立測試用魚獲與標記集合。"""

        self.records = records or []
        self.markers = markers or []
        self.fail_with = fail_with
        self.list_calls: list[dict[str, Any]] = []
        self.map_queries: list[tuple[UUID, CatchMapQuery]] = []

    async def list_for_user(
        self,
        user_id: UUID,
        *,
        limit: int,
        offset: int,
        q: str = "",
        caught_from: datetime | None = None,
        caught_before: datetime | None = None,
    ) -> CatchLogPage:
        """只回傳屬於 user_id 的測試紀錄。"""

        if self.fail_with is not None:
            raise self.fail_with
        self.list_calls.append(
            {"user_id": user_id, "limit": limit, "q": q, "caught_from": caught_from}
        )
        owned = [r for r in self.records if r.user_id == user_id]
        if q:
            needle = q.casefold()
            owned = [
                r
                for r in owned
                if (r.species and needle in r.species.name_zh_tw.casefold())
                or (r.fishing_method and needle in r.fishing_method.casefold())
            ]
        return CatchLogPage(
            items=owned[offset : offset + limit],
            limit=limit,
            offset=offset,
            has_more=len(owned) > offset + limit,
        )

    async def list_map_markers(self, user_id: UUID, query: CatchMapQuery) -> CatchMapPage:
        """只回傳屬於 user_id 的標記供半徑篩選測試。"""

        if self.fail_with is not None:
            raise self.fail_with
        self.map_queries.append((user_id, query))
        owned = [marker for owner, marker in self.markers if owner == user_id]
        return CatchMapPage(
            items=owned[: query.limit],
            limit=query.limit,
            offset=query.offset,
            has_more=len(owned) > query.limit,
        )

    async def get_for_user(self, user_id: UUID, log_id: UUID) -> CatchLogRecord:
        """僅回傳屬於 user_id 的單筆紀錄，否則拋出 CatchLogNotFoundError。"""

        if self.fail_with is not None:
            raise self.fail_with
        for record in self.records:
            if record.user_id == user_id and record.id == log_id:
                return record
        raise CatchLogNotFoundError()


class FakeSpeciesRepo:
    """模擬官方魚種目錄。"""

    async def list_active(self) -> list[FishSpecies]:
        """回傳包含正式魚種與「不確定」選項的測試目錄。"""

        return [BASS, TILAPIA, UNKNOWN_SPECIES]


def _make_record(
    *,
    user_id: UUID = USER_A,
    species: FishSpecies = BASS,
    notes: str | None = "清晨水表米諾中魚",
    latitude: float = 23.8612,
    longitude: float = 120.9154,
) -> CatchLogRecord:
    """建立一筆合法的 CatchLogRecord 測試資料。"""

    now = datetime(2026, 12, 10, 6, 30, tzinfo=TAIPEI_OFFSET)
    return CatchLogRecord(
        id=uuid4(),
        user_id=user_id,
        created_at=now,
        updated_at=now,
        caught_at=now,
        species_id=species.id,
        species=species,
        fishing_method="lure",
        length_cm=38.5,
        weight_g=920.0,
        notes=notes,
        location=CatchLocation(latitude=latitude, longitude=longitude),
    )


def test_default_registry_declarations_have_six_tools_and_never_expose_user_id() -> None:
    """確認預設註冊表包含 6 個工具、禁止重複註冊，且所有 Schema 均無 user_id 與冗餘 title。"""

    weather_backend = FakeWeatherBackend()
    cached_forecast = CachedForecastService(
        weather_backend,  # type: ignore[arg-type]
        MemoryForecastCache(),
        weather_ttl_seconds=1800,
    )
    registry = build_default_tool_registry(
        forecast_service=cached_forecast,
        weather_service=weather_backend,
        catch_log_service=FakeCatchLogService(),
        species_repo=FakeSpeciesRepo(),
    )

    assert registry.names() == [
        "get_weather_forecast",
        "search_location",
        "search_my_catch_logs",
        "get_nearby_catch_logs",
        "get_catch_log_detail",
        "list_official_fish_species",
    ]

    declarations = registry.declarations()
    assert len(declarations) == 6
    for decl in declarations:
        dumped = json.dumps(decl.parameters_json_schema)
        assert "user_id" not in dumped
        assert "owner_id" not in dumped
        assert '"title"' not in dumped

    existing_spec = registry.get("get_weather_forecast")
    assert existing_spec is not None
    with pytest.raises(ValueError, match="Duplicate tool name"):
        registry.register(existing_spec)


def test_executor_blocks_injected_user_id_and_unknown_tools() -> None:
    """確認模型嘗試偷塞 user_id 或呼叫未知工具時被 Pydantic 攔截且不拋 500。"""

    weather_backend = FakeWeatherBackend()
    catch_service = FakeCatchLogService()
    registry = build_default_tool_registry(
        forecast_service=weather_backend,
        weather_service=weather_backend,
        catch_log_service=catch_service,
        species_repo=FakeSpeciesRepo(),
    )
    executor = ToolExecutor(registry)
    ctx = _make_context()

    async def run() -> None:
        injected = await executor.execute(
            "search_my_catch_logs",
            {"user_id": str(USER_B), "query": "黑鱸"},
            ctx,
        )
        assert injected.for_llm["status"] == "invalid_args"
        assert injected.for_ui.status == "invalid_args"
        assert catch_service.list_calls == []

        unknown = await executor.execute("delete_all_catch_logs", {}, ctx)
        assert unknown.for_llm["status"] == "invalid_args"
        assert unknown.for_llm["error_code"] == "unknown_tool"

    asyncio.run(run())


def test_weather_forecast_uses_cache_samples_hours_and_handles_boundaries() -> None:
    """確認天氣工具共享快取、計算氣壓趨勢，並正確處理超範圍日期、缺地點與供應商錯誤。"""

    weather_backend = FakeWeatherBackend()
    cached_forecast = CachedForecastService(
        weather_backend,  # type: ignore[arg-type]
        MemoryForecastCache(),
        weather_ttl_seconds=1800,
    )
    registry = build_default_tool_registry(
        forecast_service=cached_forecast,
        weather_service=weather_backend,
        catch_log_service=FakeCatchLogService(),
        species_repo=FakeSpeciesRepo(),
    )
    executor = ToolExecutor(registry)

    async def run() -> None:
        ctx = _make_context()
        first = await executor.execute("get_weather_forecast", {}, ctx)
        second = await executor.execute("get_weather_forecast", {}, ctx)

        assert first.for_llm["status"] == "ok"
        assert second.for_llm["status"] == "ok"
        assert weather_backend.weather_calls == 1
        assert len(first.for_llm["hours"]) == 8
        assert first.for_llm["pressure_trend"] == "falling"
        assert first.for_llm["current_time_taipei"] == "2026-12-16 14:30"
        assert first.for_ui.display_data["location_name"] == "日月潭"

        out_of_range = await executor.execute(
            "get_weather_forecast",
            {"day": "2026-12-30"},
            ctx,
        )
        assert out_of_range.for_llm["status"] == "invalid_args"
        assert out_of_range.for_llm["error_code"] == "date_out_of_range"

        missing_loc = await executor.execute(
            "get_weather_forecast",
            {},
            _make_context(with_location=False),
        )
        assert missing_loc.for_llm["status"] == "missing_location"
        assert missing_loc.for_ui.status == "missing_location"

        weather_backend.fail_weather = ProviderError("open_meteo", "timeout")
        failed = await executor.execute(
            "get_weather_forecast",
            {"day": "2026-12-17"},
            ctx,
        )
        assert failed.for_llm["status"] == "error"
        assert failed.for_llm["error_code"] == "provider_unavailable"
        assert failed.for_ui.status == "error"

    asyncio.run(run())


def test_location_search_uses_context_locale_and_handles_empty() -> None:
    """確認地名工具依 ToolContext 語系查詢並於無結果時回報 empty。"""

    weather_backend = FakeWeatherBackend()
    registry = build_default_tool_registry(
        forecast_service=weather_backend,
        weather_service=weather_backend,
        catch_log_service=FakeCatchLogService(),
        species_repo=FakeSpeciesRepo(),
    )
    executor = ToolExecutor(registry)

    async def run() -> None:
        found = await executor.execute("search_location", {"query": "日月潭"}, _make_context())
        assert found.for_llm["status"] == "ok"
        assert found.for_llm["locations"][0]["name"] == "日月潭"
        assert weather_backend.location_calls == [("日月潭", "zh")]

        weather_backend.locations = []
        empty = await executor.execute(
            "search_location",
            {"query": "NoSuchLake"},
            _make_context(locale="en"),
        )
        assert empty.for_llm["status"] == "empty"
        assert weather_backend.location_calls[-1] == ("NoSuchLake", "en")

    asyncio.run(run())


def test_search_catch_logs_enforces_owner_slims_output_and_truncates_notes() -> None:
    """確認個人魚獲查詢只讀本人紀錄、截斷過長備註、不含 user_id 與照片連結，0 筆標記 empty。"""

    long_notes = "甲" * 250
    mine = _make_record(user_id=USER_A, species=BASS, notes=long_notes)
    other = _make_record(user_id=USER_B, species=BASS, notes="別人的秘密釣點")
    catch_service = FakeCatchLogService(records=[mine, other])
    weather_backend = FakeWeatherBackend()
    registry = build_default_tool_registry(
        forecast_service=weather_backend,
        weather_service=weather_backend,
        catch_log_service=catch_service,
        species_repo=FakeSpeciesRepo(),
    )
    executor = ToolExecutor(registry)

    async def run() -> None:
        res = await executor.execute(
            "search_my_catch_logs",
            {"query": "黑鱸", "days_back": 30},
            _make_context(user_id=USER_A),
        )
        assert res.for_llm["status"] == "ok"
        assert res.for_llm["returned_count"] == 1
        item = res.for_llm["items"][0]
        assert item["id"] == str(mine.id)
        assert item["species_name"] == "黑鱸"
        assert "user_id" not in item
        assert "photos" not in item
        assert len(item["notes"]) == 201
        assert item["notes"].endswith("…")
        assert res.for_ui.referenced_catch_log_ids == [str(mine.id)]
        assert catch_service.list_calls[0]["user_id"] == USER_A

        empty = await executor.execute(
            "search_my_catch_logs",
            {"query": "鮭魚"},
            _make_context(user_id=USER_A),
        )
        assert empty.for_llm["status"] == "empty"
        assert empty.for_llm["items"] == []
        assert empty.for_ui.status == "empty"

    asyncio.run(run())


def test_nearby_catch_logs_filters_haversine_radius_and_aggregates_species() -> None:
    """確認附近魚獲以球面距離濾除包圍盒角落點、彙整魚種統計並支援跨 180° 經線。"""

    near_bass = CatchMapMarker(
        id=uuid4(),
        location=CatchLocation(latitude=23.8650, longitude=120.9160),
        caught_at=datetime(2026, 12, 12, 7, 0, tzinfo=TAIPEI_OFFSET),
        species=BASS,
    )
    near_tilapia = CatchMapMarker(
        id=uuid4(),
        location=CatchLocation(latitude=23.8700, longitude=120.9200),
        caught_at=datetime(2026, 12, 11, 8, 0, tzinfo=TAIPEI_OFFSET),
        species=TILAPIA,
    )
    far_corner = CatchMapMarker(
        id=uuid4(),
        location=CatchLocation(latitude=23.9500, longitude=121.0200),
        caught_at=datetime(2026, 12, 13, 9, 0, tzinfo=TAIPEI_OFFSET),
        species=BASS,
    )
    other_user_marker = CatchMapMarker(
        id=uuid4(),
        location=CatchLocation(latitude=23.8613, longitude=120.9155),
        caught_at=datetime(2026, 12, 14, 9, 0, tzinfo=TAIPEI_OFFSET),
        species=BASS,
    )
    catch_service = FakeCatchLogService(
        markers=[
            (USER_A, near_bass),
            (USER_A, near_tilapia),
            (USER_A, far_corner),
            (USER_B, other_user_marker),
        ]
    )
    weather_backend = FakeWeatherBackend()
    registry = build_default_tool_registry(
        forecast_service=weather_backend,
        weather_service=weather_backend,
        catch_log_service=catch_service,
        species_repo=FakeSpeciesRepo(),
    )
    executor = ToolExecutor(registry)

    async def run() -> None:
        res = await executor.execute(
            "get_nearby_catch_logs",
            {"radius_km": 5.0},
            _make_context(user_id=USER_A),
        )
        assert res.for_llm["status"] == "ok"
        assert res.for_llm["total_matched"] == 2
        returned_ids = {item["id"] for item in res.for_llm["items"]}
        assert returned_ids == {str(near_bass.id), str(near_tilapia.id)}
        assert str(far_corner.id) not in returned_ids
        assert str(other_user_marker.id) not in returned_ids
        assert len(res.for_llm["species_summary"]) == 2
        assert set(res.for_ui.referenced_catch_log_ids) == returned_ids

    asyncio.run(run())

    # 驗證跨 180° 經線包圍盒與球面距離純函式
    west, south, east, north = _bounding_box(0.0, 179.95, 20.0)
    assert west > east
    assert south < north
    assert _haversine_km(23.8612, 120.9154, 23.8612, 120.9154) == pytest.approx(0.0)


def test_catch_log_detail_and_official_species_tools() -> None:
    """確認單筆魚獲詳情隔離其他帳號，且魚種名錄能依俗稱對應並排除不確定項目。"""

    mine = _make_record(user_id=USER_A, species=BASS, notes="軟蟲貼底慢拖破龜")
    other = _make_record(user_id=USER_B, species=TILAPIA, notes="別人的備註")
    catch_service = FakeCatchLogService(records=[mine, other])
    weather_backend = FakeWeatherBackend()
    registry = build_default_tool_registry(
        forecast_service=weather_backend,
        weather_service=weather_backend,
        catch_log_service=catch_service,
        species_repo=FakeSpeciesRepo(),
    )
    executor = ToolExecutor(registry)

    async def run() -> None:
        ok_detail = await executor.execute(
            "get_catch_log_detail",
            {"log_id": str(mine.id)},
            _make_context(user_id=USER_A),
        )
        assert ok_detail.for_llm["status"] == "ok"
        assert ok_detail.for_llm["record"]["notes"] == "軟蟲貼底慢拖破龜"
        assert ok_detail.for_ui.referenced_catch_log_ids == [str(mine.id)]

        cross_account = await executor.execute(
            "get_catch_log_detail",
            {"log_id": str(other.id)},
            _make_context(user_id=USER_A),
        )
        assert cross_account.for_llm["status"] == "empty"
        assert cross_account.for_ui.status == "empty"

        alias_match = await executor.execute(
            "list_official_fish_species",
            {"keyword": "吳郭魚"},
            _make_context(),
        )
        assert alias_match.for_llm["status"] == "ok"
        assert alias_match.for_llm["species"] == [
            {"name_zh_tw": "台灣鯛", "name_en": "Tilapia", "alias_zh_tw": "吳郭魚"}
        ]

        all_species = await executor.execute("list_official_fish_species", {}, _make_context())
        names = [item["name_zh_tw"] for item in all_species.for_llm["species"]]
        assert "不確定" not in names
        assert names == ["黑鱸", "台灣鯛"]

    asyncio.run(run())


def test_executor_enforces_timeout_database_error_and_output_budget() -> None:
    """確認執行器攔截單工具逾時、資料庫異常與超長輸出預算裁切。"""

    class EmptyArgs(BaseModel):
        model_config = ConfigDict(extra="forbid")

    async def slow_handler(_args: EmptyArgs, _ctx: ToolContext) -> ToolOutput:
        await asyncio.sleep(0.2)
        return ToolOutput(
            for_llm={"status": "ok"},
            for_ui=ToolUiTrace(tool_name="slow_tool", status="ok", i18n_key="ai.trace.slow"),
        )

    async def huge_handler(_args: EmptyArgs, _ctx: ToolContext) -> ToolOutput:
        return ToolOutput(
            for_llm={"status": "ok", "items": [{"text": "X" * 150} for _ in range(20)]},
            for_ui=ToolUiTrace(tool_name="huge_tool", status="ok", i18n_key="ai.trace.huge"),
        )

    async def db_error_handler(_args: EmptyArgs, _ctx: ToolContext) -> ToolOutput:
        raise DatabaseUnavailableError("supabase down with secret detail")

    registry = ToolRegistry(
        [
            ToolSpec("slow_tool", "slow", EmptyArgs, slow_handler, "ai.trace.slow"),
            ToolSpec("huge_tool", "huge", EmptyArgs, huge_handler, "ai.trace.huge"),
            ToolSpec("db_tool", "db", EmptyArgs, db_error_handler, "ai.trace.db"),
        ]
    )
    executor = ToolExecutor(registry, timeout_seconds=0.03, max_output_chars=500)
    ctx = _make_context()

    async def run() -> None:
        timed_out = await executor.execute("slow_tool", {}, ctx)
        assert timed_out.for_llm["status"] == "timeout"
        assert timed_out.for_ui.status == "timeout"

        db_failed = await executor.execute("db_tool", {}, ctx)
        assert db_failed.for_llm["status"] == "error"
        assert db_failed.for_llm["error_code"] == "database_unavailable"
        assert "secret detail" not in db_failed.for_llm["message"]

        trimmed = await executor.execute("huge_tool", {}, ctx)
        assert trimmed.for_llm["truncated"] is True
        assert len(json.dumps(trimmed.for_llm, ensure_ascii=False)) <= 500
        assert len(trimmed.for_llm["items"]) < 20

    asyncio.run(run())
