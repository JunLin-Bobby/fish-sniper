from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class FishSpecies(BaseModel):
    """魚種的穩定身分與顯示名稱；別名只協助搜尋，不是另一種魚。"""

    model_config = ConfigDict(extra="ignore")

    id: UUID
    name_zh_tw: str = Field(min_length=1)
    name_en: str = Field(min_length=1)
    alias_zh_tw: str | None = None
    is_active: bool
    is_unknown: bool = False


class SpeciesSelectionError(ValueError):
    """指定的魚種不存在或已停用，使用者需重新選擇有效項目。"""
