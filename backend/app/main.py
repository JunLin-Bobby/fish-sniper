from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.aiagent.router import router as aiagent_router
from app.api.health import router as health_router
from app.auth.router import router as auth_router
from app.catch_logs.recovery import catch_cleanup_lifespan
from app.catch_logs.router import router as catch_logs_router
from app.catch_logs.upload_limits import CatchUploadLimitMiddleware
from app.core.config import get_settings
from app.fish_species.router import router as fish_species_router
from app.gear.router import router as gear_router
from app.users.router import router as users_router
from app.weather.router import router as weather_router


async def handle_request_validation(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    """當錯誤輸入含非有限數值時，省略無法編碼為 JSON 的原始值。"""

    try:
        return await request_validation_exception_handler(request, error)
    except ValueError:
        details = [
            {key: value for key, value in issue.items() if key != "input"}
            for issue in error.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": jsonable_encoder(details)})


def create_app() -> FastAPI:
    """建立 FastAPI app，註冊登入、天氣、官方魚種與私人魚獲 routers。"""

    settings = get_settings()
    app = FastAPI(title=settings.app_name, lifespan=catch_cleanup_lifespan)
    app.add_exception_handler(RequestValidationError, handle_request_validation)
    app.add_middleware(
        CatchUploadLimitMiddleware, max_bytes=2 * settings.catch_photo_max_bytes + 65_536
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(users_router)
    app.include_router(weather_router)
    app.include_router(catch_logs_router)
    app.include_router(fish_species_router)
    app.include_router(gear_router)
    app.include_router(aiagent_router)
    return app


app = create_app()
