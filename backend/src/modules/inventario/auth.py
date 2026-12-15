"""RBAC del backoffice de inventario (HU-10 / HU-12 / PA-10 / S-05)."""

from src.core.rbac import Principal, UNAUTHENTICATED, require_roles

FORBIDDEN_INVENTARIO = (
    "Acceso restringido a operadores de inventario y administradores."
)

require_inventario = require_roles(
    "admin",
    "operador",
    forbidden_detail=FORBIDDEN_INVENTARIO,
)
require_admin = require_inventario

__all__ = [
    "FORBIDDEN_INVENTARIO",
    "Principal",
    "UNAUTHENTICATED",
    "require_admin",
    "require_inventario",
]
