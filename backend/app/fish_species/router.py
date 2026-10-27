import logging

from fastapi import APIRouter, HTTPException

from app.auth.dependencies import CurrentUserDependency
from app.db.errors import DatabaseUnavailableError
from app.fish_species.dependencies import FishSpeciesRepositoryDependency
from app.fish_species.schemas import FishSpecies

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/fish-species", tags=["fish-species"])


@router.get("", response_model=list[FishSpecies])
async def list_fish_species(
    current_user: CurrentUserDependency,
    repository: FishSpeciesRepositoryDependency,
) -> list[FishSpecies]:
    """驗證 FishSniper 登入後提供有效魚種；不接受使用者新增或任意查詢 filter。"""

    try:
        return await repository.list_active()
    except DatabaseUnavailableError as error:
        logger.warning("Fish species failed: category=database")
        raise HTTPException(503, detail="Fish species are temporarily unavailable.") from error
