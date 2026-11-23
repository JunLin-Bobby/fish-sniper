import json
import re
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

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
from app.main import create_app
from app.storage.client import SupabaseStorageClient
from app.users.dependencies import get_users_repository
from app.users.schemas import UserRecord
from tests.fakes import InMemoryUsersRepository

USER_A = UserRecord(id=uuid4(), google_sub="catch-test-a", email="a@example.com")
USER_B = UserRecord(id=uuid4(), google_sub="catch-test-b", email="b@example.com")
SPECIES_ID = "f1000000-0000-4000-8000-000000000001"
UNKNOWN_SPECIES_ID = "f1000000-0000-4000-8000-000000000027"
BASE_PAYLOAD = {
    "species_id": SPECIES_ID, "fishing_method": "lure",
    "caught_at": "2026-10-20T07:30:00+08:00",
}


class PostgrestCatchStore:
    """模擬 PostgREST 邊界而非替換 service，驗證真實 repository 的 HTTP filters。"""

    def __init__(self) -> None:
        """保存測試資料、實際 HTTP requests 與可切換的供應商失敗模式。"""

        self.rows: dict[str, dict[str, Any]] = {}
        self.requests: list[httpx.Request] = []
        self.failure = False
        self.invalid_response = False
        self.tick = 0
        self.photos: dict[str, dict[str, Any]] = {}
        self.receipts: dict[str, dict[str, Any]] = {}
        self.objects: dict[str, bytes] = {}
        self.upload_count = 0
        self.fail_upload_number = 0
        self.fail_cleanup = False
        self.fail_publish = False
        self.lose_publish_response = False
        self.reject_species_write = False
        self.species = {
            SPECIES_ID: {
                "id": SPECIES_ID, "name_zh_tw": "大嘴黑鱸", "name_en": "Largemouth bass",
                "alias_zh_tw": None, "is_active": True, "is_unknown": False,
            },
            UNKNOWN_SPECIES_ID: {
                "id": UNKNOWN_SPECIES_ID, "name_zh_tw": "不確定", "name_en": "Not sure",
                "alias_zh_tw": None, "is_active": True, "is_unknown": True,
            },
        }

    def with_species(self, row: dict[str, Any]) -> dict[str, Any]:
        """模擬 PostgREST 外鍵嵌入，讀取時即時顯示名稱與停用狀態。"""

        return {**row, "species": self.species.get(row.get("species_id"))}

    def handle(self, request: httpx.Request) -> httpx.Response:
        """以 request 的 owner filter 實際篩選資料，並保留 JSON 值而不執行任何 SQL。"""

        self.requests.append(request)
        assert request.headers["apikey"] == "catch-test-server-key"
        if self.failure:
            return httpx.Response(403, json={"code": "42501", "message": "private provider error"})
        if self.invalid_response:
            return httpx.Response(200, json={"unexpected": "not a list"})
        if request.url.path.startswith("/storage/v1/"):
            return self.storage(request)
        if "/rpc/" in request.url.path:
            return self.rpc(request)
        if request.url.path == "/rest/v1/fish_species":
            rows = list(self.species.values())
            if request.url.params.get("is_active") == "eq.true":
                rows = [row for row in rows if row["is_active"]]
            if "id" in request.url.params:
                rows = [row for row in rows if row["id"] == request.url.params["id"][3:]]
            return httpx.Response(200, json=rows)
        if request.url.path == "/rest/v1/catch_log_submissions":
            key = request.url.params["user_id"][3:] + request.url.params["submission_id"][3:]
            receipt = self.receipts.get(key)
            rows = [{"status": receipt["status"], "log_id": receipt["log_id"]}] if receipt else []
            return httpx.Response(200, json=rows)
        if request.url.path == "/rest/v1/catch_log_photos":
            if request.method == "GET" and request.url.params.get("status") == "eq.deleting":
                return httpx.Response(
                    200,
                    json=[
                        {
                            "id": p["id"],
                            "catch_log_id": p["catch_log_id"],
                            "catch_logs": {"user_id": self.rows[p["catch_log_id"]]["user_id"]},
                        }
                        for p in self.photos.values()
                        if p["status"] == "deleting"
                        and self.rows[p["catch_log_id"]]["status"] == "ready"
                    ],
                )
            rows = [
                p
                for p in self.photos.values()
                if p["catch_log_id"] == request.url.params.get("catch_log_id", "")[3:]
            ]
            if request.method == "DELETE":
                for photo in rows:
                    if photo["id"] == request.url.params.get("id", "")[3:]:
                        self.photos.pop(photo["id"])
                return httpx.Response(204)
            return httpx.Response(200, json=rows)
        assert request.url.path == "/rest/v1/catch_logs"
        self.tick += 1
        now = (datetime(2026, 10, 20, tzinfo=UTC) + timedelta(seconds=self.tick)).isoformat()
        if request.method == "POST":
            payload = json.loads(request.content)
            if self.reject_species_write:
                return httpx.Response(400, json={
                    "code": "23514", "message": "catch_logs_species_not_selectable",
                })
            assert "id" not in payload and "created_at" not in payload
            row = {
                "status": "ready",
                "species_id": None,
                **payload,
                "id": str(uuid4()),
                "created_at": now,
                "updated_at": now,
            }
            self.rows[row["id"]] = row
            assert request.headers["prefer"] == "return=representation"
            return httpx.Response(201, json=[self.with_species(row)])

        params = request.url.params
        if params.get("status") == "neq.ready":
            return httpx.Response(
                200, json=[row for row in self.rows.values() if row["status"] != "ready"]
            )
        assert params["user_id"].startswith("eq.")
        owner = str(UUID(params["user_id"][3:]))
        rows = [row for row in self.rows.values() if row["user_id"] == owner]
        if params.get("status") == "eq.ready":
            rows = [row for row in rows if row["status"] == "ready"]
        if "or" in params:
            choices = re.findall(r"(species_id|fishing_method)\.in\.\(([^)]*)\)", params["or"])
            assert choices, "Unsupported search expression"
            rows = [row for row in rows if any(
                str(row.get(field)) in values.split(",") for field, values in choices
            )]
        if "and" in params:
            if params.get("latitude") == params.get("longitude") == "not.is.null":
                south, north, west, east = map(float, re.findall(
                    r"(?:latitude|longitude)\.(?:gte|lte)\.([+\-\d.eE]+)(?=[,)])",
                    params["and"],
                ))
                crosses_antimeridian = "or(" in params["and"]
                rows = [
                    row for row in rows
                    if row.get("latitude") is not None and row.get("longitude") is not None
                    and south <= row["latitude"] <= north
                    and (
                        (row["longitude"] >= west or row["longitude"] <= east)
                        if crosses_antimeridian else west <= row["longitude"] <= east
                    )
                ]
            else:
                for expression in params["and"][1:-1].split(","):
                    field, operator, value = expression.split(".", 2)
                    assert field == "caught_at" and operator in {"gte", "lt"}
                    boundary = datetime.fromisoformat(value)
                    rows = [row for row in rows if (
                        datetime.fromisoformat(row[field]) >= boundary if operator == "gte"
                        else datetime.fromisoformat(row[field]) < boundary
                    )]
        if "id" in params:
            log_id = str(UUID(params["id"][3:]))
            rows = [row for row in rows if row["id"] == log_id]
        else:
            assert request.method == "GET"
            assert params["order"] == "caught_at.desc,id.desc"
            rows.sort(
                key=lambda row: (
                    datetime.fromisoformat(row["caught_at"]),
                    row["id"],
                ),
                reverse=True,
            )
        if request.method == "PATCH":
            assert "id" in params
            payload = json.loads(request.content)
            assert not {"user_id", "id", "created_at", "updated_at"} & payload.keys()
            for row in rows:
                row.update({**payload, "updated_at": now})
        elif request.method == "DELETE":
            assert "id" in params
            for row in rows:
                del self.rows[row["id"]]
        if "limit" in params:
            offset, limit = int(params.get("offset", "0")), int(params["limit"])
            rows = rows[offset : offset + limit]
        return httpx.Response(200, json=[self.with_species(row) for row in rows])

    def storage(self, request: httpx.Request) -> httpx.Response:
        """模擬真正 Storage HTTP 邊界，支援部分上傳、簽署及清理失敗。"""

        if request.method == "DELETE":
            if self.fail_cleanup:
                return httpx.Response(503)
            for path in json.loads(request.content)["prefixes"]:
                self.objects.pop(path, None)
            return httpx.Response(200, json=[])
        if "/object/sign/" in request.url.path:
            path = request.url.path.split("/object/sign/")[1]
            return httpx.Response(200, json={"signedURL": "/object/sign/" + path + "?token=test"})
        self.upload_count += 1
        if self.upload_count == self.fail_upload_number:
            return httpx.Response(503)
        assert request.headers["content-type"] == "image/jpeg"
        path = request.url.path.split("/object/catch-photos/")[1]
        self.objects[path] = request.content
        return httpx.Response(200, json={"Key": path})

    def rpc(self, request: httpx.Request) -> httpx.Response:
        """模擬狀態交易；正式 SQL 的交易與權限另外用 PostgreSQL 整合測試驗證。"""

        name = request.url.path.rsplit("/", 1)[1]
        data = json.loads(request.content)
        log_id = data.get("p_log_id")
        owner = data.get("p_user_id")
        row = self.rows.get(log_id)
        key = (owner or "") + data.get("p_submission_id", "")
        receipt = self.receipts.get(key)
        now = datetime.now(UTC)
        if name == "register_catch_submission":
            if receipt:
                return httpx.Response(
                    200, json={"outcome": receipt["status"], "log_id": receipt["log_id"]}
                )
            self.receipts[key] = {
                "status": "pending",
                "log_id": None,
                "fingerprint": None,
                "attempt_id": data["p_attempt_id"],
                "deadline": now + timedelta(seconds=data["p_seconds"]),
            }
            return httpx.Response(200, json={"outcome": "new"})
        if name == "start_catch_processing":
            valid = bool(
                receipt
                and receipt["status"] == "pending"
                and receipt.get("attempt_id") == data["p_attempt_id"]
                and receipt["deadline"] > now
            )
            if valid:
                receipt["deadline"] = now + timedelta(seconds=data["p_seconds"])
            return httpx.Response(200, json=valid)
        if name in ("resolve_catch_submission", "fail_catch_submission"):
            if not receipt:
                receipt = {"status": "failed", "log_id": None, "fingerprint": None, "deadline": now}
                self.receipts[key] = receipt
            must_fail = receipt["status"] == "pending" and (
                receipt.get("deadline", now) <= now
                or (
                    name == "fail_catch_submission"
                    and receipt.get("attempt_id") == data["p_attempt_id"]
                )
            )
            if must_fail:
                receipt["status"] = "failed"
                if receipt["log_id"] in self.rows:
                    self.rows[receipt["log_id"]]["status"] = "cleanup_pending"
            remaining = max(0, int((receipt["deadline"] - now).total_seconds() * 1000) + 100)
            return httpx.Response(
                200,
                json={
                    "status": receipt["status"],
                    "log_id": receipt["log_id"],
                    "retry_after_ms": remaining if receipt["status"] == "pending" else 0,
                },
            )
        if name == "expire_catch_submissions":
            for entry in self.receipts.values():
                if entry["status"] == "pending" and entry.get("deadline", now) <= now:
                    entry["status"] = "failed"
                    if entry["log_id"] in self.rows:
                        self.rows[entry["log_id"]]["status"] = "cleanup_pending"
            return httpx.Response(200, json=0)
        if name == "begin_catch_submission":
            key = owner + data["p_submission_id"]
            if key in self.receipts and not (
                receipt["status"] == "pending"
                and receipt["fingerprint"] is None
                and receipt.get("attempt_id") == data.get("p_attempt_id")
                and receipt["deadline"] > now
            ):
                receipt = self.receipts[key]
                outcome = (
                    receipt["status"]
                    if receipt["fingerprint"] in (None, data["p_fingerprint"])
                    else "conflict"
                )
                return httpx.Response(200, json={"outcome": outcome, "log_id": receipt["log_id"]})
            now = datetime.now(UTC).isoformat()
            values = data["p_values"].copy()
            location = values.pop("location", None)
            self.rows[log_id] = {
                "id": log_id,
                "user_id": owner,
                "status": "pending",
                "created_at": now,
                "updated_at": now,
                **values,
                **(location or {"latitude": None, "longitude": None}),
            }
            self.receipts[key] = {
                **(receipt or {}),
                "status": "pending",
                "log_id": log_id,
                "fingerprint": data["p_fingerprint"],
            }
            for photo in data["p_photos"]:
                self.photos[photo["id"]] = {**photo, "catch_log_id": log_id, "status": "pending"}
            return httpx.Response(200, json={"outcome": "new", "log_id": log_id})
        if not row or row["user_id"] != owner:
            return httpx.Response(200, json=None if name == "begin_catch_photo_delete" else False)
        photos = [p for p in self.photos.values() if p["catch_log_id"] == log_id]
        if name == "mark_catch_photo_uploaded":
            if row["status"] != "pending":
                return httpx.Response(200, json=False)
            self.photos[data["p_photo_id"]]["status"] = "uploaded"
            return httpx.Response(200, json=True)
        if name == "publish_catch_submission":
            if self.fail_publish:
                return httpx.Response(503)
            matching = [r for r in self.receipts.values() if r["log_id"] == log_id]
            if any(r["status"] != "pending" or r.get("deadline", now) <= now for r in matching):
                row["status"] = "cleanup_pending"
                for entry in matching:
                    entry["status"] = "failed"
                return httpx.Response(200, json=None)
            assert row["status"] == "pending" and all(p["status"] == "uploaded" for p in photos)
            row["status"] = "ready"
            for photo in photos:
                photo["status"] = "ready"
            for receipt in self.receipts.values():
                if receipt["log_id"] == log_id:
                    receipt["status"] = "ready"
            return (
                httpx.Response(503) if self.lose_publish_response else httpx.Response(200, json=row)
            )
        if name == "claim_catch_cleanup":
            if row["status"] in ("deleting", "cleanup_pending"):
                return httpx.Response(200, json=True)
            if row["status"] == "ready" and not data.get("p_delete"):
                return httpx.Response(200, json=False)
            row["status"] = "deleting" if data.get("p_delete") else "cleanup_pending"
            for receipt in self.receipts.values():
                if receipt["log_id"] == log_id:
                    receipt["status"] = "deleted" if data.get("p_delete") else "failed"
            return httpx.Response(200, json=True)
        if name == "finish_catch_cleanup":
            if row["status"] != "deleting":
                return httpx.Response(200, json=False)
            self.rows.pop(log_id)
            for photo in photos:
                self.photos.pop(photo["id"])
            return httpx.Response(200, json=True)
        if name == "begin_catch_photo_delete":
            photo = self.photos.get(data["p_photo_id"])
            if row["status"] != "ready" or not photo or photo["catch_log_id"] != log_id:
                return httpx.Response(200, json=None)
            photo["status"] = "deleting"
            return httpx.Response(200, json=photo)
        raise AssertionError(name)


@pytest.fixture
def catch_client() -> tuple[TestClient, Settings, PostgrestCatchStore]:
    """組合真正 API、service 與 repository，只替換 Google users 與 Supabase 網路邊界。"""

    settings = Settings(
        _env_file=None,
        jwt_secret_key="catch-test-secret-with-at-least-32-bytes",
        supabase_url="https://example.supabase.co",
        supabase_secret_key="catch-test-server-key",
    )
    store = PostgrestCatchStore()
    repository = SupabaseCatchLogsRepository(
        SupabaseRestClient(
            supabase_url="https://example.supabase.co",
            secret_key="catch-test-server-key",
            transport=httpx.MockTransport(store.handle),
        )
    )
    users = InMemoryUsersRepository([USER_A, USER_B])
    app = create_app()

    def override_settings() -> Settings:
        """避免測試依賴本機私密環境變數。"""

        return settings

    def override_users() -> InMemoryUsersRepository:
        """提供兩個可登入帳號，驗證跨帳號紀錄隔離。"""

        return users

    def override_catches() -> SupabaseCatchLogsRepository:
        """將正式資料存取程式接到可觀察的 HTTP 測試邊界。"""

        return repository

    app.dependency_overrides[get_settings] = override_settings
    app.dependency_overrides[get_users_repository] = override_users
    app.dependency_overrides[get_catch_logs_repository] = override_catches

    def override_species() -> SupabaseFishSpeciesRepository:
        """魚種查詢也走同一個 MockTransport，不讀遠端資料庫。"""

        return SupabaseFishSpeciesRepository(repository._client)

    app.dependency_overrides[get_fish_species_repository] = override_species

    def override_photos() -> CatchPhotoService:
        """保留真實照片 service，只替換 Data API 與 Storage 的網路。"""

        return CatchPhotoService(
            SupabaseCatchPhotoRepository(repository._client),
            SupabaseStorageClient(settings, transport=httpx.MockTransport(store.handle)),
            settings,
        )

    app.dependency_overrides[get_catch_photo_service] = override_photos
    return TestClient(app), settings, store


def auth(settings: Settings, user: UserRecord = USER_A) -> dict[str, str]:
    """簽發正式格式的 FishSniper JWT，不跳過 authentication dependency。"""

    return {
        "Authorization": "Bearer "
        + create_access_token(
            settings,
            user_id=user.id,
            email=user.email,
        )
    }


def test_catch_log_crud_and_optional_field_clearing(catch_client: tuple) -> None:
    """走完整新增、詳情、部分修改、清空、刪除流程，確認未傳入欄位不被清空。"""

    client, settings, store = catch_client
    headers = auth(settings)
    location = {"latitude": 24.81, "longitude": 121.24}
    response = client.post(
        "/api/v1/catch-logs",
        headers=headers,
        json={
            **BASE_PAYLOAD,
            "length_cm": 32.5,
            "weight_g": 900,
            "fishing_method": "fly_fishing",
            "notes": "  released  ",
            "location": location,
        },
    )
    assert response.status_code == 201
    record = response.json()
    assert record["user_id"] == str(USER_A.id)
    assert record["species"]["name_zh_tw"] == "大嘴黑鱸" and record["notes"] == "released"
    assert record["location"] == location
    assert store.rows[record["id"]]["latitude"] == location["latitude"]
    assert store.rows[record["id"]]["longitude"] == location["longitude"]
    path = f"/api/v1/catch-logs/{record['id']}"
    assert client.get(path, headers=headers).json() == record
    updated = client.patch(path, headers=headers, json={"length_cm": None, "notes": " "})
    assert updated.status_code == 200
    assert updated.json()["length_cm"] is None and updated.json()["notes"] is None
    assert updated.json()["fishing_method"] == "fly_fishing"
    assert updated.json()["caught_at"] == record["caught_at"]
    assert updated.json()["location"] == location
    assert updated.json()["updated_at"] > record["updated_at"]
    moved = {"latitude": 0, "longitude": -180}
    assert client.patch(path, headers=headers, json={"location": moved}).json()["location"] == moved
    assert client.patch(path, headers=headers, json={"location": None}).json()["location"] is None
    assert store.rows[record["id"]]["latitude"] is None
    assert store.rows[record["id"]]["longitude"] is None
    deleted = client.delete(path, headers=headers)
    assert deleted.status_code == 204 and deleted.content == b""
    assert client.get(path, headers=headers).status_code == 404
    assert client.delete(path, headers=headers).status_code == 404
    assert store.rows == {}


def test_users_cannot_read_edit_or_delete_other_users_catches(catch_client: tuple) -> None:
    """即使知道 log UUID，另一帳號也只能得到 404，列表也不會洩漏他人資料。"""

    client, settings, store = catch_client
    record = client.post("/api/v1/catch-logs", headers=auth(settings), json=BASE_PAYLOAD).json()
    path = f"/api/v1/catch-logs/{record['id']}"
    other = auth(settings, USER_B)
    assert client.get("/api/v1/catch-logs", headers=other).json()["items"] == []
    assert client.get(path, headers=other).status_code == 404
    assert client.patch(path, headers=other, json={"species_id": SPECIES_ID}).status_code == 404
    assert client.delete(path, headers=other).status_code == 404
    assert store.rows[record["id"]]["species_id"] == BASE_PAYLOAD["species_id"]


@pytest.mark.parametrize("location", [
    {"latitude": 24},
    {"latitude": None, "longitude": 121},
    {"latitude": 91, "longitude": 121},
    {"latitude": 24, "longitude": -181},
    {"latitude": True, "longitude": 121},
    {"latitude": "24", "longitude": 121},
    {"latitude": 24, "longitude": 121, "name": "Lake"},
])
def test_catch_location_rejects_invalid_coordinates(catch_client: tuple, location: dict) -> None:
    """不合法的座標在寫入資料庫前被拒絕。"""

    client, settings, store = catch_client
    response = client.post(
        "/api/v1/catch-logs", headers=auth(settings), json={**BASE_PAYLOAD, "location": location}
    )
    assert response.status_code == 422
    assert store.rows == {}


@pytest.mark.parametrize("latitude", [float("nan"), float("inf"), float("-inf")])
def test_catch_location_rejects_non_finite_numbers(catch_client: tuple, latitude: float) -> None:
    """即使 JSON parser 讀入非有限數值，API 仍回傳可讀的驗證錯誤。"""

    client, settings, store = catch_client
    response = client.post(
        "/api/v1/catch-logs",
        headers={**auth(settings), "Content-Type": "application/json"},
        content=json.dumps({**BASE_PAYLOAD, "location": {"latitude": latitude, "longitude": 121}}),
    )
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "location", "latitude"]
    assert store.rows == {}


def test_catch_map_markers_are_private_and_paginated(catch_client: tuple) -> None:
    """視野分頁只包含自己的已發布魚獲，並省略完整詳情。"""

    client, settings, store = catch_client
    path = "/api/v1/catch-logs"
    headers = auth(settings)

    def create(latitude: float, longitude: float, *, user: UserRecord = USER_A) -> str:
        """透過新增 API 準備標記查詢用的魚獲。"""

        response = client.post(path, headers=auth(settings, user), json={
            **BASE_PAYLOAD, "notes": "private note",
            "location": {"latitude": latitude, "longitude": longitude},
        })
        assert response.status_code == 201
        return response.json()["id"]

    inside = sorted([create(24.5, 121), create(25, 122)], reverse=True)
    create(26, 121)
    create(24.5, 123)
    create(24.5, 121, user=USER_B)
    unpublished = create(24.5, 121)
    store.rows[unpublished]["status"] = "pending"
    create(24.5, 179)
    create(24.5, -179)
    no_location = client.post(path, headers=headers, json=BASE_PAYLOAD)
    assert no_location.json()["location"] is None

    params = {"west": 120, "south": 24, "east": 122, "north": 25, "limit": 1}
    markers_path = path + "/map-markers"
    assert client.get(markers_path, params=params).status_code == 401
    response = client.get(markers_path, params=params, headers=headers)
    assert response.status_code == 200, response.text
    page = response.json()
    assert page["has_more"] is True and page["offset"] == 0 and page["limit"] == 1
    marker = page["items"][0]
    assert set(marker) == {"id", "location", "caught_at", "species"}
    assert marker["id"] == inside[0]
    assert marker["species"]["id"] == SPECIES_ID
    assert store.requests[-1].url.params["and"] == (
        "(latitude.gte.24.0,latitude.lte.25.0,longitude.gte.120.0,longitude.lte.122.0)"
    )
    second = client.get(markers_path, params={**params, "offset": 1}, headers=headers).json()
    assert second["has_more"] is False
    assert [item["id"] for item in second["items"]] == [inside[1]]

    wrapped = client.get(
        markers_path, params={**params, "west": 170, "east": -170, "limit": 100}, headers=headers
    ).json()
    assert {item["location"]["longitude"] for item in wrapped["items"]} == {-179, 179}
    assert store.requests[-1].url.params["and"] == (
        "(latitude.gte.24.0,latitude.lte.25.0,or(longitude.gte.170.0,longitude.lte.-170.0))"
    )

    for invalid in ({"south": 25}, {"north": "nan"}, {"west": -181}, {"limit": 101}):
        rejected = client.get(markers_path, params={**params, **invalid}, headers=headers)
        assert rejected.status_code == 422, rejected.text


def test_list_paginates_with_stable_tie_breaker_and_has_more(catch_client: tuple) -> None:
    """相同釣獲時間以 UUID 排序，分頁不重複，且不會將第二使用者的紀錄計入。"""

    client, settings, _store = catch_client
    headers = auth(settings)
    ids = [
        client.post("/api/v1/catch-logs", headers=headers, json=BASE_PAYLOAD).json()["id"]
        for _ in range(3)
    ]
    client.post("/api/v1/catch-logs", headers=auth(settings, USER_B), json=BASE_PAYLOAD)
    first = client.get("/api/v1/catch-logs?limit=2", headers=headers).json()
    second = client.get("/api/v1/catch-logs?limit=2&offset=2", headers=headers).json()
    assert first["has_more"] is True and second["has_more"] is False
    assert [row["id"] for row in first["items"] + second["items"]] == sorted(ids, reverse=True)
    assert second["offset"] == 2


@pytest.mark.parametrize(
    "method,path",
    [
        ("GET", ""),
        ("POST", ""),
        ("GET", f"/{uuid4()}"),
        ("PATCH", f"/{uuid4()}"),
        ("DELETE", f"/{uuid4()}"),
    ],
)
def test_all_catch_routes_require_valid_login(catch_client: tuple, method: str, path: str) -> None:
    """每個端點在沒有登入時都回 401，且不向漁獲資料庫發出請求。"""

    client, settings, store = catch_client
    for headers in ({}, {"Authorization": "Bearer invalid"}):
        response = client.request(
            method, "/api/v1/catch-logs" + path, headers=headers, json=BASE_PAYLOAD
        )
        assert response.status_code == 401
    assert store.requests == []


@pytest.mark.parametrize(
    "change",
    [
        {"species_id": "   "},
        {"species_id": "not-a-uuid"},
        {"species_id": None},
        {"species_name": "free text"},
        {"caught_at": "2026-10-20T07:30:00"},
        {"caught_at": "invalid"},
        {"caught_at": None},
        {"length_cm": 0},
        {"length_cm": -1},
        {"length_cm": "Infinity"},
        {"weight_g": "NaN"},
        {"weight_g": -2},
        {"fishing_method": "invented"},
        {"fishing_method": None},
        {"fishing_method": "unknown"},
        {"notes": "x" * 2001},
        {"user_id": str(USER_B.id)},
        {"id": str(uuid4())},
        {"latitude": 25},
        {"longitude": 121},
        {"photos": []},
        {"quantity": 2},
    ],
)
def test_create_rejects_invalid_or_out_of_scope_fields(catch_client: tuple, change: dict) -> None:
    """拒絕不合法尺寸、無時區時間、照片、位置及企圖指定其他 owner 的輸入。"""

    client, settings, store = catch_client
    response = client.post(
        "/api/v1/catch-logs", headers=auth(settings), json={**BASE_PAYLOAD, **change}
    )
    assert response.status_code == 422
    assert store.requests == []


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"species_id": "invalid"},
        {"species_id": None},
        {"fishing_method": None},
        {"caught_at": None},
        {"user_id": str(USER_B.id)},
        {"created_at": "2026-10-20T00:00:00Z"},
        {"length_cm": 0},
    ],
)
def test_patch_rejects_empty_required_null_and_system_fields(
    catch_client: tuple, payload: dict
) -> None:
    """PATCH 必須有可修改欄位，不能清空必填值或改寫擁有者與系統時間。"""

    client, settings, store = catch_client
    response = client.patch(f"/api/v1/catch-logs/{uuid4()}", headers=auth(settings), json=payload)
    assert response.status_code == 422
    assert store.requests == []


@pytest.mark.parametrize("query", ["limit=0", "limit=101", "offset=-1"])
def test_list_rejects_invalid_page_bounds(catch_client: tuple, query: str) -> None:
    """限制單次回傳大小與分頁範圍，避免無界限的資料查詢。"""

    client, settings, store = catch_client
    assert client.get(f"/api/v1/catch-logs?{query}", headers=auth(settings)).status_code == 422
    assert store.requests == []


@pytest.mark.parametrize("mode", ["failure", "invalid_response"])
def test_provider_errors_return_safe_503(catch_client: tuple, mode: str) -> None:
    """資料庫 permission denied 或異常回應都回傳安全錯誤，而不是假裝空列表。"""

    client, settings, store = catch_client
    setattr(store, mode, True)
    response = client.get("/api/v1/catch-logs", headers=auth(settings))
    assert response.status_code == 503
    assert response.json() == {"detail": "Catch logs are temporarily unavailable."}


def test_sql_like_notes_are_sent_as_json_data(catch_client: tuple) -> None:
    """帶有 SQL 符號的備註保持 JSON 資料，不會被用來組成 table 或 filter。"""

    client, settings, store = catch_client
    notes = "O'Reilly; DROP TABLE users; --"
    response = client.post(
        "/api/v1/catch-logs", headers=auth(settings), json={**BASE_PAYLOAD, "notes": notes}
    )
    assert response.status_code == 201 and response.json()["notes"] == notes
    write = next(request for request in store.requests if request.method == "POST")
    assert json.loads(write.content)["notes"] == notes
    assert notes not in str(store.requests[0].url)


def test_missing_database_configuration_returns_safe_503(catch_client: tuple) -> None:
    """沒有 Supabase 設定仍提供安全提示，不洩漏 key 或讓缺少 migration 被當成成功。"""

    client, settings, _store = catch_client
    settings.supabase_url = ""
    settings.supabase_secret_key = ""
    del client.app.dependency_overrides[get_catch_logs_repository]
    response = client.get("/api/v1/catch-logs", headers=auth(settings))
    assert response.status_code == 503
    assert response.json() == {"detail": "Catch logs are temporarily unavailable."}


@pytest.mark.parametrize("query", ["大嘴", "LARGEMOUTH", "黑鱸別名"])
def test_search_filters_before_pagination_and_isolates_accounts(catch_client, query):
    """搜尋可找到預設第一頁之外的紀錄，日期條件和 owner 同時生效。"""
    client, settings, store = catch_client
    store.species[SPECIES_ID]["alias_zh_tw"] = "黑鱸別名"
    for _ in range(21):
        client.post("/api/v1/catch-logs", headers=auth(settings), json={
            **BASE_PAYLOAD, "species_id": UNKNOWN_SPECIES_ID,
            "caught_at": "2026-11-10T12:00:00+08:00",
        })
    target = client.post("/api/v1/catch-logs", headers=auth(settings), json={
        **BASE_PAYLOAD, "caught_at": "2026-11-04T00:00:00+08:00",
    }).json()
    client.post("/api/v1/catch-logs", headers=auth(settings, USER_B), json={
        **BASE_PAYLOAD, "caught_at": "2026-11-05T12:00:00+08:00",
    })
    client.post("/api/v1/catch-logs", headers=auth(settings), json={
        **BASE_PAYLOAD, "caught_at": "2026-11-11T00:00:00+08:00",
    })
    response = client.get("/api/v1/catch-logs", headers=auth(settings), params={
        "q": query, "caught_from": "2026-11-04T00:00:00+08:00",
        "caught_before": "2026-11-11T00:00:00+08:00", "limit": 20,
    })
    assert response.status_code == 200
    assert [row["id"] for row in response.json()["items"]] == [target["id"]]
    assert response.json()["has_more"] is False


@pytest.mark.parametrize("query", [
    {"caught_from": "2026-11-01T00:00:00"},
    {"caught_from": "2026-11-02T00:00:00Z", "caught_before": "2026-11-01T00:00:00Z"},
    {"q": "a" * 201},
])
def test_search_rejects_invalid_time_ranges(catch_client, query):
    """日期必須有時區且起點早於終點；關鍵字長度有界。"""
    client, settings, _ = catch_client
    assert client.get("/api/v1/catch-logs", headers=auth(settings), params=query).status_code == 422


@pytest.mark.parametrize("method,query", [("front_strike", "Qian-da"), ("hand_pole", "Hand-pole")])
def test_search_matches_displayed_method_names(catch_client, method, query):
    """英文顯示名稱與中文別名都能用於搜尋。"""
    client, settings, _ = catch_client
    item = client.post("/api/v1/catch-logs", headers=auth(settings), json={
        **BASE_PAYLOAD, "fishing_method": method,
    }).json()
    result = client.get("/api/v1/catch-logs", headers=auth(settings), params={"q": query})
    assert [row["id"] for row in result.json()["items"]] == [item["id"]]
    empty = client.get(
        "/api/v1/catch-logs", headers=auth(settings), params={"q": "x),or=(id.neq.null"}
    )
    assert empty.status_code == 200 and empty.json()["items"] == []
