"""Enforcement RBAC para los endpoints de reclamos (HU-09 / HU-12 / DA-04 A / S-05)."""

from src.core.rbac import (
    FORBIDDEN_DEFAULT as FORBIDDEN,
    Principal,
    UNAUTHENTICATED,
    require_roles as _core_require_roles,
)

MSG_INSPECCION_FORBIDDEN = (
    "Solo el personal de reparto o administración puede registrar "
    "inspecciones en campo."
)


def require_roles(*roles: str):
    """Exige sesion valida revalidada en MySQL y uno de los roles indicados."""
    return _core_require_roles(*roles, forbidden_detail=FORBIDDEN)


require_consulta = require_roles(
    "cliente",
    "motorizado",
    "admin",
    "farmaceutico",
    "operador",
)
require_cliente = require_roles("cliente")
require_inspector = _core_require_roles(
    "motorizado",
    "admin",
    forbidden_detail=MSG_INSPECCION_FORBIDDEN,
)

__all__ = [
    "FORBIDDEN",
    "MSG_INSPECCION_FORBIDDEN",
    "Principal",
    "UNAUTHENTICATED",
    "require_cliente",
    "require_consulta",
    "require_inspector",
    "require_roles",
]
