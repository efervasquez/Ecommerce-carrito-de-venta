"""Dependencias centralizadas RBAC con revalidacion inmediata contra MySQL (S-05 / DA-03 A1 / H-07)."""

from dataclasses import dataclass
from typing import Callable, Optional

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.csrf import ACCESS_TOKEN_COOKIE, CSRF_METHODS, enforce_csrf
from src.core.database import get_db_session

_bearer = HTTPBearer(auto_error=False)

UNAUTHENTICATED = "No autenticado o token inválido."
TOKEN_EXPIRED = "Token expirado. Inicie sesión nuevamente."
FORBIDDEN_DEFAULT = "No tienes permisos para realizar esta operación."
FORBIDDEN_PASSWORD_CHANGE_REQUIRED = (
    "Debes cambiar tu contraseña inicial antes de operar en el sistema."
)

ALL_ROLES = (
    "admin",
    "supervisor",
    "farmaceutico",
    "operador",
    "motorizado",
    "cliente",
)
STAFF_ROLES = (
    "admin",
    "supervisor",
    "farmaceutico",
    "operador",
    "motorizado",
)
USER_STATES = ("pendiente_activacion", "activo", "suspendido")


@dataclass(frozen=True)
class Principal:
    usuario_id: int
    rol: str
    email: str = ""
    estado: str = "activo"
    debe_cambiar_password: bool = False
    token_version: int = 1


def _extract_token(
    request: Request, credentials: Optional[HTTPAuthorizationCredentials]
) -> Optional[str]:
    """S-13 (Bearer-first): prioriza el header Authorization; la cookie es el respaldo.

    Devuelve el token Bearer si existe y, en su defecto, el de la cookie `access_token`.
    """
    if credentials is not None and credentials.credentials:
        return credentials.credentials
    return request.cookies.get(ACCESS_TOKEN_COOKIE) or None


async def resolve_principal(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials],
    session: AsyncSession,
    *,
    allow_password_change_pending: bool = False,
) -> Principal:
    """Valida JWT y revalida contra MySQL (estado activo, token_version y rol vigente).

    S-13: acepta el token desde la cookie `access_token` o desde el header
    `Authorization: Bearer` (la cookie tiene prioridad). Reutiliza la misma
    AsyncSession inyectada por Depends(get_db_session) consultando por PK
    (Usuario.id) para no abrir una segunda conexion simultanea del pool (H-07).
    """
    token = _extract_token(request, credentials)
    if not token:
        raise HTTPException(status_code=401, detail=UNAUTHENTICATED)

    # S-13 (Bearer-first): CSRF por doble envio SOLO en la rama cookie (sin Bearer).
    # Si hay Bearer no se exige CSRF; si no hay Bearer y si hay cookie access_token,
    # se exige en POST/PATCH/DELETE. GET/HEAD/OPTIONS y endpoints publicos exentos.
    bearer = credentials is not None and bool(credentials.credentials)
    if (
        not bearer
        and request.cookies.get(ACCESS_TOKEN_COOKIE)
        and request.method in CSRF_METHODS
    ):
        enforce_csrf(request)

    # Importaciones diferidas para evitar ciclo core.rbac <-> modules.auth.__init__
    # al ejecutar CLIs standalone como `python -m src.modules.despacho.seed`.
    from src.modules.auth.models import Usuario
    from src.modules.auth.security import decode_access_token

    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=401, detail=TOKEN_EXPIRED) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail=UNAUTHENTICATED) from exc

    sub = payload.get("sub")
    tv_raw = payload.get("tv")
    if not sub or tv_raw is None or isinstance(tv_raw, bool):
        raise HTTPException(status_code=401, detail=UNAUTHENTICATED)

    try:
        usuario_id = int(sub)
        token_version = int(tv_raw)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=401, detail=UNAUTHENTICATED) from exc

    usuario = await session.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(status_code=401, detail=UNAUTHENTICATED)
    if usuario.estado != "activo":
        raise HTTPException(status_code=401, detail=UNAUTHENTICATED)
    if int(usuario.token_version) != token_version:
        raise HTTPException(status_code=401, detail=UNAUTHENTICATED)

    debe_cambiar = bool(usuario.debe_cambiar_password)
    if debe_cambiar and not allow_password_change_pending:
        raise HTTPException(status_code=403, detail=FORBIDDEN_PASSWORD_CHANGE_REQUIRED)

    return Principal(
        usuario_id=int(usuario.id),
        rol=usuario.rol,
        email=usuario.email,
        estado=usuario.estado,
        debe_cambiar_password=debe_cambiar,
        token_version=int(usuario.token_version),
    )


def require_authenticated(
    *, allow_password_change_pending: bool = False
) -> Callable[..., Principal]:
    """Dependencia FastAPI que exige sesion vigente revalidada contra MySQL (S-05)."""

    async def dependency(
        request: Request,
        credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
        session: AsyncSession = Depends(get_db_session),
    ) -> Principal:
        return await resolve_principal(
            request,
            credentials,
            session,
            allow_password_change_pending=allow_password_change_pending,
        )

    return dependency


def require_roles(
    *roles: str,
    forbidden_detail: str = FORBIDDEN_DEFAULT,
    allow_password_change_pending: bool = False,
) -> Callable[..., Principal]:
    """Dependencia FastAPI que valida sesion en MySQL y exige uno de los roles permitidos."""

    allowed = set(roles)

    async def dependency(
        request: Request,
        credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
        session: AsyncSession = Depends(get_db_session),
    ) -> Principal:
        principal = await resolve_principal(
            request,
            credentials,
            session,
            allow_password_change_pending=allow_password_change_pending,
        )
        if principal.rol not in allowed:
            raise HTTPException(status_code=403, detail=forbidden_detail)
        return principal

    return dependency
