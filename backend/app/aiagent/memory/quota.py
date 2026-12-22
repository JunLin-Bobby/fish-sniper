"""AI 代理短時限流（記憶體 RPM）與每日額度守門（Supabase RPD）。"""

from __future__ import annotations

import math
from collections import deque
from collections.abc import Callable
from datetime import date, datetime, time, timedelta
from time import monotonic
from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.aiagent.memory.supabase_repository import AiUsageRepositoryProtocol, DailyUsageRecord
from app.aiagent.tools.context import TAIPEI_TZ

# =============================================================================
# 限流與每日額度預設常數（對應 08-d-memory.md，可由 core/config.py 覆寫）
# =============================================================================
DEFAULT_RPM_LIMIT = 60
DEFAULT_RPD_LIMIT = 100
RPM_WINDOW_SECONDS = 60.0

QuotaErrorCode = Literal["rate_limited", "quota_exceeded"]


# =============================================================================
# 額度快照模型（QuotaSnapshot）與超額例外（QuotaExceededError）
# 用途：向前端回報當日剩餘次數與重置時間，並在超額時讓路由層統一轉成 HTTP 429。
# 串接模組：
#   - 產出方：本檔案的 AiQuotaGuard。
#   - 消費方：未來 router.py（回傳 HTTP 429 或塞入 GET /messages 與 SSE done 事件）。
# 元件職責：
#   - QuotaSnapshot: 承載 used、limit、remaining 與台北隔日 00:00 的 resets_at。
#   - QuotaExceededError: 攜帶錯誤碼（rate_limited／quota_exceeded）、等待秒數與額度快照。
# =============================================================================
class QuotaSnapshot(BaseModel):
    """對前端呈現的帳號每日額度摘要。"""

    model_config = ConfigDict(extra="forbid")

    used: int = Field(ge=0)
    limit: int = Field(ge=1)
    remaining: int = Field(ge=0)
    resets_at: AwareDatetime


class QuotaExceededError(RuntimeError):
    """請求觸發每分鐘限流或每日總額度上限時拋出的受控例外。"""

    def __init__(
        self,
        code: QuotaErrorCode,
        *,
        retry_after_seconds: int,
        quota: QuotaSnapshot | None = None,
    ) -> None:
        """保存錯誤分類、建議重試秒數與選填的當日額度快照。"""

        super().__init__(f"AI quota exceeded: {code}")
        self.code = code
        self.retry_after_seconds = retry_after_seconds
        self.quota = quota


# =============================================================================
# InMemoryRpmLimiter：單一後端程序記憶體內的每分鐘滑動視窗限流器
# 用途：不依賴 Redis，在進程記憶體內快速擋下單帳號短時間連點濫用。
# 串接模組：
#   - 生命週期：於未來 aiagent/dependencies.py 建立單一進程共用實例（同 MemoryForecastCache）。
#   - 呼叫方：下方 AiQuotaGuard.check_and_reserve()。
# 方法職責：
#   - __init__: 設定每分鐘上限、滑動視窗秒數與可注入測試的單調時鐘函式。
#   - check_and_record: 清除過期時間戳；未超限則記錄本次呼叫回傳 None，超限則回傳須等待秒數。
# =============================================================================
class InMemoryRpmLimiter:
    """以每帳號滑動時間戳佇列實作的輕量 RPM 限流器。"""

    def __init__(
        self,
        *,
        max_requests: int = DEFAULT_RPM_LIMIT,
        window_seconds: float = RPM_WINDOW_SECONDS,
        clock: Callable[[], float] = monotonic,
    ) -> None:
        """初始化上限設定與每個帳號對應的時間戳佇列字典。"""

        self._max_requests = max(1, max_requests)
        self._window_seconds = window_seconds
        self._clock = clock
        self._buckets: dict[UUID, deque[float]] = {}

    def check_and_record(self, user_id: UUID) -> int | None:
        """檢查是否超過每分鐘次數；通過回傳 None，超限回傳距離下次可用的秒數。"""

        now = self._clock()
        cutoff = now - self._window_seconds
        bucket = self._buckets.setdefault(user_id, deque())
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self._max_requests:
            wait = bucket[0] + self._window_seconds - now
            return max(1, math.ceil(wait))

        bucket.append(now)
        return None


# =============================================================================
# AiQuotaGuard：結合記憶體 RPM 與 Supabase RPD 的入口額度守門
# 用途：在進入 AgentOrchestrator 之前先完成雙層額度驗證，防止超額請求消耗模型 Token。
# 串接模組：
#   - 呼叫方：未來 router.py（進門檢查）與 orchestrator.py（完成後回寫 Token）。
#   - 依賴方：InMemoryRpmLimiter、supabase_repository.py（AiUsageRepositoryProtocol）。
# 方法職責：
#   - get_snapshot: 純讀取當日額度快照（不扣次數），供 GET /messages 與 GET /daily-brief 使用。
#   - check_and_reserve: 依序檢查 RPM 與原子預佔每日 RPD；任一超限即拋出 QuotaExceededError。
#   - record_tokens: 代理迴圈結束後，將累積的 input／output tokens 寫入 ai_usage_daily。
# =============================================================================
class AiQuotaGuard:
    """整合短時記憶體限流與資料庫每日額度的統一入口守門服務。"""

    def __init__(
        self,
        *,
        rpm_limiter: InMemoryRpmLimiter,
        usage_repository: AiUsageRepositoryProtocol,
        daily_limit: int = DEFAULT_RPD_LIMIT,
        now_provider: Callable[[], datetime] | None = None,
    ) -> None:
        """注入記憶體限流器、每日用量儲存層、每日請求上限與可替換時鐘。"""

        self._rpm_limiter = rpm_limiter
        self._usage_repository = usage_repository
        self._daily_limit = max(1, daily_limit)
        self._now_provider = now_provider or (lambda: datetime.now(TAIPEI_TZ))

    async def get_snapshot(self, user_id: UUID, usage_date: date) -> QuotaSnapshot:
        """讀取指定帳號當日已用與剩餘次數，不扣除任何額度。"""

        usage = await self._usage_repository.get_daily_usage(user_id, usage_date)
        return self._to_snapshot(usage, usage_date)

    async def check_and_reserve(self, user_id: UUID, usage_date: date) -> QuotaSnapshot:
        """驗證 RPM 並原子預佔 1 次每日額度；超額時拋出 QuotaExceededError。"""

        retry_after = self._rpm_limiter.check_and_record(user_id)
        if retry_after is not None:
            raise QuotaExceededError("rate_limited", retry_after_seconds=retry_after)

        reserved = await self._usage_repository.reserve_daily_quota(
            user_id,
            usage_date,
            daily_limit=self._daily_limit,
        )
        if reserved is None:
            resets_at = _next_taipei_midnight(usage_date)
            seconds = max(1, math.ceil((resets_at - self._now_provider()).total_seconds()))
            snapshot = QuotaSnapshot(
                used=self._daily_limit,
                limit=self._daily_limit,
                remaining=0,
                resets_at=resets_at,
            )
            raise QuotaExceededError(
                "quota_exceeded",
                retry_after_seconds=seconds,
                quota=snapshot,
            )
        return self._to_snapshot(reserved, usage_date)

    async def record_tokens(
        self,
        user_id: UUID,
        usage_date: date,
        *,
        input_tokens: int,
        output_tokens: int,
    ) -> None:
        """將本次模型往返累加的 Token 用量寫回當日統計。"""

        if input_tokens <= 0 and output_tokens <= 0:
            return
        await self._usage_repository.record_token_usage(
            user_id,
            usage_date,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
        )

    def _to_snapshot(self, usage: DailyUsageRecord, usage_date: date) -> QuotaSnapshot:
        """將每日使用量紀錄轉為對前端呈現的 QuotaSnapshot。"""

        used = max(0, usage.request_count)
        return QuotaSnapshot(
            used=used,
            limit=self._daily_limit,
            remaining=max(0, self._daily_limit - used),
            resets_at=_next_taipei_midnight(usage_date),
        )


def _next_taipei_midnight(usage_date: date) -> datetime:
    """回傳指定台北日期隔日 00:00 的含時區時間作為額度重置時間。"""

    return datetime.combine(usage_date + timedelta(days=1), time.min, tzinfo=TAIPEI_TZ)
