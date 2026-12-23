# syntax=docker/dockerfile:1

# 共用基底環境：精簡版 Debian + Python 3.11、釘版 uv 二進位檔與依賴鎖定檔
FROM python:3.11-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy

WORKDIR /app

# 直接從官方映像檔拷貝與本機一致版本的 uv，比 pip install 更快且映像檔更精簡
COPY --from=ghcr.io/astral-sh/uv:0.8.13 /uv /uvx /usr/local/bin/

COPY pyproject.toml uv.lock README.md ./

# 開發與測試環境（由 docker-compose-dev.yaml 指定 target: development 使用）
FROM base AS development

RUN uv sync --frozen --all-groups --no-install-project

COPY app ./app
COPY tests ./tests

EXPOSE 8000

CMD ["uv", "run", "--no-sync", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

# 正式生產環境（位於最後階段，作為 Railway 等平台預設建置目標）
FROM base AS production

RUN uv sync --frozen --no-dev --no-install-project

COPY app ./app

EXPOSE 8000

# 直接執行建置好的 .venv/bin/uvicorn，避免開機時觸發 uv sync；exec 讓 uvicorn 直接接收關機訊號
CMD ["sh", "-c", "exec .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
