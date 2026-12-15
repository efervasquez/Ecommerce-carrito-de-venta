"""Enforcement RBAC por rol para los endpoints de despacho (HU-08 / HU-12 / S-05)."""

from src.core.rbac import (
    ALL_ROLES,
    FORBIDDEN_DEFAULT as FORBIDDEN,
    Principal,
    UNAUTHENTICATED,
    require_roles as _core_require_roles,
)

ROLES = ALL_ROLES


def require_roles(*roles: str):
    """Dependencia que exige sesion valida revalidada en MySQL y uno de los roles indicados."""
    return _core_require_roles(*roles, forbidden_detail=FORBIDDEN)


require_admin = require_roles("admin")
require_despacho_backoffice = require_roles("admin", "farmaceutico")
require_motorizado = require_roles("motorizado")
require_despacho_consulta = require_roles("admin", "farmaceutico", "motorizado")
require_admin_o_motorizado = require_despacho_consulta

__all__ = [
    "FORBIDDEN",
    "Principal",
    "ROLES",
    "UNAUTHENTICATED",
    "require_admin",
    "require_admin_o_motorizado",
    "require_despacho_backoffice",
    "require_despacho_consulta",
    "require_motorizado",
    "require_roles",
]
