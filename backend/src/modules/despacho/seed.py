"""Seed bootstrap no destructivo de usuarios de backoffice (S-08 / H-09).

Las credenciales se leen de variables de entorno; no hay valores por defecto
hardcodeados. Nunca sobrescribe cuentas ya existentes en MySQL (S-08).
En APP_ENV=production ignora ENVIRONMENT y solo ejecuta bootstrap si no existe
ningun usuario con rol='admin' y estado='activo' (H-09).
"""

import asyncio
import json
import logging
import os
import uuid
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import get_settings
from src.core.database import get_sessionmaker
from src.core.logging import get_correlation_id
from src.modules.auth.models import Usuario
from src.modules.auth.security import hash_password

logger = logging.getLogger(__name__)

_TEST_ENVS = {"test", "testing"}

_seed_lock = asyncio.Lock()
_seeded_signature: Optional[tuple] = None


def _credential(env_name: str, setting_value: str) -> str:
    """Prioriza os.environ para no depender del cache de settings en pruebas."""
    return (os.environ.get(env_name) or setting_value or "").strip()


def _is_production() -> bool:
    settings = get_settings()
    app_env = (os.environ.get("APP_ENV") or settings.app_env or "").strip().lower()
    return app_env == "production"


def seed_enabled() -> bool:
    settings = get_settings()
    if _is_production():
        # H-09: en produccion se ignora ENVIRONMENT y solo se permite bootstrap
        # explicito via SEED_RBAC_USERS=true.
        return bool(settings.seed_rbac_users)

    env_values = {
        settings.app_env.lower(),
        os.environ.get("APP_ENV", "").lower(),
        os.environ.get("ENVIRONMENT", "").lower(),
    }
    if env_values & _TEST_ENVS:
        return True
    return bool(settings.seed_rbac_users)


def _seed_accounts() -> list[tuple[str, str, str]]:
    settings = get_settings()
    candidates = (
        (
            _credential("SEED_ADMIN_EMAIL", settings.seed_admin_email),
            _credential("SEED_ADMIN_PASSWORD", settings.seed_admin_password),
            "admin",
        ),
        (
            _credential("SEED_MOTORIZADO_EMAIL", settings.seed_motorizado_email),
            _credential("SEED_MOTORIZADO_PASSWORD", settings.seed_motorizado_password),
            "motorizado",
        ),
    )
    return [(email, password, rol) for email, password, rol in candidates if email and password]


async def seed_rbac_users(session: AsyncSession) -> list[str]:
    """Siembra en modo bootstrap no destructivo cuentas semilla inexistentes (S-08).

    - Nunca sobrescribe rol, estado ni password_hash de cuentas ya existentes.
    - En APP_ENV=production solo siembra si no existe ningun admin activo (H-09).
    - Emite log JSON estructurado por cada cuenta creada, sin contraseñas.
    """
    if _is_production():
        if not get_settings().seed_rbac_users:
            return []
        existing_admin = await session.scalar(
            select(Usuario.id)
            .where(Usuario.rol == "admin", Usuario.estado == "activo")
            .limit(1)
        )
        if existing_admin is not None:
            return []

    creados: list[tuple[Usuario, str]] = []
    for email, password, rol in _seed_accounts():
        usuario: Optional[Usuario] = await session.scalar(
            select(Usuario).where(func.lower(Usuario.email) == email.lower())
        )
        if usuario is None:
            usuario = Usuario(
                email=email,
                rol=rol,
                estado="activo",
                password_hash=hash_password(password),
                debe_cambiar_password=False,
                token_version=1,
            )
            session.add(usuario)
            await session.flush()
            creados.append((usuario, rol))

    if creados:
        await session.commit()
        corr_id = get_correlation_id() or str(uuid.uuid4())
        for usuario, rol in creados:
            audit_payload = {
                "correlation_id": corr_id,
                "accion": "seed_bootstrap_usuario",
                "actor_id": "system",
                "usuario_objetivo_id": int(usuario.id),
                "rol": rol,
            }
            logger.info(
                json.dumps(audit_payload, ensure_ascii=False),
                extra=audit_payload,
            )

    return [usuario.email for usuario, _rol in creados]


async def ensure_seed_users() -> list[str]:
    """Abre una sesion propia y ejecuta el seed bootstrap no destructivo."""
    sessionmaker = get_sessionmaker()
    async with sessionmaker() as session:
        try:
            return await seed_rbac_users(session)
        except Exception:
            await session.rollback()
            raise


async def ensure_seed_users_once() -> None:
    """Aplica el seed bootstrap cuando cambian las credenciales configuradas por entorno.

    No se marca como completado si no hay credenciales, de modo que un proceso que
    arranco sin SEED_* puede sembrar en un request posterior cuando las variables
    aparecen (p. ej. fixtures de pruebas por modulo).
    """
    global _seeded_signature
    if not seed_enabled():
        return
    accounts = _seed_accounts()
    if not accounts:
        return
    signature = (
        _is_production(),
        tuple((email, rol, password) for email, password, rol in accounts),
    )
    if _seeded_signature == signature:
        return
    async with _seed_lock:
        if _seeded_signature == signature:
            return
        try:
            emails = await ensure_seed_users()
            _seeded_signature = signature
            if emails:
                logger.info(
                    "Seed bootstrap RBAC aplicado para %s usuarios nuevos",
                    len(emails),
                )
        except Exception as exc:  # pragma: no cover - se reintenta en el siguiente request
            logger.warning("No se pudo aplicar el seed RBAC: %s", type(exc).__name__)


class SeedRbacMiddleware:
    """Middleware ASGI puro: no cancela las tareas en segundo plano del request."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] == "http":
            await ensure_seed_users_once()
        await self.app(scope, receive, send)


async def _main() -> None:
    emails = await ensure_seed_users()
    print(f"Usuarios sembrados (bootstrap): {', '.join(emails) if emails else 'ninguno'}")


if __name__ == "__main__":  # pragma: no cover
    asyncio.run(_main())
