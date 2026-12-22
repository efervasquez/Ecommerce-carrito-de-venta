"""CSRF por doble envio (double-submit) — S-13.

La cookie `csrf_token` (no HttpOnly) se emite junto al JWT en login y
cambiar-contrasena. El frontend la lee (document.cookie) y la reenvia en el
header `X-CSRF-Token` en POST/PATCH/DELETE.

La verificacion se hace en el punto donde se RESUELVE la autenticacion por
cookie (`resolve_principal`), no por presencia global de la cookie: solo se
exige CSRF cuando la auth viene de cookie y el metodo es de cambio. Quedan
exentos automaticamente los endpoints publicos (login, webhook), el carrito
guest, la auth por `Authorization: Bearer` y los metodos de solo lectura.
"""

import secrets

from fastapi import HTTPException
from starlette.requests import Request

ACCESS_TOKEN_COOKIE = "access_token"
CSRF_COOKIE = "csrf_token"
CSRF_HEADER = "X-CSRF-Token"
CSRF_METHODS = {"POST", "PATCH", "DELETE"}
CSRF_DETAIL = "CSRF token inválido o ausente."


def enforce_csrf(request: Request) -> None:
    """Exige `X-CSRF-Token` == cookie `csrf_token`; lanza 403 si falta o difiere."""
    cookie_token = request.cookies.get(CSRF_COOKIE, "")
    header_token = request.headers.get(CSRF_HEADER, "")
    if not cookie_token or not secrets.compare_digest(cookie_token, header_token):
        raise HTTPException(status_code=403, detail=CSRF_DETAIL)
