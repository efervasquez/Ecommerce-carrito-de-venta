"""RBAC de reporteria del backoffice (HU-11 / HU-12 / PA-10 / MD-02 A / S-05)."""

from src.core.rbac import Principal, UNAUTHENTICATED, require_roles

FORBIDDEN_REPORTES = "Acceso restringido al personal autorizado de reportería."

ROLES_REPORTES = {"admin", "supervisor", "farmaceutico", "operador"}

require_reportero = require_roles(
    *ROLES_REPORTES,
    forbidden_detail=FORBIDDEN_REPORTES,
)

__all__ = [
    "FORBIDDEN_REPORTES",
    "Principal",
    "ROLES_REPORTES",
    "UNAUTHENTICATED",
    "require_reportero",
]
