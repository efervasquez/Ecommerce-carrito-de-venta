"""Dependencia de autenticacion para endpoints de pago, pedidos y OCR (S-05 / H-07)."""

from fastapi import Depends

from src.core.rbac import Principal, UNAUTHENTICATED, require_authenticated

_require_active_principal = require_authenticated(allow_password_change_pending=False)


async def require_user_id(
    principal: Principal = Depends(_require_active_principal),
) -> int:
    return principal.usuario_id


__all__ = ["UNAUTHENTICATED", "require_user_id"]
