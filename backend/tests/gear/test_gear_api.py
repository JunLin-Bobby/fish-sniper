"""驗證三張獨立裝備表（釣竿／捲線器／路亞）、強型別規格、409 保護與魚獲綁定契約。"""

import json
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient

from app.auth.jwt import create_access_token
from app.catch_logs.dependencies import get_catch_logs_repository, get_catch_photo_service
from app.catch_logs.photo_service import CatchPhotoService
from app.catch_logs.supabase_photo_repository import SupabaseCatchPhotoRepository
from app.catch_logs.supabase_repository import SupabaseCatchLogsRepository
from app.core.config import Settings, get_settings
from app.db.client import SupabaseRestClient
from app.fish_species.dependencies import get_fish_species_repository
from app.fish_species.supabase_repository import SupabaseFishSpeciesRepository
from app.gear.dependencies import get_gear_repository
from app.gear.schemas import compute_rod_length_cm
from app.gear.supabase_repository import SupabaseGearRepository
from app.main import create_app
from app.storage.client import SupabaseStorageClient
from app.users.dependencies import get_users_repository
from app.users.schemas import UserRecord
from tests.fakes import InMemoryUsersRepository

USER_A = UserRecord(id=uuid4(), google_sub="gear-test-a", email="gear-a@example.com")
USER_B = UserRecord(id=uuid4(), google_sub="gear-test-b", email="gear-b@example.com")
SPECIES_BASS = "f1000000-0000-4000-8000-000000000001"
SPECIES_TILAPIA = "f1000000-0000-4000-8000-000000000002"
SPECIES_UNKNOWN = "f1000000-0000-4000-8000-000000000027"


class PostgrestSplitGearStore:
    """模擬 PostgREST 處理 gear_rods、gear_reels、gear_lures、gear_setups 與 catch_logs。"""

    def __init__(self) -> None:
        """初始化測試用獨立資料表與時間遞增計數器。"""

        self.rods: dict[str, dict[str, Any]] = {}
        self.reels: dict[str, dict[str, Any]] = {}
        self.lures: dict[str, dict[str, Any]] = {}
        self.setups: dict[str, dict[str, Any]] = {}
        self.catches: dict[str, dict[str, Any]] = {}
        self.tick = 0
        self.species = {
            SPECIES_BASS: {
                "id": SPECIES_BASS,
                "name_zh_tw": "大嘴黑鱸",
                "name_en": "Largemouth Bass",
                "alias_zh_tw": None,
                "is_active": True,
                "is_unknown": False,
            },
            SPECIES_TILAPIA: {
                "id": SPECIES_TILAPIA,
                "name_zh_tw": "吉利非鯽",
                "name_en": "Redbelly Tilapia",
                "alias_zh_tw": None,
                "is_active": True,
                "is_unknown": False,
            },
            SPECIES_UNKNOWN: {
                "id": SPECIES_UNKNOWN,
                "name_zh_tw": "不確定",
                "name_en": "Not sure",
                "alias_zh_tw": None,
                "is_active": True,
                "is_unknown": True,
            },
        }

    def _now(self) -> str:
        """產生嚴格遞增的 ISO 時間戳，確保排序結果穩定。"""

        self.tick += 1
        return (datetime(2026, 12, 22, 8, 0, tzinfo=UTC) + timedelta(seconds=self.tick)).isoformat()

    def _rod_with_cm(self, row: dict[str, Any]) -> dict[str, Any]:
        """模擬 PostgreSQL generated column 自動計算整數 length_cm。"""

        return {
            **row,
            "length_cm": compute_rod_length_cm(row.get("length_feet"), row.get("length_inches")),
        }

    def _embed_setup(self, row: dict[str, Any]) -> dict[str, Any]:
        """模擬 PostgREST 在 gear_setups 內嵌三張獨立裝備表的參考。"""

        rod = self.rods.get(row["rod_id"])
        reel = self.reels.get(row["reel_id"])
        lure = self.lures.get(row["lure_id"]) if row.get("lure_id") else None
        return {
            **row,
            "rod": self._rod_with_cm(rod) if rod else None,
            "reel": reel,
            "lure": lure,
        }

    def _embed_catch(self, row: dict[str, Any]) -> dict[str, Any]:
        """模擬 PostgREST 在 catch_logs 內嵌 species 與 gear_setup 摘要。"""

        setup_embed = None
        setup_id = row.get("gear_setup_id")
        if setup_id and setup_id in self.setups:
            setup = self.setups[setup_id]
            rod = self.rods.get(setup["rod_id"])
            reel = self.reels.get(setup["reel_id"])
            lure = self.lures.get(setup["lure_id"]) if setup.get("lure_id") else None
            setup_embed = {
                "id": setup["id"],
                "name": setup["name"],
                "rod": {"name": rod["name"]} if rod else None,
                "reel": {"name": reel["name"]} if reel else None,
                "lure": {"name": lure["name"]} if lure else None,
            }
        return {
            **row,
            "species": self.species.get(row.get("species_id")),
            "gear_setup": setup_embed,
        }

    def handle(self, request: httpx.Request) -> httpx.Response:
        """依 REST 路徑分派至對應裝備表或魚獲表模擬器。"""

        path = request.url.path
        params = request.url.params

        if path == "/rest/v1/fish_species":
            rows = list(self.species.values())
            if "id" in params:
                rows = [r for r in rows if r["id"] == params["id"][3:]]
            return httpx.Response(200, json=rows)

        if path == "/rest/v1/gear_rods":
            return self._handle_rods(request)
        if path == "/rest/v1/gear_reels":
            return self._handle_reels(request)
        if path == "/rest/v1/gear_lures":
            return self._handle_lures(request)
        if path == "/rest/v1/gear_setups":
            return self._handle_setups(request)
        if path == "/rest/v1/catch_logs":
            return self._handle_catch_logs(request)

        return httpx.Response(404, json={"message": f"Unhandled path {path}"})

    def _filter_rows(
        self, table: dict[str, dict[str, Any]], params: httpx.QueryParams
    ) -> list[dict[str, Any]]:
        rows = list(table.values())
        if "user_id" in params:
            rows = [r for r in rows if r["user_id"] == params["user_id"][3:]]
        if "id" in params:
            raw_id = params["id"]
            if raw_id.startswith("eq."):
                rows = [r for r in rows if r["id"] == raw_id[3:]]
            elif raw_id.startswith("neq."):
                rows = [r for r in rows if r["id"] != raw_id[4:]]
        rows.sort(key=lambda r: (r["updated_at"], r["id"]), reverse=True)
        return rows

    def _handle_rods(self, request: httpx.Request) -> httpx.Response:
        if request.method == "POST":
            body = json.loads(request.content)
            now = self._now()
            row = {
                "id": str(uuid4()),
                "user_id": body["user_id"],
                "name": body["name"],
                "brand": body.get("brand"),
                "rod_type": body["rod_type"],
                "lure_weight_min_g": body.get("lure_weight_min_g"),
                "lure_weight_max_g": body.get("lure_weight_max_g"),
                "length_feet": body.get("length_feet"),
                "length_inches": body.get("length_inches"),
                "power": body.get("power"),
                "created_at": now,
                "updated_at": now,
            }
            self.rods[row["id"]] = row
            return httpx.Response(201, json=[self._rod_with_cm(row)])

        rows = self._filter_rows(self.rods, request.url.params)
        if request.method == "GET":
            return httpx.Response(200, json=[self._rod_with_cm(r) for r in rows])
        if request.method == "PATCH":
            body = json.loads(request.content)
            updated = []
            for row in rows:
                row.update(body)
                row["updated_at"] = self._now()
                updated.append(self._rod_with_cm(row))
            return httpx.Response(200, json=updated)
        if request.method == "DELETE":
            deleted = []
            for row in rows:
                rod_id = row["id"]
                if any(s["rod_id"] == rod_id for s in self.setups.values()):
                    return httpx.Response(
                        409,
                        json={
                            "code": "23503",
                            "message": 'violates foreign key constraint "gear_setups_rod_id_fkey"',
                        },
                    )
                self.rods.pop(rod_id)
                deleted.append({"id": rod_id})
            return httpx.Response(200, json=deleted)
        return httpx.Response(405)

    def _handle_reels(self, request: httpx.Request) -> httpx.Response:
        if request.method == "POST":
            body = json.loads(request.content)
            now = self._now()
            row = {
                "id": str(uuid4()),
                "user_id": body["user_id"],
                "name": body["name"],
                "brand": body.get("brand"),
                "spec": body.get("spec"),
                "created_at": now,
                "updated_at": now,
            }
            self.reels[row["id"]] = row
            return httpx.Response(201, json=[row])

        rows = self._filter_rows(self.reels, request.url.params)
        if request.method == "GET":
            return httpx.Response(200, json=rows)
        if request.method == "PATCH":
            body = json.loads(request.content)
            updated = []
            for row in rows:
                row.update(body)
                row["updated_at"] = self._now()
                updated.append(row)
            return httpx.Response(200, json=updated)
        if request.method == "DELETE":
            deleted = []
            for row in rows:
                reel_id = row["id"]
                if any(s["reel_id"] == reel_id for s in self.setups.values()):
                    return httpx.Response(
                        409,
                        json={
                            "code": "23503",
                            "message": 'violates foreign key constraint "gear_setups_reel_id_fkey"',
                        },
                    )
                self.reels.pop(reel_id)
                deleted.append({"id": reel_id})
            return httpx.Response(200, json=deleted)
        return httpx.Response(405)

    def _handle_lures(self, request: httpx.Request) -> httpx.Response:
        if request.method == "POST":
            body = json.loads(request.content)
            now = self._now()
            row = {
                "id": str(uuid4()),
                "user_id": body["user_id"],
                "name": body["name"],
                "brand": body.get("brand"),
                "weight_g": body.get("weight_g"),
                "length_value": body.get("length_value"),
                "length_unit": body.get("length_unit"),
                "created_at": now,
                "updated_at": now,
            }
            self.lures[row["id"]] = row
            return httpx.Response(201, json=[row])

        rows = self._filter_rows(self.lures, request.url.params)
        if request.method == "GET":
            return httpx.Response(200, json=rows)
        if request.method == "PATCH":
            body = json.loads(request.content)
            updated = []
            for row in rows:
                row.update(body)
                row["updated_at"] = self._now()
                updated.append(row)
            return httpx.Response(200, json=updated)
        if request.method == "DELETE":
            deleted = []
            for row in rows:
                lure_id = row["id"]
                for setup in self.setups.values():
                    if setup.get("lure_id") == lure_id:
                        setup["lure_id"] = None
                        setup["updated_at"] = self._now()
                self.lures.pop(lure_id)
                deleted.append({"id": lure_id})
            return httpx.Response(200, json=deleted)
        return httpx.Response(405)

    def _handle_setups(self, request: httpx.Request) -> httpx.Response:
        params = request.url.params
        if request.method == "POST":
            body = json.loads(request.content)
            now = self._now()
            row = {
                "id": str(uuid4()),
                "user_id": body["user_id"],
                "name": body["name"],
                "rod_id": body["rod_id"],
                "reel_id": body["reel_id"],
                "lure_id": body.get("lure_id"),
                "is_primary": bool(body.get("is_primary", False)),
                "created_at": now,
                "updated_at": now,
            }
            if row["is_primary"] and any(
                s["user_id"] == row["user_id"] and s["is_primary"] for s in self.setups.values()
            ):
                return httpx.Response(
                    409,
                    json={"code": "23505", "message": "gear_setups_one_primary_per_user_idx"},
                )
            self.setups[row["id"]] = row
            return httpx.Response(201, json=[self._embed_setup(row)])

        rows = self._filter_rows(self.setups, params)
        if "is_primary" in params:
            expected = params["is_primary"] == "eq.true"
            rows = [r for r in rows if r["is_primary"] is expected]
        if "rod_id" in params:
            rows = [r for r in rows if r["rod_id"] == params["rod_id"][3:]]
        if "reel_id" in params:
            rows = [r for r in rows if r["reel_id"] == params["reel_id"][3:]]
        rows.sort(key=lambda r: (r["is_primary"], r["updated_at"], r["id"]), reverse=True)

        if request.method == "GET":
            return httpx.Response(200, json=[self._embed_setup(r) for r in rows])
        if request.method == "PATCH":
            body = json.loads(request.content)
            updated = []
            for row in rows:
                row.update(body)
                row["updated_at"] = self._now()
                updated.append(self._embed_setup(row))
            return httpx.Response(200, json=updated)
        if request.method == "DELETE":
            deleted = []
            for row in rows:
                setup_id = row["id"]
                for catch in self.catches.values():
                    if catch.get("gear_setup_id") == setup_id:
                        catch["gear_setup_id"] = None
                self.setups.pop(setup_id)
                deleted.append({"id": setup_id})
            return httpx.Response(200, json=deleted)
        return httpx.Response(405)

    def _handle_catch_logs(self, request: httpx.Request) -> httpx.Response:
        params = request.url.params
        if request.method == "POST":
            body = json.loads(request.content)
            now = self._now()
            row = {
                "id": str(uuid4()),
                "user_id": body["user_id"],
                "species_id": body["species_id"],
                "gear_setup_id": body.get("gear_setup_id"),
                "caught_at": body["caught_at"],
                "length_cm": body.get("length_cm"),
                "weight_g": body.get("weight_g"),
                "fishing_method": body["fishing_method"],
                "notes": body.get("notes"),
                "latitude": body.get("latitude"),
                "longitude": body.get("longitude"),
                "status": "ready",
                "created_at": now,
                "updated_at": now,
            }
            self.catches[row["id"]] = row
            return httpx.Response(201, json=[self._embed_catch(row)])

        rows = self._filter_rows(self.catches, params)
        if "status" in params:
            rows = [r for r in rows if r["status"] == params["status"][3:]]
        if params.get("gear_setup_id") == "not.is.null":
            rows = [r for r in rows if r.get("gear_setup_id") is not None]

        if request.method == "GET":
            return httpx.Response(200, json=[self._embed_catch(r) for r in rows])
        if request.method == "PATCH":
            body = json.loads(request.content)
            updated = []
            for row in rows:
                row.update(body)
                row["updated_at"] = self._now()
                updated.append(self._embed_catch(row))
            return httpx.Response(200, json=updated)
        return httpx.Response(405)


def auth_headers(settings: Settings, user: UserRecord = USER_A) -> dict[str, str]:
    """產生指定使用者的 Bearer token 測試標頭。"""

    token = create_access_token(
        settings,
        user_id=user.id,
        email=user.email,
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def gear_client():
    """建立共享模擬三表 store 的 FastAPI TestClient。"""

    store = PostgrestSplitGearStore()
    settings = Settings(
        _env_file=None,
        jwt_secret_key="gear-test-jwt-secret-key-at-least-32-bytes",
        supabase_url="https://example.supabase.co",
        supabase_secret_key="gear-test-secret-key",
    )
    client = SupabaseRestClient(
        supabase_url=settings.supabase_url,
        secret_key=settings.supabase_secret_key,
        transport=httpx.MockTransport(store.handle),
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_users_repository] = lambda: InMemoryUsersRepository(
        [USER_A, USER_B]
    )
    app.dependency_overrides[get_gear_repository] = lambda: SupabaseGearRepository(client)
    app.dependency_overrides[get_catch_logs_repository] = lambda: SupabaseCatchLogsRepository(
        client
    )
    app.dependency_overrides[get_fish_species_repository] = lambda: SupabaseFishSpeciesRepository(
        client
    )
    app.dependency_overrides[get_catch_photo_service] = lambda: CatchPhotoService(
        SupabaseCatchPhotoRepository(client),
        SupabaseStorageClient(settings, transport=httpx.MockTransport(store.handle)),
        settings,
    )
    with TestClient(app) as test_client:
        yield test_client, settings, store


def test_rod_and_lure_structured_validation(gear_client):
    """驗證釣竿必填柄型、克重區間、呎寸自動轉 cm、Power 白名單與路亞長度單位配對。"""

    client, settings, _ = gear_client
    headers_a = auth_headers(settings, USER_A)

    # 釣竿缺少必填 rod_type -> 422
    assert (
        client.post(
            "/api/v1/gear/rods",
            headers=headers_a,
            json={"name": "Missing Type"},
        ).status_code
        == 422
    )
    # 不可直接傳入 length_cm，也不接受已移除的 XUL+
    assert (
        client.post(
            "/api/v1/gear/rods",
            headers=headers_a,
            json={"name": "Bad CM", "rod_type": "spinning", "length_cm": 198},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/gear/rods",
            headers=headers_a,
            json={"name": "Bad Power", "rod_type": "spinning", "power": "XUL+"},
        ).status_code
        == 422
    )
    # 克重低於 0.1 或 min > max -> 422
    assert (
        client.post(
            "/api/v1/gear/rods",
            headers=headers_a,
            json={"name": "Too Light", "rod_type": "spinning", "lure_weight_min_g": 0.05},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/gear/rods",
            headers=headers_a,
            json={
                "name": "Inverted",
                "rod_type": "casting",
                "lure_weight_min_g": 21,
                "lure_weight_max_g": 7,
            },
        ).status_code
        == 422
    )

    # 正常建立 6'6" UL+ 釣竿 -> length_cm 自動四捨五入為 198
    rod = client.post(
        "/api/v1/gear/rods",
        headers=headers_a,
        json={
            "name": "EXPRIDE 266UL+",
            "brand": "Shimano",
            "rod_type": "spinning",
            "lure_weight_min_g": 0.5,
            "lure_weight_max_g": 10,
            "length_feet": 6,
            "length_inches": 6,
            "power": "UL+",
        },
    )
    assert rod.status_code == 201
    rod_data = rod.json()
    assert rod_data["length_cm"] == 198
    assert rod_data["power"] == "UL+"

    # PATCH 清空 length_feet 會一併清空 length_inches 與 length_cm
    cleared = client.patch(
        f"/api/v1/gear/rods/{rod_data['id']}",
        headers=headers_a,
        json={"length_feet": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["length_feet"] is None
    assert cleared.json()["length_inches"] is None
    assert cleared.json()["length_cm"] is None

    # 路亞有填 length_value 但漏填 length_unit -> 422
    assert (
        client.post(
            "/api/v1/gear/lures",
            headers=headers_a,
            json={"name": "No Unit", "length_value": 4.6},
        ).status_code
        == 422
    )
    # 路亞原樣保留 inch 與 g
    lure = client.post(
        "/api/v1/gear/lures",
        headers=headers_a,
        json={
            "name": 'YAMASENKO 4"',
            "brand": "Gary Yamamoto",
            "weight_g": 8.5,
            "length_value": 4,
            "length_unit": "in",
        },
    )
    assert lure.status_code == 201
    assert lure.json()["length_value"] == 4
    assert lure.json()["length_unit"] == "in"
    assert lure.json()["weight_g"] == 8.5


def test_split_gear_setups_stats_delete_protection_and_isolation(gear_client):
    """完整驗證套裝組合、409 刪除保護、路亞解除、魚獲戰果彙整與跨帳號隔離。"""

    client, settings, store = gear_client
    headers_a = auth_headers(settings, USER_A)
    headers_b = auth_headers(settings, USER_B)

    rod_id = client.post(
        "/api/v1/gear/rods",
        headers=headers_a,
        json={
            "name": "EXPRIDE 265UL+",
            "brand": "Shimano",
            "rod_type": "spinning",
            "length_feet": 6,
            "length_inches": 5,
            "power": "UL+",
            "lure_weight_min_g": 2,
            "lure_weight_max_g": 10,
        },
    ).json()["id"]
    reel_id = client.post(
        "/api/v1/gear/reels",
        headers=headers_a,
        json={"name": "VANFORD C2000S", "brand": "Shimano", "spec": "5.1:1"},
    ).json()["id"]
    lure_id = client.post(
        "/api/v1/gear/lures",
        headers=headers_a,
        json={
            "name": "VIB 46S",
            "brand": "HR VALLEY HUNTER",
            "weight_g": 7,
            "length_value": 4.6,
            "length_unit": "cm",
        },
    ).json()["id"]

    # 不可把 reel_id 放進 rod_id（查不到該釣竿 -> 422）
    assert (
        client.post(
            "/api/v1/gear/setups",
            headers=headers_a,
            json={"name": "放錯", "rod_id": reel_id, "reel_id": rod_id},
        ).status_code
        == 422
    )

    setup = client.post(
        "/api/v1/gear/setups",
        headers=headers_a,
        json={
            "name": "溪流微物組",
            "rod_id": rod_id,
            "reel_id": reel_id,
            "lure_id": lure_id,
            "is_primary": True,
        },
    )
    assert setup.status_code == 201
    setup_id = setup.json()["id"]
    assert setup.json()["rod"]["length_cm"] == 196
    assert setup.json()["lure"]["weight_g"] == 7

    # 寫入魚獲並綁定套裝
    for species_id in (SPECIES_TILAPIA, SPECIES_TILAPIA, SPECIES_BASS, SPECIES_UNKNOWN):
        resp = client.post(
            "/api/v1/catch-logs",
            headers=headers_a,
            json={
                "species_id": species_id,
                "fishing_method": "lure",
                "caught_at": "2026-12-22T07:30:00+08:00",
                "gear_setup_id": setup_id,
            },
        )
        assert resp.status_code == 201
        assert resp.json()["gear_setup"]["rod_name"] == "EXPRIDE 265UL+"
        assert resp.json()["gear_setup"]["lure_name"] == "VIB 46S"

    # 彙整戰果驗證
    inv = client.get("/api/v1/gear", headers=headers_a).json()
    assert inv["setups"][0]["catch_count"] == 4
    assert inv["setups"][0]["top_species"]["name_zh_tw"] == "吉利非鯽"
    assert inv["items"]["rods"][0]["catch_count"] == 4
    assert inv["items"]["reels"][0]["catch_count"] == 4
    assert inv["items"]["lures"][0]["catch_count"] == 4

    # 刪除使用中的釣竿與捲線器皆回 409
    blocked_rod = client.delete(f"/api/v1/gear/rods/{rod_id}", headers=headers_a)
    assert blocked_rod.status_code == 409
    assert blocked_rod.json()["detail"] == {
        "code": "gear_item_in_use",
        "setup_names": ["溪流微物組"],
    }
    assert client.delete(f"/api/v1/gear/reels/{reel_id}", headers=headers_a).status_code == 409

    # 跨帳號隔離：USER_B 無法改刪或綁定 USER_A 的裝備
    assert (
        client.patch(
            f"/api/v1/gear/rods/{rod_id}", headers=headers_b, json={"name": "Hijack"}
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/v1/catch-logs",
            headers=headers_b,
            json={
                "species_id": SPECIES_BASS,
                "fishing_method": "lure",
                "caught_at": "2026-12-22T09:00:00+08:00",
                "gear_setup_id": setup_id,
            },
        ).status_code
        == 422
    )

    # 刪除路亞 -> 204，套裝保留且 lure_id 歸空
    assert client.delete(f"/api/v1/gear/lures/{lure_id}", headers=headers_a).status_code == 204
    assert client.get("/api/v1/gear", headers=headers_a).json()["setups"][0]["lure_id"] is None

    # 刪除套裝 -> 204，歷史魚獲保留且解除綁定，接著釣竿可正常刪除
    assert client.delete(f"/api/v1/gear/setups/{setup_id}", headers=headers_a).status_code == 204
    assert len(store.catches) == 4
    assert all(c["gear_setup_id"] is None for c in store.catches.values())
    assert client.delete(f"/api/v1/gear/rods/{rod_id}", headers=headers_a).status_code == 204
