"""AI 代理四層記憶協調服務、Context Window 裁剪與首頁當日建議快取邏輯。"""

from __future__ import annotations

import asyncio
import math
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Literal, Protocol
from uuid import UUID

from app.aiagent.lib.record_summaries import summarize_catch_log
from app.aiagent.llm.schemas import AssistantMessage, LLMMessage, UserMessage
from app.aiagent.memory.supabase_repository import (
    AiMemoryRepositoryProtocol,
    AiMessagePage,
    AiMessageRecord,
    DailyBriefCacheRecord,
)
from app.aiagent.tools.context import TAIPEI_TZ, Locale, ToolContext
from app.aiagent.tools.registry import ToolUiTrace
from app.catch_logs.schemas import CatchLogRecord
from app.catch_logs.service import CatchLogNotFoundError

# =============================================================================
# 記憶視窗、快取與提示詞路徑常數（對應 08-d-memory.md 規格）
# =============================================================================
DEFAULT_HISTORY_LIMIT = 10
DEFAULT_HISTORY_TOKEN_BUDGET = 4000
DEFAULT_DAILY_BRIEF_TTL_SECONDS = 10_800  # 3 小時
MAX_ATTACHED_CATCH_LOGS = 3
ATTACHMENT_NOTES_MAX_CHARS = 200
PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"

PromptMode = Literal["chat", "daily_brief"]


# =============================================================================
# 工作記憶與快取查詢結果結構（WorkingMemory、DailyBriefLookupResult）
# 用途：定義 Memory 層回傳給 Orchestrator 的乾淨輸出，隔離資料庫原始列格式。
# 串接模組：
#   - 產出方：本檔案的 AiMemoryService。
#   - 消費方：未來 orchestrator.py 用 WorkingMemory 組裝 LLMRequest，並用快取結果決定是否重算。
# 結構職責：
#   - WorkingMemory: 承載本次請求的 system_prompt（程序記憶）與裁剪後 messages（工作記憶）。
#   - DailyBriefLookupResult: 回報快取是否命中、有效快取紀錄，以及當下最新的魚獲指紋供寫回用。
# =============================================================================
@dataclass(frozen=True)
class WorkingMemory:
    """單次代理請求專用的工作記憶快照，請求結束即釋放。"""

    system_prompt: str
    messages: list[LLMMessage]


@dataclass(frozen=True)
class DailyBriefLookupResult:
    """檢查首頁當日建議快取的結果，同時攜帶最新魚獲指紋避免重複查詢資料庫。"""

    hit: bool
    record: DailyBriefCacheRecord | None
    current_fingerprint: str


# =============================================================================
# 聊天室魚獲附件讀取協定（CatchLogAttachmentReaderProtocol）
# 用途：在 Turn 1 前依 user_id 驗證並預載使用者附上的魚獲文字摘要，不傳圖片給模型。
# 串接模組：
#   - 正式實作：catch_logs/service.py（CatchLogService.get_for_user）。
#   - 呼叫方：下方 AiMemoryService.build_chat_memory()。
# 方法職責：
#   - get_for_user: 僅讀取屬於登入帳號的單筆魚獲；非本人或查無時拋出 CatchLogNotFoundError。
# =============================================================================
class CatchLogAttachmentReaderProtocol(Protocol):
    """宣告記憶層預載聊天室魚獲附件所需的最小唯讀查詢介面。"""

    async def get_for_user(self, user_id: UUID, log_id: UUID) -> CatchLogRecord:
        """驗證擁有權並讀取單筆魚獲紀錄。"""
        ...


# =============================================================================
# AiMemoryService：協調四層記憶、Context Window 裁剪、附件預載與當日建議快取
# 用途：統一對 Orchestrator 與 Router 提供記憶讀寫能力，隱藏底層快取指紋與裁剪細節。
# 串接模組：
#   - 呼叫方：未來 orchestrator.py（讀寫記憶與快取）、router.py（前端分頁讀歷史與清除對話）。
#   - 依賴方：AiMemoryRepositoryProtocol、CatchLogAttachmentReaderProtocol、prompts/、ToolContext。
# 方法職責：
#   - build_chat_memory: 載入程序提示、裁剪歷史對話、預載附件純文字並附加本輪提問。
#   - build_daily_brief_memory: 載入當日建議提示詞與目前地點／日期脈絡。
#   - save_chat_turn: 整輪成功後寫入 user 與 assistant 訊息及精簡 ToolUiTrace。
#   - list_chat_history / clear_chat_history: 支援前端單一對話視窗分頁與清空。
#   - lookup_daily_brief: 查詢快取並同時比對 expires_at 與 catch_logs_fingerprint 決定是否有效。
#   - save_daily_brief: 以當下魚獲指紋與 3 小時內效期寫入（upsert）當日建議快取。
# =============================================================================
class AiMemoryService:
    """整合 Working／Episodic／Semantic／Procedural 四層記憶的協調服務。"""

    def __init__(
        self,
        *,
        repository: AiMemoryRepositoryProtocol,
        catch_log_reader: CatchLogAttachmentReaderProtocol,
        prompts_dir: Path = PROMPTS_DIR,
        history_limit: int = DEFAULT_HISTORY_LIMIT,
        history_token_budget: int = DEFAULT_HISTORY_TOKEN_BUDGET,
        daily_brief_ttl_seconds: int = DEFAULT_DAILY_BRIEF_TTL_SECONDS,
    ) -> None:
        """注入資料庫存取層、附件讀取服務與視窗／快取參數設定。"""

        self._repository = repository
        self._catch_log_reader = catch_log_reader
        self._prompts_dir = prompts_dir
        self._history_limit = max(0, history_limit)
        self._history_token_budget = max(0, history_token_budget)
        self._daily_brief_ttl_seconds = max(60, daily_brief_ttl_seconds)

    async def build_chat_memory(
        self,
        ctx: ToolContext,
        user_message: str,
        *,
        attached_catch_log_ids: list[UUID] | None = None,
    ) -> WorkingMemory:
        """組裝單次對話請求的系統提示詞、裁剪後歷史訊息、附件純文字摘要與新提問。"""

        base_prompt = load_prompt_template(self._prompts_dir, "chat")
        system_prompt = f"{base_prompt}\n\n{_format_runtime_context(ctx)}"

        recent_records = await self._repository.list_recent_messages(
            ctx.user_id,
            limit=self._history_limit,
        )
        history_messages = trim_history_messages(
            recent_records,
            max_messages=self._history_limit,
            token_budget=self._history_token_budget,
        )

        attachment_block = await self._load_attached_catch_logs(ctx, attached_catch_log_ids or [])
        cleaned_message = user_message.strip()
        final_user_text = (
            f"{attachment_block}\n\n{cleaned_message}" if attachment_block else cleaned_message
        )
        messages: list[LLMMessage] = [*history_messages, UserMessage(content=final_user_text)]
        return WorkingMemory(system_prompt=system_prompt, messages=messages)

    async def build_daily_brief_memory(
        self,
        ctx: ToolContext,
        *,
        latitude: float,
        longitude: float,
        location_name: str | None,
        forecast_date: date,
    ) -> WorkingMemory:
        """組裝首頁當日建議模式的系統提示詞與目標地點／日期初始提問。"""

        base_prompt = load_prompt_template(self._prompts_dir, "daily_brief")
        system_prompt = f"{base_prompt}\n\n{_format_runtime_context(ctx)}"
        place_label = location_name or f"{latitude:.4f}, {longitude:.4f}"
        if ctx.locale == "en":
            prompt_text = (
                f"Generate a concise daily freshwater fishing brief for {place_label} "
                f"(coordinates: {latitude:.4f}, {longitude:.4f}) on {forecast_date.isoformat()}."
            )
        else:
            prompt_text = (
                f"請為「{place_label}」（座標 {latitude:.4f}, {longitude:.4f}）"
                f"於 {forecast_date.isoformat()} 產生一份精簡的首頁當日淡水釣魚建議。"
            )
        return WorkingMemory(
            system_prompt=system_prompt,
            messages=[UserMessage(content=prompt_text)],
        )

    async def save_chat_turn(
        self,
        user_id: UUID,
        *,
        user_content: str,
        assistant_content: str,
        traces: list[ToolUiTrace],
    ) -> AiMessageRecord:
        """儲存已完成的一輪問答與前端軌跡摘要，回傳新建立的 assistant 訊息紀錄。"""

        _user_row, assistant_row = await self._repository.append_chat_turn(
            user_id,
            user_content=user_content.strip(),
            assistant_content=assistant_content,
            trace_summary=traces,
        )
        return assistant_row

    async def list_chat_history(
        self,
        user_id: UUID,
        *,
        limit: int = 20,
        before_id: UUID | None = None,
    ) -> AiMessagePage:
        """供前端分頁載入單一對話視窗的歷史紀錄。"""

        return await self._repository.list_messages(
            user_id,
            limit=limit,
            before_id=before_id,
        )

    async def clear_chat_history(self, user_id: UUID) -> None:
        """清空該帳號的單一對話視窗紀錄，不影響每日額度或魚獲資料。"""

        await self._repository.clear_messages(user_id)

    async def lookup_daily_brief(
        self,
        ctx: ToolContext,
        *,
        latitude: float,
        longitude: float,
        forecast_date: date,
    ) -> DailyBriefLookupResult:
        """檢查快取是否存在、未過期且魚獲指紋一致；任一不符視為未命中。"""

        location_key = make_location_key(latitude, longitude)
        cached, fingerprint = await asyncio.gather(
            self._repository.get_daily_brief_cache(
                ctx.user_id,
                location_key=location_key,
                forecast_date=forecast_date,
                locale=ctx.locale,
            ),
            self._repository.get_catch_logs_fingerprint(ctx.user_id),
        )
        is_valid = (
            cached is not None
            and cached.expires_at > ctx.now
            and cached.catch_logs_fingerprint == fingerprint
        )
        return DailyBriefLookupResult(
            hit=is_valid,
            record=cached if is_valid else None,
            current_fingerprint=fingerprint,
        )

    async def save_daily_brief(
        self,
        ctx: ToolContext,
        *,
        latitude: float,
        longitude: float,
        forecast_date: date,
        content: str,
        traces: list[ToolUiTrace],
        fingerprint: str,
    ) -> DailyBriefCacheRecord:
        """將新產生的當日建議與魚獲版本指紋寫入快取表。"""

        expires_at = compute_brief_expires_at(
            ctx.now,
            forecast_date=forecast_date,
            ttl_seconds=self._daily_brief_ttl_seconds,
        )
        record = DailyBriefCacheRecord(
            user_id=ctx.user_id,
            location_key=make_location_key(latitude, longitude),
            forecast_date=forecast_date,
            locale=ctx.locale,
            content=content,
            trace_summary=traces,
            catch_logs_fingerprint=fingerprint,
            created_at=ctx.now,
            expires_at=expires_at,
        )
        return await self._repository.upsert_daily_brief_cache(record)

    async def _load_attached_catch_logs(
        self,
        ctx: ToolContext,
        attached_ids: list[UUID],
    ) -> str:
        """依序驗證使用者附上的魚獲 ID 擁有權，轉為不含圖片連結的純文字摘要。"""

        unique_ids = list(dict.fromkeys(attached_ids))[:MAX_ATTACHED_CATCH_LOGS]
        if not unique_ids:
            return ""

        lines: list[str] = []
        for log_id in unique_ids:
            try:
                record = await self._catch_log_reader.get_for_user(ctx.user_id, log_id)
            except CatchLogNotFoundError:
                continue
            lines.append(_format_attached_catch_log(record, ctx.locale))

        if not lines:
            return ""
        header = (
            "[Attached personal catch logs (text only)]"
            if ctx.locale == "en"
            else "[使用者附加的個人魚獲紀錄（純文字摘要）]"
        )
        return "\n".join([header, *lines])


# =============================================================================
# 記憶與快取輔助純函式
# 用途：提供可獨立單元測試的提示詞載入、Token 估算、對話視窗裁剪與快取鍵／效期計算。
# 串接模組：由上方 AiMemoryService 呼叫；不依賴外部網路或資料庫連線。
# 函式職責：
#   - load_prompt_template: 合併 prompts/common.txt 與指定模式模板並回傳系統提示詞。
#   - estimate_tokens: 估算中英文混合字串的近似 Token 數以控制上下文預算。
#   - trim_history_messages: 依輪數與 Token 預算由舊往新裁剪歷史對話（不含舊工具 JSON）。
#   - make_location_key: 沿用天氣規格將經緯度格式化為小數四位快取鍵。
#   - compute_brief_expires_at: 計算當日建議到期時間（不超過 TTL 且不跨當地隔日）。
# =============================================================================
def load_prompt_template(prompts_dir: Path, mode: PromptMode) -> str:
    """讀取並合併共用程序記憶與指定模式（chat／daily_brief）的系統提示詞。"""

    common_text = (prompts_dir / "common.txt").read_text(encoding="utf-8").strip()
    mode_text = (prompts_dir / f"{mode}.txt").read_text(encoding="utf-8").strip()
    return f"{common_text}\n\n{mode_text}"


def estimate_tokens(text: str) -> int:
    """以中英文字元經驗權重估算字串 Token 數（ASCII 約 4 字元、中文約 1.5 字元為 1 Token）。"""

    if not text:
        return 0
    ascii_chars = sum(1 for ch in text if ord(ch) < 128)
    non_ascii_chars = len(text) - ascii_chars
    estimated = (ascii_chars / 4.0) + (non_ascii_chars / 1.5)
    return max(1, math.ceil(estimated))


def trim_history_messages(
    records: list[AiMessageRecord],
    *,
    max_messages: int,
    token_budget: int,
) -> list[LLMMessage]:
    """將已保存對話轉成 LLMMessage，由舊往新裁剪至符合輪數與 Token 上限（不含工具 JSON）。"""

    if max_messages <= 0 or token_budget <= 0 or not records:
        return []

    candidates = records[-max_messages:]
    kept_reversed: list[LLMMessage] = []
    used_tokens = 0

    for record in reversed(candidates):
        msg_tokens = estimate_tokens(record.content)
        if used_tokens + msg_tokens > token_budget:
            break
        used_tokens += msg_tokens
        if record.role == "user":
            kept_reversed.append(UserMessage(content=record.content))
        else:
            kept_reversed.append(AssistantMessage(content=record.content))

    kept_reversed.reverse()
    return kept_reversed


def make_location_key(latitude: float, longitude: float) -> str:
    """將座標格式化為四位小數字串（如 '23.8612,120.9154'）作為快取鍵。"""

    return f"{latitude:.4f},{longitude:.4f}"


def compute_brief_expires_at(
    now: datetime,
    *,
    forecast_date: date,
    ttl_seconds: int = DEFAULT_DAILY_BRIEF_TTL_SECONDS,
) -> datetime:
    """計算不超過 ttl_seconds 且不晚於目標日期當天結束的快取過期時間。"""

    now_taipei = now.astimezone(TAIPEI_TZ)
    ttl_deadline = now_taipei + timedelta(seconds=ttl_seconds)
    day_end = datetime.combine(forecast_date + timedelta(days=1), time.min, tzinfo=TAIPEI_TZ)
    if now_taipei >= day_end:
        return now_taipei + timedelta(seconds=min(ttl_seconds, 60))
    return min(ttl_deadline, day_end)


def _format_runtime_context(ctx: ToolContext) -> str:
    """將單次請求的語系、當前時間與畫面選定地點格式化為精簡系統上下文。"""

    language_label = "Traditional Chinese (繁體中文)" if ctx.locale == "zh-TW" else "English"
    now_str = ctx.now.astimezone(TAIPEI_TZ).strftime("%Y-%m-%d %H:%M")
    lines = [
        "Current session context:",
        f"- Response language: {language_label}",
        f"- Current time (Asia/Taipei): {now_str}",
        f"- Today (Asia/Taipei): {ctx.effective_today.isoformat()}",
    ]
    if ctx.selected_location is not None:
        loc = ctx.selected_location
        label = f"{loc.name} " if loc.name else ""
        lines.append(
            f"- Selected location: {label}({loc.latitude:.4f}, {loc.longitude:.4f})"
        )
    else:
        lines.append("- Selected location: none")
    if ctx.selected_date is not None:
        lines.append(f"- Selected forecast date: {ctx.selected_date.isoformat()}")
    return "\n".join(lines)


def _format_attached_catch_log(record: CatchLogRecord, locale: Locale) -> str:
    """依共用白名單摘要將單筆附加魚獲排成單行純文字，略過空欄位節省 Token。"""

    summary = summarize_catch_log(record, locale, max_notes_chars=ATTACHMENT_NOTES_MAX_CHARS)
    species_fallback = "未指定魚種" if locale == "zh-TW" else "Unspecified"
    location = summary["location"]
    gear = summary["gear_setup"]

    gear_text: str | None = None
    if gear is not None:
        gear_parts = [gear["rod_name"], gear["reel_name"]]
        if gear.get("lure_name"):
            gear_parts.append(gear["lure_name"])
        gear_text = f"{gear['name']}({' / '.join(gear_parts)})"

    fields: dict[str, object] = {
        "id": summary["id"],
        "species": summary["species_name"] or species_fallback,
        "caught_at": summary["caught_at"],
        "method": summary["fishing_method"],
        "length_cm": summary["length_cm"],
        "weight_g": summary["weight_g"],
        "loc": f"({location['latitude']:.4f},{location['longitude']:.4f})" if location else None,
        "gear": gear_text,
        "notes": summary["notes"],
    }
    return "- " + ", ".join(f"{key}={value}" for key, value in fields.items() if value is not None)
