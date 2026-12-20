"""Pruebas de abuso S-10 (ronda 3 lote B) — S-07: cuota de carga en /ocr/recetas.

Fuente de verdad: contratos/CONTRATO-R3B-S07-S09.md v1. POST /api/v1/ocr/recetas
(autenticado, multipart campo `archivo`) con:
  - rate limit 3 req/min por usuario, ráfaga (burst) 5 -> 429 «Demasiadas
    solicitudes. Por favor, intente nuevamente en unos minutos.»
  - tope diario 20 jobs/día por usuario -> 429 «Límite diario de recetas
    alcanzado. Intente nuevamente mañana.»

Casos:
  S07a rate limit: mismo usuario supera el cupo -> 429 (mensaje existente)
  S07b tope diario: usuario con 20 jobs hoy -> 429 (mensaje exacto)
  S07c no-regresión: usuario bajo el cupo -> 202

Nota S07b: el contador de jobs/día puede vivir en BD (recetas de hoy) o en
memoria (decisión del DEV). Se asume contador en BD (count de `recetas` del
usuario de hoy) y se siembra con 20 filas; si el DEV usa contador en memoria,
este caso se marca NO VERIFICADO y el LEAD lo confirma por inspección.
"""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone

import bcrypt
import httpx
from httpx import ASGITransport
import pymysql
import pytest

OCR_URL = "/api/v1/ocr/recetas"
LOGIN = "/api/v1/auth/login"

TEST_PASSWORD = "S07AbusoPassword123!"
EMAIL_PREFIX = "s07."

MSG_RATE = "Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos."
MSG_DIARIO = "Límite diario de recetas alcanzado. Intente nuevamente mañana."

STRONG_SECRET = "r3b-test-strong-secret-0123456789abcdef"

PDF_VALIDO = b"%PDF-1.4\n%contenido de prueba"


def _db_connect():
    return pymysql.connect(
        host=os.environ.get("MYSQL_HOST", "127.0.0.1"),
        port=int(os.environ.get("MYSQL_PORT", "3306")),
        user=os.environ.get("MYSQL_USER", "test_user"),
        password=os.environ.get("MYSQL_PASSWORD", "test_password"),
        database=os.environ.get("MYSQL_DB", "test_botica"),
        autocommit=True,
    )


def _hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _insert_active_user(email: str, rol: str = "cliente") -> int:
    pw_hash = _hash_password(TEST_PASSWORD)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO usuarios (email, password_hash, rol, estado, creado_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                (email, pw_hash, rol, "activo", now),
            )
            return int(cur.lastrowid)
    finally:
        conn.close()


def _insertar_recetas(user_id: int, cantidad: int) -> None:
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            for _ in range(cantidad):
                cur.execute(
                    "INSERT INTO recetas (usuario_id, estado, nombre_archivo, creado_en, actualizado_en) "
                    "VALUES (%s, %s, %s, %s, %s)",
                    (user_id, "procesando", "receta.pdf", now, now),
                )
    finally:
        conn.close()


def _cleanup_s07_records() -> None:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SET FOREIGN_KEY_CHECKS=0")
            cur.execute("SELECT id FROM usuarios WHERE email LIKE %s", (f"{EMAIL_PREFIX}%",))
            user_ids = [row[0] for row in cur.fetchall()]
            if user_ids:
                placeholders = ",".join(["%s"] * len(user_ids))
                cur.execute(f"DELETE FROM recetas WHERE usuario_id IN ({placeholders})", user_ids)
                cur.execute(f"DELETE FROM sesiones WHERE usuario_id IN ({placeholders})", user_ids)
                cur.execute(f"DELETE FROM usuarios WHERE id IN ({placeholders})", user_ids)
            cur.execute("SET FOREIGN_KEY_CHECKS=1")
    finally:
        conn.close()


def _clear_settings_cache() -> None:
    import src.config as config_mod

    if hasattr(config_mod, "get_settings") and hasattr(config_mod.get_settings, "cache_clear"):
        config_mod.get_settings.cache_clear()


def _build_app(monkeypatch, *, app_env: str = "development"):
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    _clear_settings_cache()

    import src.main as main_mod

    if hasattr(main_mod, "create_app"):
        return main_mod.create_app()
    return main_mod.app


def _client(app) -> httpx.AsyncClient:
    host = f"r3b-s07-{uuid.uuid4().hex}"
    transport = ASGITransport(app=app, client=(host, 50000))
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


async def _auth_headers(client) -> tuple[dict[str, str], int]:
    email = f"{EMAIL_PREFIX}{uuid.uuid4().hex[:10]}@ejemplo.com"
    user_id = _insert_active_user(email=email, rol="cliente")
    resp = await client.post(LOGIN, json={"email": email, "password": TEST_PASSWORD})
    assert resp.status_code == 200, f"Login falló: {resp.text}"
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}, user_id


async def _subir_receta(client, headers) -> httpx.Response:
    return await client.post(
        OCR_URL,
        files={"archivo": ("receta.pdf", PDF_VALIDO, "application/pdf")},
        headers=headers,
    )


@pytest.fixture(autouse=True)
def isolated_s07_env(default_env, monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    _clear_settings_cache()
    _cleanup_s07_records()
    yield
    _cleanup_s07_records()
    _clear_settings_cache()


# ---------------------------------------------------------------------------
# S07a — rate limit por usuario: ráfaga 5, luego 429
# ---------------------------------------------------------------------------


async def test_s07a_mismo_usuario_supera_cupo_retorna_429(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        headers, _ = await _auth_headers(client)

        respuestas = [await _subir_receta(client, headers) for _ in range(8)]

        # Ráfaga de 5 permite las primeras 5; la sexta en adelante -> 429.
        assert [r.status_code for r in respuestas[:5]] == [202] * 5, [r.text for r in respuestas]
        bloqueadas = [r for r in respuestas[5:] if r.status_code == 429]
        assert bloqueadas, "Debe aparecer 429 tras agotar la ráfaga"
        assert bloqueadas[0].json()["detail"] == MSG_RATE, bloqueadas[0].text


# ---------------------------------------------------------------------------
# S07b — tope diario 20 jobs -> 429 (mensaje exacto)
# ---------------------------------------------------------------------------


async def test_s07b_usuario_con_20_jobs_hoy_retorna_429_diario(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        headers, user_id = await _auth_headers(client)
        _insertar_recetas(user_id, 20)

        resp = await _subir_receta(client, headers)
        assert resp.status_code == 429, resp.text
        assert resp.json()["detail"] == MSG_DIARIO, resp.text


# ---------------------------------------------------------------------------
# S07c — no-regresión: usuario bajo el cupo -> 202
# ---------------------------------------------------------------------------


async def test_s07c_usuario_bajo_cupo_retorna_202(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        headers, _ = await _auth_headers(client)

        resp = await _subir_receta(client, headers)
        assert resp.status_code == 202, resp.text
        body = resp.json()
        assert "job_id" in body, body
