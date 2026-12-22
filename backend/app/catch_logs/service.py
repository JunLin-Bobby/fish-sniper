import asyncio
import hashlib
import json
import logging
from datetime import datetime
from uuid import UUID, uuid4

from starlette.datastructures import UploadFile

from app.catch_logs.photo_schemas import CatchPhotoResponse, CatchSubmissionConflict
from app.catch_logs.photo_service import CatchPhotoService
from app.catch_logs.schemas import (
    CatchLogCreate,
    CatchLogPage,
    CatchLogPatch,
    CatchLogRecord,
    CatchMapPage,
    CatchMapQuery,
    GearSetupSelectionError,
)
from app.catch_logs.submission_schemas import SubmissionResult
from app.catch_logs.supabase_repository import SupabaseCatchLogsRepository
from app.db.errors import DatabaseUnavailableError
from app.fish_species.schemas import SpeciesSelectionError
from app.fish_species.supabase_repository import SupabaseFishSpeciesRepository
from app.gear.supabase_repository import SupabaseGearRepository
from app.storage.client import StorageUnavailableError

logger = logging.getLogger(__name__)


class CatchLogNotFoundError(RuntimeError):
    """不存在與不屬於目前 user 的紀錄使用同一種結果，避免洩漏紀錄存在性。"""


class CatchLogService:
    """處理一筆代表一隻魚的私人紀錄，將資料存取委派給 Supabase repository。"""

    def __init__(
        self,
        repository: SupabaseCatchLogsRepository,
        photos: CatchPhotoService,
        species: SupabaseFishSpeciesRepository,
        gear: SupabaseGearRepository | None = None,
    ) -> None:
        """注入具體 repository，service 不自行讀取連線設定或建立傳輸 client。"""

        self._repository = repository
        self._photos = photos
        self._species = species
        self._gear = gear

    async def _validate_species(self, species_id: UUID | None) -> None:
        """僅接受存在且有效的官方選項；不確定也以目錄 ID 明確表達，不能留空。"""

        if species_id is None:
            raise SpeciesSelectionError("A fish species selection is required.")
        species = await self._species.get_by_id(species_id)
        if species is None or not species.is_active:
            raise SpeciesSelectionError("Select an available fish species or Not sure.")

    async def _validate_gear_setup(self, user_id: UUID, gear_setup_id: UUID | None) -> None:
        """若魚獲指定裝備套裝，確認該套裝存在且屬於登入使用者。"""

        if gear_setup_id is None or self._gear is None:
            return
        setup = await self._gear.get_setup(user_id, gear_setup_id)
        if setup is None:
            raise GearSetupSelectionError("Selected gear setup does not belong to user.")

    async def create_with_photos(
        self,
        user_id: UUID,
        payload: CatchLogCreate,
        submission_id: UUID,
        files: list[UploadFile],
        attempt_id: UUID | None = None,
    ) -> CatchLogRecord:
        """先驗證全部內容，再建立隱藏草稿、上傳，最後以單筆 DB 交易一起發布。"""

        # 已發布的相同提交仍可重播；魚種後來停用不能把原成功變成失敗。
        receipt = await self._repository.get_submission(user_id, submission_id)
        if not receipt or receipt.get("status") != "ready":
            await self._validate_species(payload.species_id)
            await self._validate_gear_setup(user_id, payload.gear_setup_id)
        photos_service = self._photos
        prepared, hashes = await photos_service.validate_and_prepare(files)
        values = payload.model_dump(mode="json")
        fingerprint = hashlib.sha256(
            json.dumps(
                {"values": values, "photos": hashes},
                sort_keys=True,
                separators=(",", ":"),
                ensure_ascii=False,
            ).encode()
        ).hexdigest()
        log_id = uuid4()
        manifest = photos_service.build_manifest(user_id, log_id, prepared)
        claim = await self._repository.begin_submission(
            user_id,
            submission_id,
            fingerprint,
            log_id,
            values,
            manifest,
            attempt_id,
        )
        if claim.get("outcome") == "ready":
            return await self.get_for_user(user_id, UUID(claim["log_id"]))
        if claim.get("outcome") != "new":
            raise CatchSubmissionConflict(str(claim.get("outcome", "pending")))
        try:
            await photos_service.upload_all(user_id, log_id, prepared, manifest)
            return await self._repository.publish_submission(user_id, log_id)
        except (DatabaseUnavailableError, StorageUnavailableError):
            # A lost publish response may mean COMMIT succeeded. Never delete files until
            # the DB atomically confirms that this catch is still an unpublished draft.
            await self._compensate_failed_submission(user_id, log_id)
            raise

    async def submission_status(self, user_id: UUID, submission_id: UUID) -> dict[str, object]:
        """讀取登入者自己的提交收據；尚未寫入不代表請求永遠不會完成。"""

        receipt = await self._repository.get_submission(user_id, submission_id)
        return receipt or {"status": "not_found", "log_id": None}

    async def register_submission(
        self, user_id: UUID, submission_id: UUID, attempt_id: UUID, seconds: int
    ) -> dict[str, object]:
        """先登記再接收照片，重複操作只允許讀回結果，不接管另一個 attempt。"""

        return await self._repository.register_submission(
            user_id, submission_id, attempt_id, seconds
        )

    async def start_processing(
        self, user_id: UUID, submission_id: UUID, attempt_id: UUID, seconds: int
    ) -> None:
        """由 DB 設定處理期限；已過期或已被恢復流程終結時禁止開始工作。"""

        if not await self._repository.start_processing(user_id, submission_id, attempt_id, seconds):
            raise CatchSubmissionConflict("pending")

    async def resolve_submission(self, user_id: UUID, submission_id: UUID) -> SubmissionResult:
        """由 App 自動恢復結果；未知 ID 的終結也必須持久化，不能只回 not_found。"""

        return SubmissionResult.model_validate(
            await self._repository.resolve_submission(user_id, submission_id)
        )

    async def fail_attempt(
        self, user_id: UUID, submission_id: UUID, attempt_id: UUID
    ) -> SubmissionResult | None:
        """先固定終局，再有界清理；無法聯絡 DB 時交給期限恢復，不假造失敗。"""

        try:
            result = SubmissionResult.model_validate(
                await self._repository.fail_submission(user_id, submission_id, attempt_id)
            )
            if result.status == "failed" and result.log_id:
                try:
                    async with asyncio.timeout(5):
                        await self._photos.cleanup_files(result.log_id)
                        await self._repository.finish_cleanup(user_id, result.log_id)
                except (DatabaseUnavailableError, StorageUnavailableError, TimeoutError):
                    logger.warning("Catch cleanup deferred: category=provider")
            return result
        except DatabaseUnavailableError:
            logger.warning("Catch terminal state deferred: category=database")
            return None

    async def _compensate_failed_submission(self, user_id: UUID, log_id: UUID) -> None:
        """持久取消待發布草稿再清理，DB 不可用時保留 manifest 給恢復指令處理。"""

        try:
            if await self._repository.claim_cleanup(user_id, log_id):
                await self._photos.cleanup_files(log_id)
                await self._repository.finish_cleanup(user_id, log_id)
        except (DatabaseUnavailableError, StorageUnavailableError):
            logger.warning("Catch compensation deferred: category=provider")

    async def list_photos(self, user_id: UUID, log_id: UUID) -> list[CatchPhotoResponse]:
        """先驗證已發布魚獲的擁有權，再交由照片 service 產生私人連結。"""

        await self.get_for_user(user_id, log_id)
        return await self._photos.list_ready(log_id)

    async def delete_photo(self, user_id: UUID, log_id: UUID, photo_id: UUID) -> None:
        """透過 owner-scoped DB 操作刪除照片，其他帳號一律得到找不到。"""

        if not await self._photos.delete_photo(user_id, log_id, photo_id):
            raise CatchLogNotFoundError()

    async def create(self, user_id: UUID, payload: CatchLogCreate) -> CatchLogRecord:
        """只接受白名單欄位，擁有者固定由已驗證的登入身分決定。"""

        await self._validate_species(payload.species_id)
        await self._validate_gear_setup(user_id, payload.gear_setup_id)
        return await self._repository.create(user_id, payload.model_dump(mode="json"))

    async def list_for_user(self, user_id: UUID, *, limit: int, offset: int,
                            q: str = "", caught_from: datetime | None = None,
                            caught_before: datetime | None = None) -> CatchLogPage:
        """多取一筆判斷下一頁，避免額外執行全表筆數查詢。"""

        filters = {}
        if q:
            catalog = await self._species.list_searchable()
            needle = q.casefold()
            species_ids = [str(item.id) for item in catalog if any(
                needle in name.casefold() for name in
                [item.name_zh_tw, item.name_en, item.alias_zh_tw or ""]
            )]
            names = {
                "lure": "路亞 lure", "front_strike": "前打 qian-da front strike",
                "bottom": "沉底 bottom fishing", "hand_pole": "手竿 hand-pole fishing hand pole",
                "fly_fishing": "飛蠅 fly fishing", "other": "其他 other",
            }
            methods = [key for key, name in names.items() if needle in name.casefold()]
            if not species_ids and not methods:
                return CatchLogPage(items=[], limit=limit, offset=offset, has_more=False)
            filters.update(species_ids=species_ids, methods=methods)
        if caught_from:
            filters["caught_from"] = caught_from.isoformat()
        if caught_before:
            filters["caught_before"] = caught_before.isoformat()
        rows = await self._repository.list_for_user(
            user_id, limit=limit + 1, offset=offset, **filters
        )
        return CatchLogPage(
            items=rows[:limit], limit=limit, offset=offset, has_more=len(rows) > limit
        )

    async def list_map_markers(self, user_id: UUID, query: CatchMapQuery) -> CatchMapPage:
        """多取一筆判斷目前地圖視野是否有下一頁。"""

        rows = await self._repository.list_map_markers(user_id, query, limit=query.limit + 1)
        return CatchMapPage(
            items=rows[:query.limit],
            limit=query.limit,
            offset=query.offset,
            has_more=len(rows) > query.limit,
        )

    async def get_for_user(self, user_id: UUID, log_id: UUID) -> CatchLogRecord:
        """讀取自己的紀錄，沒有符合 owner 的資料時回報找不到。"""

        record = await self._repository.get_for_user(user_id, log_id)
        if record is None:
            raise CatchLogNotFoundError()
        return record

    async def update_for_user(
        self, user_id: UUID, log_id: UUID, payload: CatchLogPatch
    ) -> CatchLogRecord:
        """保留未傳入欄位，僅將明確提交的選填 null 寫入以清空資料。"""

        if "species_id" in payload.model_fields_set:
            existing = await self.get_for_user(user_id, log_id)
            if payload.species_id != existing.species_id:
                await self._validate_species(payload.species_id)
        if "gear_setup_id" in payload.model_fields_set and payload.gear_setup_id is not None:
            await self._validate_gear_setup(user_id, payload.gear_setup_id)
        record = await self._repository.update_for_user(
            user_id,
            log_id,
            payload.model_dump(mode="json", exclude_unset=True),
        )
        if record is None:
            raise CatchLogNotFoundError()
        return record

    async def delete_for_user(self, user_id: UUID, log_id: UUID) -> None:
        """先持久標記刪除並隱藏魚獲，清理檔案後才刪資料，失敗可以重試。"""

        if not await self._repository.claim_cleanup(user_id, log_id, delete=True):
            raise CatchLogNotFoundError()
        await self._photos.cleanup_files(log_id)
        await self._repository.finish_cleanup(user_id, log_id)

    async def recover_pending(self) -> dict[str, int]:
        """重跑未完成的補償與刪除；DB 鎖及期限防止清理正在正常執行的提交。"""

        await self._repository.expire_submissions()
        counts = {"cleaned": 0, "retained": 0, "errors": 0}
        for row in await self._repository.cleanup_candidates():
            user_id, log_id = UUID(row["user_id"]), UUID(row["id"])
            try:
                if await self._repository.claim_cleanup(user_id, log_id, stale=True):
                    await self._photos.cleanup_files(log_id)
                    done = await self._repository.finish_cleanup(user_id, log_id)
                    counts["cleaned" if done else "retained"] += 1
            except (DatabaseUnavailableError, StorageUnavailableError):
                logger.warning("Catch cleanup failed: category=provider")
                counts["errors"] += 1
        photo_counts = await self._photos.recover_deleting_photos()
        return {key: value + photo_counts[key] for key, value in counts.items()}
