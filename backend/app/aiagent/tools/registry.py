"""工具資料契約、註冊表（ToolRegistry）與安全執行器（ToolExecutor）。"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.aiagent.llm.schemas import LLMToolDeclaration
from app.aiagent.tools.context import ToolContext
from app.db.errors import DatabaseError
from app.weather.errors import ProviderError

logger = logging.getLogger(__name__)

DEFAULT_TOOL_TIMEOUT_SECONDS = 8.0
DEFAULT_MAX_OUTPUT_CHARS = 8000

ToolStatus = Literal["ok", "empty", "error", "invalid_args", "timeout", "missing_location"]
ToolHandler = Callable[[Any, ToolContext], Awaitable["ToolOutput"]]


# =============================================================================
# 工具輸出與規格資料模型（ToolUiTrace、ToolOutput、ToolSpec）
# 用途：統一工具的規格定義，以及工具執行後回傳給模型與前端 UI 的資料結構。
# 串接模組：
#   - weather_tools.py、catch_log_tools.py、species_tools.py 建立 ToolSpec 與 ToolOutput。
#   - 未來 orchestrator.py 將 for_llm 放入 ToolResultMessage，將 for_ui 透過 SSE 送往前端。
# 模型職責：
#   - ToolUiTrace: 提供前端多語系翻譯鍵、摘要數值與參考魚獲 UUID，不含原始 JSON 或堆疊。
#   - ToolOutput: 同時攜帶 for_llm（模型推理字典）與 for_ui（ToolUiTrace）。
#   - ToolSpec: 綁定工具名稱、用途說明、Pydantic 參數模型（args_model）與執行函式（handler）。
# =============================================================================


class ToolUiTrace(BaseModel):
    """給協調器與前端顯示「執行軌跡／建議依據」的安全摘要，絕不含原始大 JSON 或堆疊。"""

    model_config = ConfigDict(extra="forbid")

    tool_name: str = Field(min_length=1)  # 工具代號（前端用來配對對應圖示）
    status: ToolStatus  # 執行狀態（ok／empty／error／timeout 等，決定前端燈號樣式）
    # 前端多語系翻譯鍵（如 "ai.trace.weather"），支援即時切換中英文
    i18n_key: str = Field(min_length=1)
    # 填入前端顯示文案的動態摘要資料（日期、命中筆數、地名等）
    display_data: dict[str, Any] = Field(default_factory=dict)
    # 本步驟參考到的魚獲 UUID 清單（供前端「建議依據」點擊開啟詳情）
    referenced_catch_log_ids: list[str] = Field(default_factory=list)


@dataclass(frozen=True)
class ToolOutput:
    """單次工具執行的回傳結果：for_llm 供模型推理，for_ui 供前端顯示查證步驟。"""

    for_llm: dict[str, Any]  # 瘦身後的結構化字典，塞回 ToolResultMessage 供模型推理
    for_ui: ToolUiTrace  # 精簡安全摘要，透過 SSE 推給前端顯示查證進度與建議依據


@dataclass(frozen=True)
class ToolSpec:
    """單一工具的完整規格定義，將給 LLM 參考的參數結構與後端執行函式綁定在一起。"""

    name: str  # 工具名稱（供 LLM 呼叫，也是 Registry 查表的 key）
    description: str  # 給 LLM 閱讀的用途與使用時機說明
    args_model: type[BaseModel]  # Pydantic 參數規格（同時產 JSON Schema 並驗證輸入）
    handler: ToolHandler  # 真正呼叫既有 Service 的非同步處理函式
    i18n_key: str  # 此工具對應的前端多語系顯示鍵（例："ai.trace.weather"）


# =============================================================================
# ToolRegistry：集中管理工具規格並匯出 LLMToolDeclaration 清單
# 用途：將各工具工廠產出的 ToolSpec 存入名稱字典，同時服務「問模型前」與「執行工具時」。
# 串接模組：
#   - 註冊方：tools/__init__.py（build_default_tool_registry）。
#   - 消費方：未來 orchestrator.py 呼叫 declarations() 傳給 llm/schemas.py（LLMRequest.tools）；
#             下方 ToolExecutor 呼叫 get() 依名稱查找工具。
# 方法職責：
#   - register: 將單一 ToolSpec 存入字典，遇到重複名稱時拋出 ValueError。
#   - get: 依工具名稱回傳對應 ToolSpec；查無時回傳 None。
#   - names: 依註冊順序回傳全部工具名稱清單。
#   - declarations: 透過 args_model.model_json_schema() 轉換並輸出 LLMToolDeclaration 清單。
# =============================================================================


class ToolRegistry:
    """集中保管所有已註冊的工具，負責匯出給 llm-core 的工具菜單與供執行器按名稱查表。"""

    def __init__(self, specs: list[ToolSpec] | None = None) -> None:
        """初始化工具字典，選擇性批次註冊初始工具清單。"""

        self._specs: dict[str, ToolSpec] = {}
        for spec in specs or []:
            self.register(spec)

    def register(self, spec: ToolSpec) -> None:
        """註冊單一工具並禁止重複名稱，避免工具查詢結果不明確。"""

        if spec.name in self._specs:
            raise ValueError(f"Duplicate tool name: {spec.name}")
        self._specs[spec.name] = spec

    def get(self, name: str) -> ToolSpec | None:
        """依工具名稱查回對應 ToolSpec，查無回傳 None。"""

        return self._specs.get(name)

    def names(self) -> list[str]:
        """依註冊順序回傳所有已啟用工具名稱。"""

        return list(self._specs.keys())

    def declarations(self) -> list[LLMToolDeclaration]:
        """將全部已註冊工具轉為給 llm-core 使用的中性 LLMToolDeclaration 清單。"""

        return [
            LLMToolDeclaration(
                name=spec.name,
                description=spec.description,
                parameters_json_schema=_clean_json_schema(spec.args_model.model_json_schema()),
            )
            for spec in self._specs.values()
        ]


# =============================================================================
# ToolExecutor：依名稱驗證參數、限時執行工具並攔截底層例外
# 用途：作為 Orchestrator 呼叫任何工具的統一入口，確保單一工具失敗不導致 HTTP 500。
# 串接模組：
#   - 呼叫方：未來 orchestrator.py 收到 ToolCallEvent 後呼叫 execute()。
#   - 依賴方：ToolRegistry（查表）、context.py（ToolContext）、weather/errors.py、db/errors.py。
# 方法職責：
#   - __init__: 注入 ToolRegistry、單工具逾時秒數與回傳字元上限。
#   - execute: 執行「查表 -> Pydantic 驗證 -> asyncio.wait_for 執行 -> 轉譯例外 -> 字數裁切」，
#              固定回傳標準 ToolOutput。
# =============================================================================
class ToolExecutor:
    """負責接收 LLM 指定的工具名稱與原始參數，向 ToolRegistry 查表並安全執行該工具。"""

    def __init__(
        self,
        registry: ToolRegistry,
        *,
        timeout_seconds: float = DEFAULT_TOOL_TIMEOUT_SECONDS,
        max_output_chars: int = DEFAULT_MAX_OUTPUT_CHARS,
    ) -> None:
        """注入工具註冊表、單工具逾時上限與輸出字元上限。"""

        self._registry = registry
        self._timeout_seconds = timeout_seconds
        self._max_output_chars = max_output_chars

    async def execute(
        self,
        tool_name: str,
        raw_args: Any,
        ctx: ToolContext,
    ) -> ToolOutput:
        """安全執行指定工具並始終回傳標準 ToolOutput，不將未預期例外拋出導致 500。"""

        # 第 1 關：查表確認工具存在
        spec = self._registry.get(tool_name)
        if spec is None:
            return _error_output(
                tool_name=tool_name or "unknown",
                status="invalid_args",
                i18n_key="ai.trace.unknown_tool",
                error_code="unknown_tool",
                message=f"Unknown tool '{tool_name}'. Choose one of the declared tools.",
            )

        # 第 2 關：Pydantic 嚴格驗證（含 extra="forbid"，阻擋非法欄位或模型偷塞 user_id）
        if not isinstance(raw_args, dict):
            return _error_output(
                tool_name=spec.name,
                status="invalid_args",
                i18n_key=spec.i18n_key,
                error_code="invalid_args",
                message="Tool arguments must be a JSON object.",
            )
        try:
            parsed_args = spec.args_model.model_validate(raw_args)
        except ValidationError as exc:
            return _error_output(
                tool_name=spec.name,
                status="invalid_args",
                i18n_key=spec.i18n_key,
                error_code="invalid_args",
                message=_summarize_validation_error(exc),
            )

        # 第 3 關與第 4 關：帶逾時執行工具函式並統一攔截底層服務例外
        try:
            result = await asyncio.wait_for(
                spec.handler(parsed_args, ctx),
                timeout=self._timeout_seconds,
            )
        except TimeoutError:
            logger.warning(
                "AI tool timed out: tool=%s timeout=%ss",
                spec.name,
                self._timeout_seconds,
            )
            return _error_output(
                tool_name=spec.name,
                status="timeout",
                i18n_key=spec.i18n_key,
                error_code="tool_timeout",
                message="The tool timed out before returning data.",
            )
        except ProviderError as exc:
            logger.warning(
                "AI tool provider error: tool=%s provider=%s category=%s",
                spec.name,
                exc.provider,
                exc.category,
            )
            return _error_output(
                tool_name=spec.name,
                status="error",
                i18n_key=spec.i18n_key,
                error_code="provider_unavailable",
                message="Upstream weather or location service is temporarily unavailable.",
            )
        except DatabaseError as exc:
            logger.warning("AI tool database error: tool=%s type=%s", spec.name, type(exc).__name__)
            return _error_output(
                tool_name=spec.name,
                status="error",
                i18n_key=spec.i18n_key,
                error_code="database_unavailable",
                message="Personal fishing records are temporarily unavailable.",
            )
        except httpx.HTTPError as exc:
            logger.warning("AI tool network error: tool=%s type=%s", spec.name, type(exc).__name__)
            return _error_output(
                tool_name=spec.name,
                status="error",
                i18n_key=spec.i18n_key,
                error_code="network_error",
                message="Upstream service network error occurred.",
            )
        except Exception as exc:
            logger.warning(
                "AI tool unexpected error: tool=%s type=%s",
                spec.name,
                type(exc).__name__,
            )
            return _error_output(
                tool_name=spec.name,
                status="error",
                i18n_key=spec.i18n_key,
                error_code="internal_error",
                message="Tool execution failed due to an unexpected error.",
            )

        # 第 5 關：保護上下文視窗，確保單一工具回傳不超過字元上限
        bounded_for_llm = _enforce_output_budget(result.for_llm, max_chars=self._max_output_chars)
        return ToolOutput(for_llm=bounded_for_llm, for_ui=result.for_ui)


# =============================================================================
# 註冊表與執行器輔助純函式
# 用途：清理 JSON Schema、濃縮驗證錯誤、建立一致的失敗輸出並裁切超長回傳。
# 串接模組：由 ToolRegistry.declarations 與 ToolExecutor.execute 內部呼叫。
# 函式職責：
#   - _error_output: 產生標準失敗／降級 ToolOutput，不洩漏程式堆疊。
#   - _clean_json_schema: 移除 Pydantic 冗餘 title 並攤平 Optional anyOf 結構。
#   - _summarize_validation_error: 將 ValidationError 縮成單行欄位提示供模型修正參數。
#   - _enforce_output_budget: 若回傳 JSON 超過 max_chars，從清單尾端裁切並標記 truncated。
# =============================================================================


def _error_output(
    *,
    tool_name: str,
    status: ToolStatus,
    i18n_key: str,
    error_code: str,
    message: str,
) -> ToolOutput:
    """建立一致的失敗／降級回傳結果，不暴露任何堆疊或敏感資訊。"""

    return ToolOutput(
        for_llm={"status": status, "error_code": error_code, "message": message},
        for_ui=ToolUiTrace(
            tool_name=tool_name,
            status=status,
            i18n_key=i18n_key,
            display_data={"code": error_code},
        ),
    )


def _clean_json_schema(schema: dict[str, Any]) -> dict[str, Any]:
    """移除 Pydantic 自動產生的冗餘 title，並簡化 Optional 的 anyOf 結構以利 LLM 判讀。"""

    def walk(node: Any) -> Any:
        if isinstance(node, list):
            return [walk(item) for item in node]
        if not isinstance(node, dict):
            return node

        cleaned: dict[str, Any] = {}
        for key, value in node.items():
            if key == "title":
                continue
            cleaned[key] = walk(value)

        # 將 Optional[T] 產生的 anyOf: [T, {"type": "null"}] 攤平，保留原 description 與約束
        any_of = cleaned.get("anyOf")
        if isinstance(any_of, list) and len(any_of) == 2:
            non_null = [item for item in any_of if item != {"type": "null"}]
            if len(non_null) == 1 and isinstance(non_null[0], dict):
                merged = dict(non_null[0])
                for key, value in cleaned.items():
                    if key != "anyOf" and key not in merged:
                        merged[key] = value
                return merged
        return cleaned

    result = walk(schema)
    return result if isinstance(result, dict) else {"type": "object"}


def _summarize_validation_error(exc: ValidationError) -> str:
    """將 Pydantic ValidationError 濃縮成不洩漏內部細節的簡短欄位提示供模型修正。"""

    parts: list[str] = []
    for err in exc.errors()[:4]:
        loc = ".".join(str(segment) for segment in err.get("loc", ())) or "arguments"
        msg = err.get("msg", "invalid value")
        parts.append(f"{loc}: {msg}")
    return "; ".join(parts) or "Invalid tool arguments."


def _enforce_output_budget(payload: dict[str, Any], *, max_chars: int) -> dict[str, Any]:
    """確保序列化後的工具回傳不超過字元上限；超標時從列表欄位尾端裁切並標示 truncated。"""

    if len(json.dumps(payload, ensure_ascii=False)) <= max_chars:
        return payload

    trimmed = dict(payload)
    for list_key in ("items", "locations", "hours", "species"):
        entries = trimmed.get(list_key)
        if not isinstance(entries, list):
            continue
        entries = list(entries)
        while entries:
            candidate = trimmed | {list_key: entries, "truncated": True}
            if len(json.dumps(candidate, ensure_ascii=False)) <= max_chars:
                break
            entries.pop()
        trimmed[list_key] = entries
        trimmed["truncated"] = True
        if len(json.dumps(trimmed, ensure_ascii=False)) <= max_chars:
            return trimmed

    # 極端情況（例如單筆文字欄位過大）：保留狀態並以安全摘要替代
    return {
        "status": trimmed.get("status", "ok"),
        "truncated": True,
        "note": "Tool output exceeded the maximum character budget and was truncated.",
    }
