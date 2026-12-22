"""定義釣竿、捲線器、路亞三張獨立表與套裝組合的 Pydantic 模型與領域例外。"""

from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator, model_validator

RodType = Literal["spinning", "casting"]
RodPower = Literal[
    "XUL", "UL", "UL+", "L", "L+", "ML", "ML+", "M", "M+", "MH", "MH+", "H", "XH", "XXH"
]
LureLengthUnit = Literal["cm", "in"]
GearWeightG = Annotated[float, Field(ge=0.1, le=999, allow_inf_nan=False)]
LureLengthValue = Annotated[float, Field(gt=0, le=999, allow_inf_nan=False)]


def compute_rod_length_cm(feet: int | None, inches: int | None) -> int | None:
    """依呎與寸計算四捨五入整數公分；未提供呎時回傳 None。"""

    if feet is None:
        return None
    return round((feet * 12 + (inches or 0)) * 2.54)


# =============================================================================
# 領域例外：由 GearService 拋出，由 gear/dependencies.py 轉成明確 HTTP 回應
# - GearNotFoundError: 資源不存在或不屬於登入使用者（統一回 404）
# - GearValidationError: 規格區間、單位配對或套裝參照擁有權不合法（統一回 422）
# - GearItemInUseError: 釣竿或捲線器仍被套裝使用，拒絕刪除（統一回 409）
# =============================================================================
class GearNotFoundError(RuntimeError):
    """裝備單品或套裝不存在或不屬於目前使用者。"""


class GearValidationError(ValueError):
    """裝備欄位規則或套裝參照不合法。"""


class GearItemInUseError(RuntimeError):
    """釣竿或捲線器仍被一個以上套裝使用，不可直接刪除。"""

    def __init__(self, setup_names: list[str]) -> None:
        """保存仍引用該單品的套裝名稱清單供前端提示使用者。"""

        super().__init__("Gear item is still used by one or more setups.")
        self.setup_names = setup_names


# =============================================================================
# 共用摘要與嵌入參考模型：供裝備套裝卡與魚獲紀錄回應使用
# - GearTopSpecies: 雙語代表魚種名稱（對齊 fish_species 語系欄位）
# - GearRodRef / GearReelRef / GearLureRef: 內嵌於套裝卡的單品精簡資料
# - GearSetupSummary: 內嵌於魚獲列表與詳情的套裝精簡摘要
# =============================================================================
class GearTopSpecies(BaseModel):
    """裝備最常釣獲的魚種雙語名稱。"""

    model_config = ConfigDict(extra="ignore")

    name_zh_tw: str = Field(min_length=1)
    name_en: str = Field(min_length=1)


class GearRodRef(BaseModel):
    """內嵌於套裝回應的釣竿精簡資料。"""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    id: UUID
    name: str
    brand: str | None = None
    rod_type: RodType
    lure_weight_min_g: float | None = None
    lure_weight_max_g: float | None = None
    length_feet: int | None = None
    length_inches: int | None = None
    length_cm: int | None = None
    power: RodPower | None = None


class GearReelRef(BaseModel):
    """內嵌於套裝回應的捲線器精簡資料。"""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    id: UUID
    name: str
    brand: str | None = None
    spec: str | None = None


class GearLureRef(BaseModel):
    """內嵌於套裝回應的路亞精簡資料。"""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    id: UUID
    name: str
    brand: str | None = None
    weight_g: float | None = None
    length_value: float | None = None
    length_unit: LureLengthUnit | None = None


class GearSetupSummary(BaseModel):
    """內嵌於魚獲紀錄回應的套裝精簡摘要。"""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    id: UUID
    name: str
    rod_name: str
    reel_name: str
    lure_name: str | None = None


# =============================================================================
# 釣竿模型（gear_rods）：供 /api/v1/gear/rods 使用
# - GearRodCreate: rod_type 必填；可拋投克重、呎寸長度與 power 選填；不接受 length_cm
# - GearRodPatch: 部分更新；拒絕清空 name 或 rod_type
# - GearRodRecord: 完整釣竿資料（含資料庫計算之 length_cm）與實戰統計
# =============================================================================
class GearRodCreate(BaseModel):
    """建立釣竿輸入規格；柄型必填，其餘規格皆為選填。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=80)
    brand: str | None = Field(default=None, max_length=60)
    rod_type: RodType
    lure_weight_min_g: GearWeightG | None = None
    lure_weight_max_g: GearWeightG | None = None
    length_feet: int | None = Field(default=None, ge=1, le=30)
    length_inches: int | None = Field(default=None, ge=0, le=11)
    power: RodPower | None = None

    @field_validator("brand")
    @classmethod
    def normalize_brand(cls, value: str | None) -> str | None:
        """將空白品牌統一轉成 None。"""

        return value or None

    @model_validator(mode="after")
    def validate_rod_specs(self) -> Self:
        """檢查克重下限不大於上限，且寸不可在缺少呎時單獨填寫。"""

        if (
            self.lure_weight_min_g is not None
            and self.lure_weight_max_g is not None
            and self.lure_weight_min_g > self.lure_weight_max_g
        ):
            raise ValueError("lure_weight_min_g cannot exceed lure_weight_max_g.")
        if self.length_feet is None and self.length_inches is not None:
            raise ValueError("length_feet is required when length_inches is provided.")
        if self.length_feet is not None and self.length_inches is None:
            self.length_inches = 0
        return self


class GearRodPatch(BaseModel):
    """更新釣竿輸入規格；保留未傳與 null 的差別，不允許清空必填欄位。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=80)
    brand: str | None = Field(default=None, max_length=60)
    rod_type: RodType | None = None
    lure_weight_min_g: GearWeightG | None = None
    lure_weight_max_g: GearWeightG | None = None
    length_feet: int | None = Field(default=None, ge=1, le=30)
    length_inches: int | None = Field(default=None, ge=0, le=11)
    power: RodPower | None = None

    @field_validator("brand")
    @classmethod
    def normalize_brand(cls, value: str | None) -> str | None:
        """將空白品牌統一轉成 None。"""

        return value or None

    @model_validator(mode="after")
    def validate_patch(self) -> Self:
        """拒絕空修改與清空必填 name 或 rod_type。"""

        if not self.model_fields_set:
            raise ValueError("At least one field must be supplied.")
        for field in ("name", "rod_type"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null.")
        return self


class GearRodRecord(GearRodRef):
    """單筆釣竿紀錄與實戰彙整統計。"""

    user_id: UUID
    created_at: AwareDatetime
    updated_at: AwareDatetime
    catch_count: int = 0
    top_species: GearTopSpecies | None = None


# =============================================================================
# 捲線器模型（gear_reels）：供 /api/v1/gear/reels 使用
# - GearReelCreate / GearReelPatch / GearReelRecord
# =============================================================================
class GearReelCreate(BaseModel):
    """建立捲線器輸入規格。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=80)
    brand: str | None = Field(default=None, max_length=60)
    spec: str | None = Field(default=None, max_length=120)

    @field_validator("brand", "spec")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        """將空字串統一轉成 None。"""

        return value or None


class GearReelPatch(BaseModel):
    """更新捲線器輸入規格。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=80)
    brand: str | None = Field(default=None, max_length=60)
    spec: str | None = Field(default=None, max_length=120)

    @field_validator("brand", "spec")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        """將空字串統一轉成 None。"""

        return value or None

    @model_validator(mode="after")
    def validate_patch(self) -> Self:
        """拒絕空修改與清空必填 name。"""

        if not self.model_fields_set:
            raise ValueError("At least one field must be supplied.")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("name cannot be null.")
        return self


class GearReelRecord(GearReelRef):
    """單筆捲線器紀錄與實戰彙整統計。"""

    user_id: UUID
    created_at: AwareDatetime
    updated_at: AwareDatetime
    catch_count: int = 0
    top_species: GearTopSpecies | None = None


# =============================================================================
# 路亞模型（gear_lures）：供 /api/v1/gear/lures 使用
# - GearLureCreate: 重量（g）與長度（cm / in）選填，保留原單位不強制換算
# - GearLurePatch: 部分更新；允許以 null 清空重量或長度
# - GearLureRecord: 單筆路亞紀錄與實戰彙整統計
# =============================================================================
class GearLureCreate(BaseModel):
    """建立路亞輸入規格；重量與長度皆為選填。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=80)
    brand: str | None = Field(default=None, max_length=60)
    weight_g: GearWeightG | None = None
    length_value: LureLengthValue | None = None
    length_unit: LureLengthUnit | None = None

    @field_validator("brand")
    @classmethod
    def normalize_brand(cls, value: str | None) -> str | None:
        """將空白品牌統一轉成 None。"""

        return value or None

    @model_validator(mode="after")
    def validate_length_pair(self) -> Self:
        """未填長度數值時清空單位；有填長度數值時必指定 cm 或 in。"""

        if self.length_value is None:
            self.length_unit = None
        elif self.length_unit is None:
            raise ValueError("length_unit is required when length_value is provided.")
        return self


class GearLurePatch(BaseModel):
    """更新路亞輸入規格。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=80)
    brand: str | None = Field(default=None, max_length=60)
    weight_g: GearWeightG | None = None
    length_value: LureLengthValue | None = None
    length_unit: LureLengthUnit | None = None

    @field_validator("brand")
    @classmethod
    def normalize_brand(cls, value: str | None) -> str | None:
        """將空白品牌統一轉成 None。"""

        return value or None

    @model_validator(mode="after")
    def validate_patch(self) -> Self:
        """拒絕空修改與清空必填 name。"""

        if not self.model_fields_set:
            raise ValueError("At least one field must be supplied.")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("name cannot be null.")
        return self


class GearLureRecord(GearLureRef):
    """單筆路亞紀錄與實戰彙整統計。"""

    user_id: UUID
    created_at: AwareDatetime
    updated_at: AwareDatetime
    catch_count: int = 0
    top_species: GearTopSpecies | None = None


# =============================================================================
# 套裝組合與裝備工作台快照模型：供 /api/v1/gear 與 /api/v1/gear/setups 使用
# - GearSetupCreate / GearSetupPatch / GearSetupRecord
# - GearItemGroups / GearInventoryResponse
# =============================================================================
class GearSetupCreate(BaseModel):
    """建立私人裝備套裝；每個套裝至少必須指定釣竿與捲線器。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=60)
    rod_id: UUID
    reel_id: UUID
    lure_id: UUID | None = None
    is_primary: bool = False


class GearSetupPatch(BaseModel):
    """更新私人裝備套裝；必填欄位不可傳 null，lure_id 可傳 null 解除綁定。"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=60)
    rod_id: UUID | None = None
    reel_id: UUID | None = None
    lure_id: UUID | None = None
    is_primary: bool | None = None

    @model_validator(mode="after")
    def validate_patch(self) -> Self:
        """拒絕空修改與清空必填的套裝名稱、釣竿、捲線器或主力旗標。"""

        if not self.model_fields_set:
            raise ValueError("At least one field must be supplied.")
        for field in ("name", "rod_id", "reel_id", "is_primary"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null.")
        return self


class GearSetupRecord(BaseModel):
    """單筆私人裝備套裝，含內嵌三類單品與實戰彙整統計。"""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    id: UUID
    user_id: UUID
    name: str
    rod_id: UUID
    reel_id: UUID
    lure_id: UUID | None = None
    is_primary: bool = False
    created_at: AwareDatetime
    updated_at: AwareDatetime
    rod: GearRodRef | None = None
    reel: GearReelRef | None = None
    lure: GearLureRef | None = None
    catch_count: int = 0
    top_species: GearTopSpecies | None = None


class GearItemGroups(BaseModel):
    """依三張裝備表分組的私人單品清單。"""

    rods: list[GearRodRecord]
    reels: list[GearReelRecord]
    lures: list[GearLureRecord]


class GearInventoryResponse(BaseModel):
    """GET /api/v1/gear 回傳的裝備工作台完整快照。"""

    items: GearItemGroups
    setups: list[GearSetupRecord]
