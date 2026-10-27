"""官方魚種目錄與私人魚獲整合測試，保留真正 route/service/repository 邊界。"""

# Imported fixture is intentionally reused across API suites.
# ruff: noqa: F401 F811
from uuid import uuid4

import pytest

from app.catch_logs.supabase_repository import SupabaseCatchLogsRepository
from app.db.errors import DatabaseUnavailableError
from tests.api.test_catch_logs import BASE_PAYLOAD, SPECIES_ID, auth, catch_client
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
    assert client.get(path, headers=auth(settings)).json() == []
    assert client.post(path, headers=auth(settings), json={}).status_code == 405


@pytest.mark.parametrize("mode", ["failure", "invalid_response"])
def test_catalog_errors_are_not_reported_as_empty_success(catch_client, mode):
    """資料庫故障或格式錯誤回安全 503，避免假裝目錄正常但沒有魚種。"""

    client, settings, store = catch_client
    setattr(store, mode, True)
    response = client.get("/api/v1/fish-species", headers=auth(settings))
    assert response.status_code == 503
    assert response.json() == {"detail": "Fish species are temporarily unavailable."}


@pytest.mark.parametrize("include_null", [False, True])
def test_species_is_optional_on_creation_and_can_be_cleared(catch_client, include_null):
    """省略或傳 null 均可新增；PATCH 可從已選魚種清空，時間等欄位維持原值。"""

    client, settings, store = catch_client
    payload = {"caught_at": BASE_PAYLOAD["caught_at"]}
    if include_null:
        payload["species_id"] = None
    response = client.post("/api/v1/catch-logs", headers=auth(settings), json=payload)
    assert response.status_code == 201
    record = response.json()
    assert record["species_id"] is None and record["species"] is None
    assert not any(request.url.path.endswith("/fish_species") for request in store.requests)
    path = f"/api/v1/catch-logs/{record['id']}"
    selected = client.patch(path, headers=auth(settings), json={"species_id": SPECIES_ID})
    assert selected.status_code == 200
    assert selected.json()["species"]["name_en"] == "Largemouth bass"
    cleared = client.patch(path, headers=auth(settings), json={"species_id": None})
    assert cleared.status_code == 200
    assert cleared.json()["species"] is None and cleared.json()["species_id"] is None
    assert cleared.json()["caught_at"] == record["caught_at"]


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
    assert client.patch(path, headers=auth(settings), json={"species_id": None}).status_code == 200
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


def test_photo_submission_without_species_still_recovers_original_record(catch_client):
    """魚種留空不影響照片發布、去重或以原識別碼恢復結果。"""

    client, settings, store = catch_client
    sid = uuid4()
    result = submit(
        client, settings, submission_id=sid, payload={"caught_at": BASE_PAYLOAD["caught_at"]}
    )
    assert result.status_code == 201
    assert result.json()["species_id"] is None and result.json()["species"] is None
    recovered = client.post(f"/api/v1/catch-logs/submissions/{sid}/resolve", headers=auth(settings))
    assert recovered.json()["status"] == "ready"
    assert recovered.json()["log_id"] == result.json()["id"]
    assert len(store.rows) == 1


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
