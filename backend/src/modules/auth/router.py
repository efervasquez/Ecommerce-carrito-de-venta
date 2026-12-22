import secrets

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import get_settings
from src.core.csrf import ACCESS_TOKEN_COOKIE, CSRF_COOKIE
from src.core.database import get_db_session
from src.core.rbac import Principal, require_authenticated
from src.modules.auth.repository import AuthRepository
from src.modules.auth.schemas import (
    ActivacionRequest,
    CambiarContrasenaRequest,
    LoginRequest,
    LoginResponse,
    MeResponse,
    MensajeResponse,
    RecuperarRequest,
    RegistroRequest,
    RestablecerRequest,
)
from src.modules.auth.service import AuthService

router = APIRouter(prefix="/auth", tags=["Auth"])

_require_me_principal = require_authenticated(allow_password_change_pending=True)


def _es_produccion() -> bool:
    return get_settings().app_env.strip().lower() == "production"


def _set_auth_cookies(response: Response, access_token: str, csrf_token: str) -> None:
    """S-13: emite la cookie de sesion (HttpOnly) y la de CSRF (no HttpOnly)."""
    secure = _es_produccion()
    response.set_cookie(
        ACCESS_TOKEN_COOKIE,
        access_token,
        max_age=3600,
        httponly=True,
        samesite="strict",
        secure=secure,
    )
    response.set_cookie(
        CSRF_COOKIE,
        csrf_token,
        max_age=3600,
        httponly=False,
        samesite="strict",
        secure=secure,
    )


def _expirar_auth_cookies(response: Response) -> None:
    """S-13: expira las cookies de sesion y CSRF (Max-Age=0)."""
    secure = _es_produccion()
    response.set_cookie(
        ACCESS_TOKEN_COOKIE, "", max_age=0, httponly=True, samesite="strict", secure=secure
    )
    response.set_cookie(
        CSRF_COOKIE, "", max_age=0, httponly=False, samesite="strict", secure=secure
    )


def get_auth_service() -> AuthService:
    return AuthService(AuthRepository())


async def get_current_usuario_id(
    principal: Principal = Depends(_require_me_principal),
) -> int:
    return principal.usuario_id


@router.post("/registro", response_model=MensajeResponse)
async def registro(
    payload: RegistroRequest,
    session: AsyncSession = Depends(get_db_session),
    service: AuthService = Depends(get_auth_service),
) -> MensajeResponse:
    message = await service.solicitar_registro(
        payload.email,
        session,
        acepta_tratamiento_datos=payload.acepta_tratamiento_datos,
    )
    return MensajeResponse(message=message)


@router.post("/activar", response_model=MensajeResponse)
async def activar(
    payload: ActivacionRequest,
    session: AsyncSession = Depends(get_db_session),
    service: AuthService = Depends(get_auth_service),
) -> MensajeResponse:
    message = await service.activar_cuenta(payload.token, payload.password, session)
    return MensajeResponse(message=message)


@router.post("/recuperar", response_model=MensajeResponse)
async def recuperar(
    payload: RecuperarRequest,
    session: AsyncSession = Depends(get_db_session),
    service: AuthService = Depends(get_auth_service),
) -> MensajeResponse:
    message = await service.solicitar_recuperacion(payload.email, session)
    return MensajeResponse(message=message)


@router.post("/restablecer", response_model=MensajeResponse)
async def restablecer(
    payload: RestablecerRequest,
    session: AsyncSession = Depends(get_db_session),
    service: AuthService = Depends(get_auth_service),
) -> MensajeResponse:
    message = await service.restablecer_contrasena(payload.token, payload.password, session)
    return MensajeResponse(message=message)


@router.post("/login", response_model=LoginResponse)
async def login(
    payload: LoginRequest,
    response: Response,
    session: AsyncSession = Depends(get_db_session),
    service: AuthService = Depends(get_auth_service),
) -> LoginResponse:
    result = await service.login(payload.email, payload.password, session)
    _set_auth_cookies(response, result["access_token"], secrets.token_urlsafe(32))
    return LoginResponse(**result)


@router.post("/cambiar-contrasena", response_model=LoginResponse)
async def cambiar_contrasena(
    payload: CambiarContrasenaRequest,
    response: Response,
    principal: Principal = Depends(_require_me_principal),
    session: AsyncSession = Depends(get_db_session),
    service: AuthService = Depends(get_auth_service),
) -> LoginResponse:
    result = await service.cambiar_contrasena_obligatoria(
        principal.usuario_id, payload.nueva_password, session
    )
    _set_auth_cookies(response, result["access_token"], secrets.token_urlsafe(32))
    return LoginResponse(**result)


@router.post("/logout", response_model=MensajeResponse)
async def logout(response: Response) -> MensajeResponse:
    """S-13: cierra sesion expirando las cookies (no exige autenticacion)."""
    _expirar_auth_cookies(response)
    return MensajeResponse(message="Sesión cerrada.")


@router.get("/me", response_model=MeResponse)
async def me(
    principal: Principal = Depends(_require_me_principal),
) -> MeResponse:
    return MeResponse(
        id=principal.usuario_id,
        email=principal.email,
        rol=principal.rol,
        estado=principal.estado,
        debe_cambiar_password=principal.debe_cambiar_password,
    )
