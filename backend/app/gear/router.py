"""提供登入使用者管理私人釣竿、捲線器、路亞與套裝組合的 HTTP 端點。"""

from uuid import UUID

from fastapi import APIRouter, Response, status

from app.auth.dependencies import CurrentUserDependency
from app.gear.dependencies import GearServiceDependency
from app.gear.schemas import (
    GearInventoryResponse,
    GearLureCreate,
    GearLurePatch,
    GearLureRecord,
    GearReelCreate,
    GearReelPatch,
    GearReelRecord,
    GearRodCreate,
    GearRodPatch,
    GearRodRecord,
    GearSetupCreate,
    GearSetupPatch,
    GearSetupRecord,
)

router = APIRouter(prefix="/api/v1/gear", tags=["gear"])


@router.get("", response_model=GearInventoryResponse)
async def get_gear_inventory(
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
) -> GearInventoryResponse:
    """一次回傳登入使用者的釣竿、捲線器、路亞、套裝與已發布魚獲戰果統計。"""

    return await service.get_inventory(current_user.id)


# --- 釣竿（/api/v1/gear/rods）---
@router.post("/rods", response_model=GearRodRecord, status_code=status.HTTP_201_CREATED)
async def create_rod(
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
    payload: GearRodCreate,
) -> GearRodRecord:
    """建立單筆私人釣竿；柄型為必填，長度公分由資料庫自動換算。"""

    return await service.create_rod(current_user.id, payload)


@router.patch("/rods/{rod_id}", response_model=GearRodRecord)
async def update_rod(
    rod_id: UUID,
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
    payload: GearRodPatch,
) -> GearRodRecord:
    """部分更新本人釣竿資料。"""

    return await service.update_rod(current_user.id, rod_id, payload)


@router.delete("/rods/{rod_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_rod(
    rod_id: UUID,
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
) -> Response:
    """刪除本人釣竿；若仍被套裝引用回傳 409 Conflict。"""

    await service.delete_rod(current_user.id, rod_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- 捲線器（/api/v1/gear/reels）---
@router.post("/reels", response_model=GearReelRecord, status_code=status.HTTP_201_CREATED)
async def create_reel(
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
    payload: GearReelCreate,
) -> GearReelRecord:
    """建立單筆私人捲線器。"""

    return await service.create_reel(current_user.id, payload)


@router.patch("/reels/{reel_id}", response_model=GearReelRecord)
async def update_reel(
    reel_id: UUID,
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
    payload: GearReelPatch,
) -> GearReelRecord:
    """部分更新本人捲線器資料。"""

    return await service.update_reel(current_user.id, reel_id, payload)


@router.delete("/reels/{reel_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_reel(
    reel_id: UUID,
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
) -> Response:
    """刪除本人捲線器；若仍被套裝引用回傳 409 Conflict。"""

    await service.delete_reel(current_user.id, reel_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- 路亞（/api/v1/gear/lures）---
@router.post("/lures", response_model=GearLureRecord, status_code=status.HTTP_201_CREATED)
async def create_lure(
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
    payload: GearLureCreate,
) -> GearLureRecord:
    """建立單筆私人路亞，記錄選填重量（g）與長度（cm / in）。"""

    return await service.create_lure(current_user.id, payload)


@router.patch("/lures/{lure_id}", response_model=GearLureRecord)
async def update_lure(
    lure_id: UUID,
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
    payload: GearLurePatch,
) -> GearLureRecord:
    """部分更新本人路亞資料。"""

    return await service.update_lure(current_user.id, lure_id, payload)


@router.delete("/lures/{lure_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lure(
    lure_id: UUID,
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
) -> Response:
    """刪除本人路亞；引用此路亞的套裝自動將路亞槽設為空。"""

    await service.delete_lure(current_user.id, lure_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- 套裝組合（/api/v1/gear/setups）---
@router.post("/setups", response_model=GearSetupRecord, status_code=status.HTTP_201_CREATED)
async def create_gear_setup(
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
    payload: GearSetupCreate,
) -> GearSetupRecord:
    """建立私人套裝組合，強制要求本人釣竿與捲線器、路亞選配。"""

    return await service.create_setup(current_user.id, payload)


@router.patch("/setups/{setup_id}", response_model=GearSetupRecord)
async def update_gear_setup(
    setup_id: UUID,
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
    payload: GearSetupPatch,
) -> GearSetupRecord:
    """更新本人套裝名稱、零件組合或主力旗標。"""

    return await service.update_setup(current_user.id, setup_id, payload)


@router.delete("/setups/{setup_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_gear_setup(
    setup_id: UUID,
    current_user: CurrentUserDependency,
    service: GearServiceDependency,
) -> Response:
    """刪除本人套裝；關聯魚獲保留並自動解除裝備綁定。"""

    await service.delete_setup(current_user.id, setup_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
