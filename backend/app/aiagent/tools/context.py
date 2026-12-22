"""AI 代理工具執行期上下文資料模型。"""

from datetime import date
from typing import Literal, Self
from uuid import UUID
from zoneinfo import ZoneInfo

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

TAIPEI_TZ = ZoneInfo("Asia/Taipei")
Locale = Literal["zh-TW", "en"]


# =============================================================================
# 使用者畫面選定的預設釣點模型（SelectedLocation）
# 用途：保存使用者目前在前端選定的經緯度與地名，作為天氣與附近魚獲工具的預設座標。
# 串接模組：嵌入於 ToolContext；由 weather_tools.py 與 catch_log_tools.py 讀取。
# =============================================================================
class SelectedLocation(BaseModel):
    """使用者目前於介面選定的釣點座標與選填地名。"""

    model_config = ConfigDict(extra="forbid", frozen=True)

    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    name: str | None = None


# =============================================================================
# 後端注入的工具執行上下文（ToolContext）
# 用途：在單次 HTTP 請求期間傳遞已驗證的帳號 ID、語系、時間與預設地點，不存入資料庫。
# 串接模組：
#   - 建立方：未來 aiagent/router.py 或 orchestrator.py 於 JWT 驗證後建立。
#   - 消費方：registry.py（ToolExecutor.execute）與各工具 handler；模型無法讀取或修改。
# 方法與屬性職責：
#   - _default_today_from_now: 未傳入 today 時，依 Asia/Taipei 時區從 now 推算今日日期。
#   - effective_today: 回傳保證非空的台北今日日期，供工具驗證日期範圍。
# =============================================================================
class ToolContext(BaseModel):
    """工具執行時由後端強制注入的信任上下文，確保跨帳號隔離與預設地點／時間一致。"""

    model_config = ConfigDict(extra="forbid", frozen=True)

    user_id: UUID  # 登入帳號 UUID（由 JWT 驗證取得，LLM 無法讀取或竄改）
    locale: Locale = "zh-TW"  # 使用者目前介面語言（決定魚種與地名搜尋語系）
    now: AwareDatetime  # 含時區的當前時間（讓代理區分當日已過與剩餘時段）
    today: date | None = None  # 台北今日日期（省略時自動由 now 換算）
    selected_location: SelectedLocation | None = None  # 畫面目前選定的預設釣點
    selected_date: date | None = None  # 畫面目前選定的預設預報日期

    @model_validator(mode="after")
    def _default_today_from_now(self) -> Self:
        """未顯式傳入 today 時，依 Asia/Taipei 時區從 now 推算今日日期。"""

        if self.today is None:
            object.__setattr__(self, "today", self.now.astimezone(TAIPEI_TZ).date())
        return self

    @property
    def effective_today(self) -> date:
        """取得非空的台北今日日期，供工具計算預報與回溯天數邊界。"""

        assert self.today is not None
        return self.today
