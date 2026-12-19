"""Firma y verificacion de la cookie guest_session_id (S-02, ADR-0004).

El valor de la cookie es ``<payload>.<hmac>`` donde el payload es la clave de
sesion guest ``guest:<uuid4>`` y el hmac es el HMAC-SHA256 del payload firmado
con la clave dedicada ``GUEST_CART_SECRET``.

El espacio de claves guest queda separado del de usuarios autenticados
(``user:<id>``): el servidor solo emite payloads ``guest:`` y, ademas, la
validacion rechaza cualquier otro prefijo (en particular ``user:``) aunque su
firma fuera valida.
"""

import hashlib
import hmac
import uuid
from typing import Optional

GUEST_PREFIX = "guest:"
_SEPARATOR = "."


def nueva_guest_session_id() -> str:
    """Genera una clave de sesion guest nueva en el espacio ``guest:<uuid4>``."""
    return f"{GUEST_PREFIX}{uuid.uuid4()}"


def _firma(payload: str, secret: str) -> str:
    return hmac.new(
        secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()


def firmar_guest_session(session_id: str, secret: str) -> str:
    """Devuelve el valor firmado para la cookie (``<payload>.<hmac hex>``)."""
    return f"{session_id}{_SEPARATOR}{_firma(session_id, secret)}"


def verificar_guest_session(cookie_value: str, secret: str) -> Optional[str]:
    """Devuelve la clave de sesion guest si la cookie es valida; ``None`` si no.

    Nunca lanza: cualquier cookie invalida (firma, formato o prefijo) se ignora
    y el llamador regenera una sesion guest nueva (S-02: 200 silencioso).
    """
    if not cookie_value:
        return None
    payload, sep, firma = cookie_value.rpartition(_SEPARATOR)
    if not sep or not payload or not firma:
        return None
    # Rechazo explicito del prefijo prohibido `user:` y de cualquier otro que no
    # sea el espacio guest (defensa en profundidad: el servidor nunca emite otros).
    if not payload.startswith(GUEST_PREFIX):
        return None
    if not hmac.compare_digest(_firma(payload, secret), firma):
        return None
    suffix = payload[len(GUEST_PREFIX):]
    try:
        if uuid.UUID(suffix).version != 4:
            return None
    except ValueError:
        return None
    return payload
