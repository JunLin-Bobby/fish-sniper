class DatabaseError(RuntimeError):
    """所有 FishSniper database 錯誤的共同基底類型。"""


class DatabaseConfigurationError(DatabaseError):
    """Supabase URL 或 secret key 尚未正確設定。"""


class DatabaseUnavailableError(DatabaseError):
    """Supabase 請求失敗或回傳無法解析的資料。"""


class DatabaseConstraintError(DatabaseUnavailableError):
    """保留 PostgreSQL 檢查限制的識別訊息供業務層判斷，不直接回傳使用者。"""

    def __init__(self, message: str) -> None:
        """保存供應商的限制訊息，但 exception 本身維持不含資料值的固定描述。"""

        super().__init__("Database constraint rejected the write.")
        self.constraint_message = message
