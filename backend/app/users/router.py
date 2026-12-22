from fastapi import APIRouter, HTTPException, status

from app.auth.dependencies import CurrentUserDependency
from app.db.errors import DatabaseUnavailableError
from app.users.dependencies import UsersRepositoryDependency
from app.users.schemas import CurrentUserResponse, UpdateCurrentUserRequest

router = APIRouter(prefix="/api/v1", tags=["users"])


@router.get("/me", response_model=CurrentUserResponse)
def get_current_user_profile(current_user: CurrentUserDependency) -> CurrentUserResponse:
    """回傳 Bearer token 所代表的 FishSniper 使用者基本資料。"""

    return CurrentUserResponse(
        id=current_user.id,
        email=current_user.email,
        display_name=current_user.display_name,
        avatar_url=current_user.avatar_url,
    )


@router.patch("/me", response_model=CurrentUserResponse)
async def update_current_user_profile(
    payload: UpdateCurrentUserRequest,
    current_user: CurrentUserDependency,
    users_repository: UsersRepositoryDependency,
) -> CurrentUserResponse:
    """更新目前登入使用者的顯示名稱。"""

    try:
        updated_user = await users_repository.update_display_name(
            current_user.id,
            payload.display_name,
        )
    except DatabaseUnavailableError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="User profile could not be updated.",
        ) from error

    return CurrentUserResponse(
        id=updated_user.id,
        email=updated_user.email,
        display_name=updated_user.display_name,
        avatar_url=updated_user.avatar_url,
    )
