"""組裝裝備模組依賴並於 API 邊界轉換領域與資料庫錯誤。"""

import logging
from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, HTTPException, status

from app.core.config import Settings, get_settings
from app.db.client import create_supabase_rest_client
from app.db.errors import (
    DatabaseConfigurationError,
    DatabaseConstraintError,
    DatabaseUnavailableError,
)
from app.gear.schemas import GearItemInUseError, GearNotFoundError, GearValidationError
from app.gear.service import GearService
from app.gear.supabase_repository import SupabaseGearRepository

logger = logging.getLogger(__name__)


# =============================================================================
# 依賴注入組裝：get_gear_repository / get_gear_service
# 職責：
# - get_gear_repository: 建立 SupabaseGearRepository 並隱藏資料庫設定細節
# - get_gear_service: 提供 GearService 並統一轉換 404 / 409 / 422 / 503 錯誤
# =============================================================================
def get_gear_repository(
    settings: Annotated[Settings, Depends(get_settings)],
) -> SupabaseGearRepository:
    """依目前設定建立裝備 repository，缺少資料庫設定時回傳 503。"""

    try:
        return SupabaseGearRepository(create_supabase_rest_client(settings))
    except DatabaseConfigurationError as error:
        logger.warning("Gear database failed: category=configuration")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gear is temporarily unavailable.",
        ) from error


def get_gear_service(
    repository: Annotated[SupabaseGearRepository, Depends(get_gear_repository)],
) -> Iterator[GearService]:
    """提供 GearService，於端點邊界轉換領域例外與 PostgreSQL 約束錯誤。"""

    try:
        yield GearService(repository)
    except GearNotFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Gear record not found.",
        ) from error
    except GearValidationError as error:
        raise HTTPException(
            status_code=422,
            detail={"code": "invalid_gear_reference", "message": str(error)},
        ) from error
    except GearItemInUseError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "gear_item_in_use", "setup_names": error.setup_names},
        ) from error
    except DatabaseConstraintError as error:
        if error.constraint_message in (
            "gear_setups_invalid_item_reference",
            "gear_rods_lure_weight_range_check",
            "gear_rods_length_pair_check",
            "gear_lures_length_unit_pair_check",
        ):
            raise HTTPException(
                status_code=422,
                detail={"code": "invalid_gear_reference"},
            ) from error
        if "gear_setups_rod_id_fkey" in error.constraint_message or (
            "gear_setups_reel_id_fkey" in error.constraint_message
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"code": "gear_item_in_use", "setup_names": []},
            ) from error
        logger.warning("Gear request failed: category=database_constraint")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gear is temporarily unavailable.",
        ) from error
    except DatabaseUnavailableError as error:
        logger.warning("Gear request failed: category=database")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gear is temporarily unavailable.",
        ) from error


GearRepositoryDependency = Annotated[SupabaseGearRepository, Depends(get_gear_repository)]
GearServiceDependency = Annotated[GearService, Depends(get_gear_service)]
