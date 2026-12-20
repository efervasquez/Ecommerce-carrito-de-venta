"""CSRF por doble envio (double-submit) — S-13.

La cookie `csrf_token` (no HttpOnly) se emite junto al JWT en login y
cambiar-contrasena. El frontend la lee (document.cookie) y la reenvia en el
header `X-CSRF-Token` en POST/PATCH/DELETE. El servidor exige que coincidan
cuando la autenticacion viene por cookie (`access_token`); los metodos de solo
lectura y la autenticacion por `Authorization: Bearer` quedan exentos.
"""

import secrets

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

ACCESS_TOKEN_COOKIE = "access_token"
CSRF_COOKIE = "csrf_token"
CSRF_HEADER = "X-CSRF-Token"
CSRF_METHODS = {"POST", "PATCH", "DELETE"}
CSRF_DETAIL = "CSRF token inválido o ausente."


class CSRFMiddleware(BaseHTTPMiddleware):
    """Exige header `X-CSRF-Token` == cookie `csrf_token` en metodos de cambio
    autenticados exclusivamente por cookie (C9: Bearer queda exento)."""

    async def dispatch(self, request: Request, call_next) -> Response:
        if (
            request.method in CSRF_METHODS
            and ACCESS_TOKEN_COOKIE in request.cookies
            and not request.headers.get("Authorization")
        ):
            cookie_token = request.cookies.get(CSRF_COOKIE, "")
            header_token = request.headers.get(CSRF_HEADER, "")
            if not cookie_token or not secrets.compare_digest(cookie_token, header_token):
                return JSONResponse(status_code=403, content={"detail": CSRF_DETAIL})
        return await call_next(request)
