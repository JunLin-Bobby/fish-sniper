"""AI 代理記憶、當日建議快取與每日使用量的 Supabase 資料存取層。"""

from __future__ import annotations

from datetime import date
from typing import Any, Literal, Protocol, TypeVar
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, ValidationError

from app.aiagent.tools.registry import ToolUiTrace
from app.db.client import SupabaseRestClient
from app.db.errors import DatabaseUnavailableError

# =============================================================================
# 固定查詢欄位常數（對應 Supabase 資料表欄位，避免拼接動態欄位）
# =============================================================================
AI_MESSAGE_COLUMNS = "id,user_id,role,content,trace_summary,created_at"
DAILY_BRIEF_COLUMNS = (
    "user_id,location_key,forecast_date,locale,content,trace_summary,"
    "catch_logs_fingerprint,created_at,expires_at"
)
USAGE_DAILY_COLUMNS = "user_id,usage_date,request_count,input_tokens,output_tokens,updated_at"

MessageRole = Literal["user", "assistant"]
RowModel = TypeVar("RowModel", bound=BaseModel)


# =============================================================================
# 持久化資料模型（AiMessageRecord、AiMessagePage、DailyBriefCacheRecord、DailyUsageRecord）
# 用途：驗證與承載來自 Supabase 三張 AI 資料表的查詢與寫入結果。
# 串接模組：
#   - 產出方：SupabaseAiRepository（解析 PostgREST 與 RPC 回傳列）。
#   - 消費方：memory.py（組裝 Working Memory 與比對快取）、quota.py（計算每日額度）。
# 模型職責：
#   - AiMessageRecord: 對應 ai_messages 單筆對話列（含精簡 ToolUiTrace 清單）。
#   - AiMessagePage: 對應前端向上分頁查詢的對話列表與 has_more 旗標。
#   - DailyBriefCacheRecord: 對應 ai_daily_brief_cache 單筆快取與魚獲版本指紋。
#   - DailyUsageRecord: 對應 ai_usage_daily 單帳號單日的請求次數與 Token 累計。
# =============================================================================
class AiMessageRecord(BaseModel):
    """單筆已儲存的 AI 對話紀錄（只保存 user 與 assistant，不存工具原始 JSON）。"""

    model_config = ConfigDict(extra="ignore")

    id: UUID
    user_id: UUID
    role: MessageRole
    content: str
    trace_summary: list[ToolUiTrace] = Field(default_factory=list)
    created_at: AwareDatetime


class AiMessagePage(BaseModel):
    """前端分頁讀取單一對話視窗的回傳結構（items 依時間由舊到新排序）。"""

    model_config = ConfigDict(extra="forbid")

    items: list[AiMessageRecord]
    has_more: bool


class DailyBriefCacheRecord(BaseModel):
    """單筆首頁當日建議快取，包含到期時間與產生當下的魚獲版本指紋。"""

    model_config = ConfigDict(extra="ignore")

    user_id: UUID
    location_key: str = Field(min_length=1)
    forecast_date: date
    locale: Literal["zh-TW", "en"]
    content: str
    trace_summary: list[ToolUiTrace] = Field(default_factory=list)
    catch_logs_fingerprint: str = Field(min_length=1)
    created_at: AwareDatetime
    expires_at: AwareDatetime


class DailyUsageRecord(BaseModel):
    """單帳號於單一台北日期的 AI 呼叫次數與 Token 用量紀錄。"""

    model_config = ConfigDict(extra="ignore")

    user_id: UUID
    usage_date: date
    request_count: int = Field(default=0, ge=0)
    input_tokens: int = Field(default=0, ge=0)
    output_tokens: int = Field(default=0, ge=0)
    updated_at: AwareDatetime | None = None


# =============================================================================
# 記憶與使用量儲存協定（AiMemoryRepositoryProtocol、AiUsageRepositoryProtocol）
# 用途：讓 memory.py 與 quota.py 依賴抽象方法而非實作類別，方便離線單元測試替換。
# 串接模組：
#   - 正式實作：本檔案下方的 SupabaseAiRepository。
#   - 依賴方：memory.py 使用 AiMemoryRepositoryProtocol；quota.py 使用 AiUsageRepositoryProtocol。
# 方法職責：
#   - AiMemoryRepositoryProtocol: 讀寫對話紀錄、讀寫當日建議快取、計算魚獲版本指紋。
#   - AiUsageRepositoryProtocol: 讀取當日用量、原子預佔每日額度與累加 Token 用量。
# =============================================================================
class AiMemoryRepositoryProtocol(Protocol):
    """宣告 memory.py 需要的對話、快取與魚獲指紋資料存取介面。"""

    async def list_messages(
        self,
        user_id: UUID,
        *,
        limit: int,
        before_id: UUID | None = None,
    ) -> AiMessagePage:
        """依游標分頁讀取該帳號的歷史對話供前端顯示。"""
        ...

    async def list_recent_messages(
        self,
        user_id: UUID,
        *,
        limit: int,
    ) -> list[AiMessageRecord]:
        """讀取最新 N 則對話並依時間由舊到新排序，供 Working Memory 裁剪使用。"""
        ...

    async def append_chat_turn(
        self,
        user_id: UUID,
        *,
        user_content: str,
        assistant_content: str,
        trace_summary: list[ToolUiTrace],
    ) -> tuple[AiMessageRecord, AiMessageRecord]:
        """在整輪推論成功後一次寫入本輪 user 與 assistant 兩則訊息。"""
        ...

    async def clear_messages(self, user_id: UUID) -> None:
        """刪除該帳號在 ai_messages 的全部紀錄，不影響每日額度與魚獲資料。"""
        ...

    async def get_daily_brief_cache(
        self,
        user_id: UUID,
        *,
        location_key: str,
        forecast_date: date,
        locale: Literal["zh-TW", "en"],
    ) -> DailyBriefCacheRecord | None:
        """依複合主鍵讀取單筆當日建議快取，不存在時回傳 None。"""
        ...

    async def upsert_daily_brief_cache(
        self,
        record: DailyBriefCacheRecord,
    ) -> DailyBriefCacheRecord:
        """新增或覆寫同一地點、日期與語系的當日建議快取。"""
        ...

    async def get_catch_logs_fingerprint(self, user_id: UUID) -> str:
        """唯讀查詢該帳號已發布魚獲的筆數與最新更新時間，組成版本指紋。"""
        ...


class AiUsageRepositoryProtocol(Protocol):
    """宣告 quota.py 需要的每日額度查詢與原子扣減介面。"""

    async def get_daily_usage(self, user_id: UUID, usage_date: date) -> DailyUsageRecord:
        """查詢指定帳號於指定台北日期的已用次數與 Token 統計。"""
        ...

    async def reserve_daily_quota(
        self,
        user_id: UUID,
        usage_date: date,
        *,
        daily_limit: int,
    ) -> DailyUsageRecord | None:
        """透過資料庫 RPC 原子檢查並預佔 1 次每日額度；已達上限時回傳 None。"""
        ...

    async def record_token_usage(
        self,
        user_id: UUID,
        usage_date: date,
        *,
        input_tokens: int,
        output_tokens: int,
    ) -> None:
        """將本次代理迴圈累積的 Token 用量加回當日統計列。"""
        ...


# =============================================================================
# SupabaseAiRepository：以 SupabaseRestClient 操作三張 AI 資料表與 RPC
# 用途：執行所有含 user_id 隔離條件的 PostgREST 與 RPC 請求，不含業務裁剪或快取失效判斷。
# 串接模組：
#   - 依賴方：db/client.py（SupabaseRestClient）、db/errors.py（DatabaseUnavailableError）。
#   - 呼叫方：memory.py（AiMemoryService）、quota.py（AiQuotaGuard）。
# 方法職責：
#   - list_messages / list_recent_messages / append_chat_turn / clear_messages: 維護 ai_messages。
#   - get_daily_brief_cache / upsert_daily_brief_cache: 維護 ai_daily_brief_cache。
#   - get_catch_logs_fingerprint: 唯讀計算 catch_logs 指紋（不讓 catch_logs 反向依賴 aiagent）。
#   - get_daily_usage / reserve_daily_quota / record_token_usage: 維護 ai_usage_daily 額度與用量。
# =============================================================================
class SupabaseAiRepository:
    """透過既有 SupabaseRestClient 存取 AI 對話、當日建議快取與每日用量表。"""

    def __init__(self, client: SupabaseRestClient) -> None:
        """注入共用的 SupabaseRestClient 實例。"""

        self._client = client

    @staticmethod
    def _parse_rows(rows: Any, model: type[RowModel], *, entity: str) -> list[RowModel]:
        """驗證 PostgREST 回傳的列清單並轉換為對應 Pydantic 模型。"""

        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise DatabaseUnavailableError(f"Supabase returned invalid {entity} rows.")
        try:
            return [model.model_validate(row) for row in rows]
        except ValidationError as exc:
            raise DatabaseUnavailableError(f"Supabase returned invalid {entity} data.") from exc

    async def list_messages(
        self,
        user_id: UUID,
        *,
        limit: int,
        before_id: UUID | None = None,
    ) -> AiMessagePage:
        """依游標分頁讀取該帳號的對話紀錄供前端向上捲動載入。"""

        params: dict[str, str] = {
            "user_id": f"eq.{user_id}",
            "select": AI_MESSAGE_COLUMNS,
            "order": "created_at.desc,id.desc",
            "limit": str(limit + 1),
        }
        if before_id is not None:
            anchor_rows = self._parse_rows(
                await self._client.request(
                    "GET",
                    "ai_messages",
                    params={
                        "user_id": f"eq.{user_id}",
                        "id": f"eq.{before_id}",
                        "select": AI_MESSAGE_COLUMNS,
                        "limit": "1",
                    },
                ),
                AiMessageRecord,
                entity="ai_messages",
            )
            if not anchor_rows:
                return AiMessagePage(items=[], has_more=False)
            anchor = anchor_rows[0]
            anchor_ts = anchor.created_at.isoformat()
            params["or"] = (
                f"(created_at.lt.{anchor_ts},"
                f"and(created_at.eq.{anchor_ts},id.lt.{anchor.id}))"
            )

        rows = self._parse_rows(
            await self._client.request("GET", "ai_messages", params=params),
            AiMessageRecord,
            entity="ai_messages",
        )
        has_more = len(rows) > limit
        ordered = list(reversed(rows[:limit]))
        return AiMessagePage(items=ordered, has_more=has_more)

    async def list_recent_messages(
        self,
        user_id: UUID,
        *,
        limit: int,
    ) -> list[AiMessageRecord]:
        """讀取該帳號最新 N 則對話並以時間正序回傳給 Memory 裁剪。"""

        if limit <= 0:
            return []
        rows = self._parse_rows(
            await self._client.request(
                "GET",
                "ai_messages",
                params={
                    "user_id": f"eq.{user_id}",
                    "select": AI_MESSAGE_COLUMNS,
                    "order": "created_at.desc,id.desc",
                    "limit": str(limit),
                },
            ),
            AiMessageRecord,
            entity="ai_messages",
        )
        return list(reversed(rows))

    async def append_chat_turn(
        self,
        user_id: UUID,
        *,
        user_content: str,
        assistant_content: str,
        trace_summary: list[ToolUiTrace],
    ) -> tuple[AiMessageRecord, AiMessageRecord]:
        """於整輪回答成功後依序寫入使用者與助理兩筆紀錄，確保時間先後一致。"""

        user_rows = self._parse_rows(
            await self._client.request(
                "POST",
                "ai_messages",
                params={"select": AI_MESSAGE_COLUMNS},
                json={
                    "user_id": str(user_id),
                    "role": "user",
                    "content": user_content,
                    "trace_summary": [],
                },
                prefer="return=representation",
            ),
            AiMessageRecord,
            entity="ai_messages",
        )
        assistant_rows = self._parse_rows(
            await self._client.request(
                "POST",
                "ai_messages",
                params={"select": AI_MESSAGE_COLUMNS},
                json={
                    "user_id": str(user_id),
                    "role": "assistant",
                    "content": assistant_content,
                    "trace_summary": [item.model_dump(mode="json") for item in trace_summary],
                },
                prefer="return=representation",
            ),
            AiMessageRecord,
            entity="ai_messages",
        )
        if not user_rows or not assistant_rows:
            raise DatabaseUnavailableError("Supabase did not return saved ai_messages rows.")
        return user_rows[0], assistant_rows[0]

    async def clear_messages(self, user_id: UUID) -> None:
        """刪除該帳號在單一聊天視窗的全部對話紀錄。"""

        await self._client.request(
            "DELETE",
            "ai_messages",
            params={"user_id": f"eq.{user_id}"},
        )

    async def get_daily_brief_cache(
        self,
        user_id: UUID,
        *,
        location_key: str,
        forecast_date: date,
        locale: Literal["zh-TW", "en"],
    ) -> DailyBriefCacheRecord | None:
        """依複合鍵查詢首頁當日建議快取。"""

        rows = self._parse_rows(
            await self._client.request(
                "GET",
                "ai_daily_brief_cache",
                params={
                    "user_id": f"eq.{user_id}",
                    "location_key": f"eq.{location_key}",
                    "forecast_date": f"eq.{forecast_date.isoformat()}",
                    "locale": f"eq.{locale}",
                    "select": DAILY_BRIEF_COLUMNS,
                    "limit": "1",
                },
            ),
            DailyBriefCacheRecord,
            entity="ai_daily_brief_cache",
        )
        return rows[0] if rows else None

    async def upsert_daily_brief_cache(
        self,
        record: DailyBriefCacheRecord,
    ) -> DailyBriefCacheRecord:
        """寫入或更新同一複合鍵的首頁當日建議快取。"""

        payload = {
            "user_id": str(record.user_id),
            "location_key": record.location_key,
            "forecast_date": record.forecast_date.isoformat(),
            "locale": record.locale,
            "content": record.content,
            "trace_summary": [item.model_dump(mode="json") for item in record.trace_summary],
            "catch_logs_fingerprint": record.catch_logs_fingerprint,
            "created_at": record.created_at.isoformat(),
            "expires_at": record.expires_at.isoformat(),
        }
        rows = self._parse_rows(
            await self._client.request(
                "POST",
                "ai_daily_brief_cache",
                params={
                    "on_conflict": "user_id,location_key,forecast_date,locale",
                    "select": DAILY_BRIEF_COLUMNS,
                },
                json=payload,
                prefer="resolution=merge-duplicates,return=representation",
            ),
            DailyBriefCacheRecord,
            entity="ai_daily_brief_cache",
        )
        if not rows:
            raise DatabaseUnavailableError("Supabase did not return saved daily brief cache.")
        return rows[0]

    async def get_catch_logs_fingerprint(self, user_id: UUID) -> str:
        """呼叫唯讀 RPC 計算該帳號已發布魚獲的筆數與最新更新時間指紋。"""

        result = await self._client.request(
            "POST",
            "rpc/get_catch_logs_fingerprint",
            json={"p_user_id": str(user_id)},
        )
        if not isinstance(result, str) or not result.strip():
            raise DatabaseUnavailableError("Supabase returned invalid catch log fingerprint.")
        return result.strip()

    async def get_daily_usage(self, user_id: UUID, usage_date: date) -> DailyUsageRecord:
        """查詢該帳號指定日期的每日使用量；無列時回傳全 0 紀錄。"""

        rows = self._parse_rows(
            await self._client.request(
                "GET",
                "ai_usage_daily",
                params={
                    "user_id": f"eq.{user_id}",
                    "usage_date": f"eq.{usage_date.isoformat()}",
                    "select": USAGE_DAILY_COLUMNS,
                    "limit": "1",
                },
            ),
            DailyUsageRecord,
            entity="ai_usage_daily",
        )
        if rows:
            return rows[0]
        return DailyUsageRecord(user_id=user_id, usage_date=usage_date)

    async def reserve_daily_quota(
        self,
        user_id: UUID,
        usage_date: date,
        *,
        daily_limit: int,
    ) -> DailyUsageRecord | None:
        """以資料庫 RPC 原子檢查並遞增每日次數，超額時回傳 None。"""

        result = await self._client.request(
            "POST",
            "rpc/reserve_ai_daily_quota",
            json={
                "p_user_id": str(user_id),
                "p_usage_date": usage_date.isoformat(),
                "p_daily_limit": daily_limit,
            },
        )
        if not isinstance(result, dict) or not isinstance(result.get("allowed"), bool):
            raise DatabaseUnavailableError("Supabase returned invalid quota reservation payload.")
        if not result["allowed"]:
            return None
        try:
            return DailyUsageRecord.model_validate(result.get("usage"))
        except ValidationError as exc:
            raise DatabaseUnavailableError("Supabase returned invalid ai_usage_daily row.") from exc

    async def record_token_usage(
        self,
        user_id: UUID,
        usage_date: date,
        *,
        input_tokens: int,
        output_tokens: int,
    ) -> None:
        """累加本次代理請求消耗的 input_tokens 與 output_tokens。"""

        await self._client.request(
            "POST",
            "rpc/record_ai_token_usage",
            json={
                "p_user_id": str(user_id),
                "p_usage_date": usage_date.isoformat(),
                "p_input_tokens": max(0, input_tokens),
                "p_output_tokens": max(0, output_tokens),
            },
        )
