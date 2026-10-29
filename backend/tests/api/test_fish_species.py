"""官方魚種目錄與私人魚獲整合測試，保留真正 route/service/repository 邊界。"""

# Imported fixture is intentionally reused across API suites.
# ruff: noqa: F401 F811
from uuid import uuid4

import pytest

from app.catch_logs.supabase_repository import SupabaseCatchLogsRepository
from app.db.errors import DatabaseUnavailableError
from tests.api.test_catch_logs import (
    BASE_PAYLOAD,
    SPECIES_ID,
    UNKNOWN_SPECIES_ID,
    auth,
    catch_client,
)
from tests.api.test_catch_photos import submit


def test_catalog_is_authenticated_read_only_and_excludes_inactive(catch_client):
    """目錄只接受登入讀取，停用項目不提供新選擇，沒有使用者新增端點。"""

    client, settings, store = catch_client
    path = "/api/v1/fish-species"
    assert client.get(path).status_code == 401
    assert not store.requests
    result = client.get(path, headers=auth(settings))
    assert result.status_code == 200
    assert result.json() == list(store.species.values())
    request = store.requests[-1]
    assert request.url.params["is_active"] == "eq.true"
    assert request.url.params["limit"] == "200"
    store.species[SPECIES_ID]["is_active"] = False
    assert client.get(path, headers=auth(settings)).json() == [store.species[UNKNOWN_SPECIES_ID]]
    assert client.post(path, headers=auth(settings), json={}).status_code == 405


@pytest.mark.parametrize("mode", ["failure", "invalid_response"])
def test_catalog_errors_are_not_reported_as_empty_success(catch_client, mode):
    """資料庫故障或格式錯誤回安全 503，避免假裝目錄正常但沒有魚種。"""

    client, settings, store = catch_client
    setattr(store, mode, True)
    response = client.get("/api/v1/fish-species", headers=auth(settings))
    assert response.status_code == 503
    assert response.json() == {"detail": "Fish species are temporarily unavailable."}


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"caught_at": BASE_PAYLOAD["caught_at"]},
        {"caught_at": BASE_PAYLOAD["caught_at"], "species_id": SPECIES_ID},
        {"caught_at": BASE_PAYLOAD["caught_at"], "fishing_method": "lure"},
        {**BASE_PAYLOAD, "species_id": None},
        {**BASE_PAYLOAD, "fishing_method": None},
        {**BASE_PAYLOAD, "fishing_method": ""},
    ],
)
def test_required_fields_rejected_on_json_and_multipart(catch_client, payload):
    """缺少核心選擇不能新增，含照片端點也不建立魚獲或上傳物件。"""

    client, settings, store = catch_client
    response = client.post("/api/v1/catch-logs", headers=auth(settings), json=payload)
    assert response.status_code == 422
    assert not store.requests
    assert submit(client, settings, payload=payload).status_code == 422
    assert not store.rows and not store.objects
    assert all(receipt["status"] == "failed" for receipt in store.receipts.values())


@pytest.mark.parametrize("inactive", [False, True])
def test_unknown_or_inactive_species_is_rejected_before_writing(catch_client, inactive):
    """不能繞過選單直接寫入任意 UUID，也不能選停用項目；照片尚未上傳。"""

    client, settings, store = catch_client
    selected = SPECIES_ID if inactive else str(uuid4())
    store.species[SPECIES_ID]["is_active"] = not inactive
    payload = {**BASE_PAYLOAD, "species_id": selected}
    for response in (
        client.post("/api/v1/catch-logs", headers=auth(settings), json=payload),
        submit(client, settings, payload=payload),
    ):
        assert response.status_code == 422
        assert response.json() == {"detail": {"code": "invalid_species"}}
    assert not store.rows and not store.objects
    assert all(receipt["status"] == "failed" for receipt in store.receipts.values())


def test_deactivated_species_remains_readable_editable_and_replayable(catch_client):
    """停用不破壞舊紀錄、其他欄位編輯或原提交重播；名稱從目錄即時取得。"""

    client, settings, store = catch_client
    submission_id = uuid4()
    response = submit(client, settings, submission_id=submission_id)
    assert response.status_code == 201
    record = response.json()
    store.species[SPECIES_ID].update(is_active=False, name_zh_tw="更新後名稱")
    path = f"/api/v1/catch-logs/{record['id']}"
    for payload in ({"notes": "still editable"}, {"species_id": SPECIES_ID}):
        updated = client.patch(path, headers=auth(settings), json=payload)
        assert updated.status_code == 200
        assert updated.json()["species"]["name_zh_tw"] == "更新後名稱"
        assert updated.json()["species"]["is_active"] is False
    replay = submit(client, settings, submission_id=submission_id)
    assert replay.status_code == 201 and replay.json()["id"] == record["id"]
    assert store.upload_count == 1 and len(store.rows) == 1
    assert client.patch(path, headers=auth(settings), json={"species_id": None}).status_code == 422
    replacement = client.patch(
        path, headers=auth(settings), json={"species_id": UNKNOWN_SPECIES_ID}
    )
    assert replacement.status_code == 200
    reselected = client.patch(path, headers=auth(settings), json={"species_id": SPECIES_ID})
    assert reselected.status_code == 422


def test_database_species_race_maps_to_actionable_validation_error(catch_client):
    """即使 API 驗證後才被停用，資料庫限制的已知錯誤仍轉 422 而非假造成功。"""

    client, settings, store = catch_client
    store.reject_species_write = True
    response = client.post("/api/v1/catch-logs", headers=auth(settings), json=BASE_PAYLOAD)
    assert response.status_code == 422
    assert response.json() == {"detail": {"code": "invalid_species"}}
    assert not store.rows


def test_explicit_uncertain_species_preserves_submission_recovery(catch_client):
    """主動選不確定與實際釣法能正常發布，原提交識別碼仍可恢復同一筆。"""

    client, settings, store = catch_client
    sid = uuid4()
    result = submit(
        client,
        settings,
        submission_id=sid,
        payload={**BASE_PAYLOAD, "species_id": UNKNOWN_SPECIES_ID},
    )
    assert result.status_code == 201
    assert result.json()["species_id"] == UNKNOWN_SPECIES_ID
    assert result.json()["species"]["is_unknown"] is True
    assert result.json()["fishing_method"] == "lure"
    recovered = client.post(f"/api/v1/catch-logs/submissions/{sid}/resolve", headers=auth(settings))
    assert recovered.json()["status"] == "ready"
    assert recovered.json()["log_id"] == result.json()["id"]
    assert len(store.rows) == 1


def test_legacy_null_fields_remain_readable_without_guessing_values(catch_client):
    """舊紀錄的空值不冒充使用者選了不確定或其他釣法，仍能讀取與刪除。"""

    client, settings, store = catch_client
    created = client.post("/api/v1/catch-logs", headers=auth(settings), json=BASE_PAYLOAD).json()
    store.rows[created["id"]].update(species_id=None, fishing_method=None)
    path = f"/api/v1/catch-logs/{created['id']}"
    record = client.get(path, headers=auth(settings)).json()
    assert record["species_id"] is None and record["fishing_method"] is None
    assert record["species"] is None
    updated = client.patch(path, headers=auth(settings), json={"notes": "legacy note"})
    assert updated.status_code == 200 and updated.json()["fishing_method"] is None
    assert client.delete(path, headers=auth(settings)).status_code == 204


@pytest.mark.parametrize("field", ["species_id", "fishing_method", "caught_at"])
def test_patch_cannot_clear_core_fields(catch_client, field):
    """部分更新可省略必填欄位，但不能明確清空既有核心值。"""

    client, settings, store = catch_client
    record = client.post("/api/v1/catch-logs", headers=auth(settings), json=BASE_PAYLOAD).json()
    path = f"/api/v1/catch-logs/{record['id']}"
    assert client.patch(path, headers=auth(settings), json={field: None}).status_code == 422
    assert client.get(path, headers=auth(settings)).json() == record


def test_lost_joined_read_after_publication_never_deletes_saved_photos(catch_client, monkeypatch):
    """新增的發布後關聯查詢若失敗，仍讀回原成功，不能補償刪除已提交的照片。"""

    client, settings, store = catch_client
    original = SupabaseCatchLogsRepository.get_for_user
    reads = 0

    async def fail_first_read(repository, user_id, log_id):
        """只讓發布後第一個 GET 失敗，模擬已 COMMIT 但關聯讀取失聯。"""

        nonlocal reads
        reads += 1
        if reads == 1:
            raise DatabaseUnavailableError("Test read failed after commit.")
        return await original(repository, user_id, log_id)

    monkeypatch.setattr(SupabaseCatchLogsRepository, "get_for_user", fail_first_read)
    result = submit(client, settings)
    assert result.status_code == 201
    assert result.json()["species"]["id"] == SPECIES_ID
    assert len(store.rows) == len(store.objects) == store.upload_count == 1
    assert next(iter(store.receipts.values()))["status"] == "ready"
