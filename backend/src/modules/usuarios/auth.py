"""Enforcement RBAC exclusivo de administradores para gestion de usuarios (HU-12)."""

from src.core.rbac import Principal, require_roles

FORBIDDEN_ADMIN = "Acceso restringido a administradores."

require_admin = require_roles("admin", forbidden_detail=FORBIDDEN_ADMIN)

__all__ = ["FORBIDDEN_ADMIN", "Principal", "require_admin"]
