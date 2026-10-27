import logging
from typing import Annotated

from fastapi import Depends, HTTPException

from app.core.config import Settings, get_settings
from app.db.client import create_supabase_rest_client
from app.db.errors import DatabaseConfigurationError
from app.fish_species.supabase_repository import SupabaseFishSpeciesRepository

logger = logging.getLogger(__name__)


def get_fish_species_repository(
    settings: Annotated[Settings, Depends(get_settings)],
) -> SupabaseFishSpeciesRepository:
    """建立目錄自己的具體 repository，設定錯誤只回安全的服務不可用訊息。"""

    try:
        return SupabaseFishSpeciesRepository(create_supabase_rest_client(settings))
    except DatabaseConfigurationError as error:
        logger.warning("Fish species failed: category=configuration")
        raise HTTPException(503, detail="Fish species are temporarily unavailable.") from error


FishSpeciesRepositoryDependency = Annotated[
    SupabaseFishSpeciesRepository, Depends(get_fish_species_repository)
]
