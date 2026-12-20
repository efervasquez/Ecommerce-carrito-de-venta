"""Pruebas de abuso S-10 (ronda 3 lote B) — S-09: acotación del RateLimiter.

Fuente de verdad: contratos/CONTRATO-R3B-S07-S09.md v1. `RateLimiter._requests`
debe tener cota (por defecto 10000 claves) con evicción LRU o purga de vencidas,
sin romper los limitadores existentes.

Caso:
  S09a `RateLimiter` con `max_entries` (por defecto 10000): insertar >10000
       claves distintas -> el número de claves retenidas ≤ 10000.
  S09b `_actor_locks` (carrito): NO VERIFICADO desde test si no es observable;
       lo confirma el LEAD por inspección del diff.

Nota de acceso al tamaño: el contrato indica que el DEV expone un acceso solo
para verificación (p. ej. `len(limiter)` o propiedad `.size`). Se usa `len(limiter)`;
si la ENTREGA DEV fija `.size` en su lugar, se ajusta aquí (C1).
"""

from __future__ import annotations

from src.core.rate_limit import RateLimiter


def test_s09a_rate_limiter_con_cota_max_10000_claves():
    # Por defecto max_entries=10000 (decisión 3 del contrato).
    limiter = RateLimiter(max_requests=1, window_seconds=60)

    # >10000 claves distintas dentro de la misma ventana (ninguna vencida).
    for i in range(10050):
        limiter.allow(f"clave-{i}")

    # El número de claves retenidas no debe superar la cota.
    assert len(limiter) <= 10000, f"cota superada: {len(limiter)} claves"
