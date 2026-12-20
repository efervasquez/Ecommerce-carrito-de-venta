import threading
import time
from typing import Dict, Tuple

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from src.config import get_settings

RATE_LIMIT_DETAIL = "Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos."

AUTH_POST_PATHS = {
    "/api/v1/auth/registro",
    "/api/v1/auth/activar",
    "/api/v1/auth/login",
    "/api/v1/auth/recuperar",
    "/api/v1/auth/restablecer",
    "/api/v1/auth/cambiar-contrasena",
}

CATALOG_GET_PATH = "/api/v1/catalogo/buscar"
CART_ADD_PATH = "/api/v1/carrito/items"
CHECKOUT_PATH = "/api/v1/checkout"


class RateLimiter:
    """Limitador de peticiones por clave (IP) con ventana fija en memoria.

    Segunda linea de defensa (ADR-0019): la primera es Dynamic IP Restrictions
    de IIS. Mantiene un maximo de `max_requests` peticiones por `window_seconds`
    por clave, devolviendo `False` cuando se supera el limite.

    S-09: acotado a `max_entries` claves (por defecto 10000). Al insertar una
    clave nueva con el diccionario lleno, purga las vencidas (ventana expirada)
    y, si sigue lleno, desaloja la menos usada recientemente (LRU).
    """

    def __init__(
        self, max_requests: int, window_seconds: int, max_entries: int = 10000
    ) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.max_entries = max_entries
        # key -> (window_start, count, last_used). `last_used` es monotonic y
        # alimenta la eviccion LRU de S-09.
        self._requests: Dict[str, Tuple[float, int, float]] = {}
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        with self._lock:
            entry = self._requests.get(key)
            if entry is None:
                self._ensure_capacity(now)
                self._requests[key] = (now, 1, now)
                return True
            window_start, count, _last_used = entry
            if now - window_start >= self.window_seconds:
                self._requests[key] = (now, 1, now)
                return True
            if count >= self.max_requests:
                self._requests[key] = (window_start, count, now)
                return False
            self._requests[key] = (window_start, count + 1, now)
            return True

    def _ensure_capacity(self, now: float) -> None:
        """Mantiene `len(self._requests) < max_entries` antes de insertar (S-09)."""
        if len(self._requests) < self.max_entries:
            return
        for expired in [
            k for k, (ws, _c, _lu) in self._requests.items()
            if now - ws >= self.window_seconds
        ]:
            del self._requests[expired]
        while len(self._requests) >= self.max_entries:
            lru = min(self._requests, key=lambda k: self._requests[k][2])
            del self._requests[lru]

    def reset(self) -> None:
        """Limpia el estado interno (util para pruebas)."""
        with self._lock:
            self._requests.clear()

    def __len__(self) -> int:
        with self._lock:
            return len(self._requests)

    @property
    def size(self) -> int:
        """Cantidad de claves retenidas (acceso de verificacion para S-09)."""
        return len(self)


class TokenBucketLimiter:
    """Limitador token bucket por clave (S-07).

    Capacidad `capacity` con relleno de `rate_per_minute` tokens por minuto:
    representa "N req/min con rafaga de M". Acotado a `max_entries` claves (S-09)
    con eviccion LRU de la menos usada recientemente.
    """

    def __init__(
        self, rate_per_minute: int, capacity: int, max_entries: int = 10000
    ) -> None:
        self.rate_per_minute = rate_per_minute
        self.capacity = capacity
        self.max_entries = max_entries
        # key -> (tokens, last_refill, last_used)
        self._buckets: Dict[str, Tuple[float, float, float]] = {}
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        with self._lock:
            entry = self._buckets.get(key)
            if entry is None:
                self._ensure_capacity(now)
                self._buckets[key] = (float(self.capacity - 1), now, now)
                return True
            tokens, last_refill, _last_used = entry
            elapsed = now - last_refill
            tokens = min(
                float(self.capacity),
                tokens + elapsed * self.rate_per_minute / 60.0,
            )
            if tokens < 1.0:
                self._buckets[key] = (tokens, now, now)
                return False
            self._buckets[key] = (tokens - 1.0, now, now)
            return True

    def _ensure_capacity(self, now: float) -> None:
        """Mantiene `len(self._buckets) < max_entries` antes de insertar (S-09)."""
        if len(self._buckets) < self.max_entries:
            return
        while len(self._buckets) >= self.max_entries:
            lru = min(self._buckets, key=lambda k: self._buckets[k][2])
            del self._buckets[lru]

    def __len__(self) -> int:
        with self._lock:
            return len(self._buckets)

    @property
    def size(self) -> int:
        """Cantidad de claves retenidas (acceso de verificacion para S-09)."""
        return len(self)


# Limite perimetral de 3 peticiones por minuto por IP en endpoints de auth (ADR-0019).
auth_rate_limiter = RateLimiter(max_requests=3, window_seconds=60)
catalog_rate_limiter = RateLimiter(max_requests=20, window_seconds=1)
cart_add_rate_limiter = RateLimiter(max_requests=5, window_seconds=1)
checkout_rate_limiter = RateLimiter(max_requests=3, window_seconds=60)

# S-07: cuota de carga OCR por usuario: 3 req/min con rafaga de 5 (token bucket).
ocr_rate_limiter = TokenBucketLimiter(rate_per_minute=3, capacity=5)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


class AuthRateLimitMiddleware(BaseHTTPMiddleware):
    """Aplica el rate limit de 3 req/min por IP sobre los POST de auth (ADR-0019)."""

    def __init__(self, app, *, limiter: RateLimiter = None) -> None:
        super().__init__(app)
        self.limiter = limiter if limiter is not None else auth_rate_limiter

    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method == "POST" and request.url.path in AUTH_POST_PATHS:
            # 3 req/min por IP y endpoint de auth (ADR-0019). La clave incluye la
            # ruta para que el flujo registro->activar->login no agote el cupo
            # de un mismo endpoint cuando se encadenan varios usuarios.
            key = f"{_client_ip(request)}:{request.url.path}"
            if not self.limiter.allow(key):
                return JSONResponse(status_code=429, content={"detail": RATE_LIMIT_DETAIL})
        return await call_next(request)


class CatalogRateLimitMiddleware(BaseHTTPMiddleware):
    """Limita busquedas de catalogo a 20 consultas por segundo e IP (ADR-0019)."""

    def __init__(self, app, *, limiter: RateLimiter = None) -> None:
        super().__init__(app)
        self.limiter = limiter if limiter is not None else catalog_rate_limiter

    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method == "GET" and request.url.path == CATALOG_GET_PATH:
            if not self.limiter.allow(_client_ip(request)):
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": "Demasiadas consultas de catálogo. Intente nuevamente."
                    },
                )
        return await call_next(request)


class CartRateLimitMiddleware(BaseHTTPMiddleware):
    """Protege adición de guest y checkout contra abuso de reservas (ADR-0016)."""

    def __init__(self, app, *, add_limiter: RateLimiter = None, checkout_limiter: RateLimiter = None) -> None:
        super().__init__(app)
        settings = get_settings()
        self.add_limiter = add_limiter if add_limiter is not None else RateLimiter(
            settings.cart_add_burst, 1
        )
        self.checkout_limiter = (
            checkout_limiter
            if checkout_limiter is not None
            else RateLimiter(settings.checkout_rate_limit_per_minute, 60)
        )

    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method == "POST" and request.url.path == CART_ADD_PATH:
            if not self.add_limiter.allow(_client_ip(request)):
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Demasiadas solicitudes. Por favor, intente nuevamente."},
                )
        if request.method == "POST" and request.url.path == CHECKOUT_PATH:
            if not self.checkout_limiter.allow(_client_ip(request)):
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Demasiados inicios de checkout. Intente nuevamente."},
                )
        return await call_next(request)
