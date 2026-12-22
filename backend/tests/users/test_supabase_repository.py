import asyncio
import json
from uuid import UUID

import httpx

from app.db.client import SupabaseRestClient
from app.users.supabase_repository import SupabaseUsersRepository


def test_find_or_create_google_user_uses_atomic_supabase_upsert() -> None:
    """確認 repository 以 google_sub upsert，並解析 Supabase 回傳的內部 UUID。"""

    user_id = UUID("8aef95ae-16df-4d32-99d9-730b945b34ac")

    async def handle_request(request: httpx.Request) -> httpx.Response:
        """攔截 Supabase request，驗證 headers、query 與送出的 identity payload。"""

        assert request.method == "POST"
        assert request.url.path == "/rest/v1/users"
        assert request.url.params["on_conflict"] == "google_sub"
        assert request.headers["apikey"] == "test-secret-key"
        assert request.headers["prefer"] == "resolution=merge-duplicates,return=representation"

        request_payload = json.loads(request.content)
        assert request_payload["google_sub"] == "google-account-123"
        assert request_payload["email"] == "angler@example.com"
        return httpx.Response(
            201,
            json=[
                {
                    "id": str(user_id),
                    "google_sub": "google-account-123",
                    "email": "angler@example.com",
                    "display_name": "Test Angler",
                    "avatar_url": None,
                }
            ],
        )

    client = SupabaseRestClient(
        supabase_url="https://example.supabase.co",
        secret_key="test-secret-key",
        transport=httpx.MockTransport(handle_request),
    )
    repository = SupabaseUsersRepository(client)
    user = asyncio.run(
        repository.find_or_create_google_user(
            google_sub="google-account-123",
            email="ANGLER@EXAMPLE.COM",
            display_name="Test Angler",
            avatar_url=None,
        )
    )

    assert user.id == user_id
    assert user.email == "angler@example.com"


def test_update_display_name_patches_only_target_user() -> None:
    """確認 update_display_name 只更新指定 user_id 的 display_name 與 updated_at。"""

    user_id = UUID("8aef95ae-16df-4d32-99d9-730b945b34ac")

    async def handle_request(request: httpx.Request) -> httpx.Response:
        assert request.method == "PATCH"
        assert request.url.path == "/rest/v1/users"
        assert request.url.params["id"] == f"eq.{user_id}"
        assert request.headers["prefer"] == "return=representation"

        payload = json.loads(request.content)
        assert payload["display_name"] == "Bobby-Pro"
        assert "updated_at" in payload
        assert "email" not in payload
        return httpx.Response(
            200,
            json=[
                {
                    "id": str(user_id),
                    "google_sub": "google-account-123",
                    "email": "angler@example.com",
                    "display_name": "Bobby-Pro",
                    "avatar_url": None,
                }
            ],
        )

    client = SupabaseRestClient(
        supabase_url="https://example.supabase.co",
        secret_key="test-secret-key",
        transport=httpx.MockTransport(handle_request),
    )
    repository = SupabaseUsersRepository(client)
    updated = asyncio.run(repository.update_display_name(user_id, "Bobby-Pro"))

    assert updated.id == user_id
    assert updated.display_name == "Bobby-Pro"


def test_patch_me_router_updates_and_validates_display_name() -> None:
    """確認 PATCH /api/v1/me 會驗證空白與長度限制，並回傳更新後使用者資料。"""

    from fastapi.testclient import TestClient

    from app.auth.dependencies import get_current_user
    from app.main import create_app
    from app.users.dependencies import get_users_repository
    from app.users.schemas import UserRecord

    user_id = UUID("8aef95ae-16df-4d32-99d9-730b945b34ac")
    base_user = UserRecord(
        id=user_id,
        google_sub="google-account-123",
        email="angler@example.com",
        display_name="Old Name",
        avatar_url=None,
    )

    class FakeUsersRepository:
        def __init__(self) -> None:
            self.calls: list[tuple[UUID, str]] = []

        async def update_display_name(self, target_id: UUID, display_name: str) -> UserRecord:
            self.calls.append((target_id, display_name))
            return base_user.model_copy(update={"display_name": display_name})

    fake_repo = FakeUsersRepository()
    app = create_app()
    app.dependency_overrides[get_current_user] = lambda: base_user
    app.dependency_overrides[get_users_repository] = lambda: fake_repo

    with TestClient(app) as client:
        ok_resp = client.patch("/api/v1/me", json={"display_name": "  Bobby Lin  "})
        assert ok_resp.status_code == 200
        assert ok_resp.json()["display_name"] == "Bobby Lin"
        assert fake_repo.calls == [(user_id, "Bobby Lin")]

        empty_resp = client.patch("/api/v1/me", json={"display_name": "   "})
        assert empty_resp.status_code == 422

        extra_resp = client.patch(
            "/api/v1/me",
            json={"display_name": "Bobby", "email": "hacked@example.com"},
        )
        assert extra_resp.status_code == 422
