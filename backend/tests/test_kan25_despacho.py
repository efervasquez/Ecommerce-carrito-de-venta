"""Pruebas de caja negra Backend para KAN-25 (UX-T07 — Fase 3A Despacho Logístico HU-08).

Fuente de verdad: contratos/CONTRATO-KAN-25.md (v1.0, Aprobado 2026-12-13).
Escritas estrictamente contra la interfaz HTTP observable sin inspeccionar la
implementación nueva del DEV.

Cubre:
  1. GET /api/v1/despacho/motorizados:
     - 401 sin token / con token inválido.
     - 403 para roles cliente, motorizado y supervisor.
     - 200 solo para admin, devolviendo únicamente motorizados activos
       ordenados por (email ASC, id ASC) con exactamente {"id", "email", "rol"},
       sin password_hash, sin inactivos/suspendidos y sin otros roles.
  2. GET /api/v1/despacho/pedidos/{numero}/historial:
     - Conserva estado_anterior, estado_nuevo, usuario_id y timestamp.
     - Incluye usuario_email y usuario_rol cuando existe usuario_id.
     - Devuelve usuario_email=None y usuario_rol=None cuando usuario_id es None.
"""

from datetime import datetime, timedelta, timezone
import os
import uuid

import bcrypt
import httpx
from httpx import ASGITransport
import pymysql
import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("SEED_RBAC_USERS", "true")

MOTORIZADOS_URL = "/api/v1/despacho/motorizados"
LOGIN_URL = "/api/v1/auth/login"
TEST_PASSWORD = "Kan25Password123!"
EMAIL_PREFIX = "kan25."


def _historial_url(numero: str) -> str:
    return f"/api/v1/despacho/pedidos/{numero}/historial"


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


def _insert_user(email: str, rol: str, estado: str = "activo") -> int:
    pw_hash = _hash_password(TEST_PASSWORD)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO usuarios (email, password_hash, rol, estado, creado_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                (email, pw_hash, rol, estado, now),
            )
            return int(cur.lastrowid)
    finally:
        conn.close()


def _ensure_zona() -> int:
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM zonas ORDER BY id ASC LIMIT 1")
            row = cur.fetchone()
            if row:
                return int(row[0])
            cur.execute(
                "INSERT INTO zonas (nombre, distrito, tiempo_estimado_min, activo, creado_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                ("Botica KAN25", "Centro", 30, 1, now),
            )
            return int(cur.lastrowid)
    finally:
        conn.close()


def _seed_pedido_con_historial(
    numero: str,
    cliente_id: int,
    admin_id: int,
    motorizado_id: int,
) -> int:
    zona_id = _ensure_zona()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    expira = now + timedelta(hours=24)
    sesion_id = f"kan25-{uuid.uuid4().hex[:16]}"
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO sesiones (id, usuario_id, ip_address, creado_en, expira_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                (sesion_id, cliente_id, "127.0.0.1", now, expira),
            )
            cur.execute(
                "INSERT INTO carritos (sesion_id, estado, reserva_expira_en, creado_en, receta_id) "
                "VALUES (%s, %s, %s, %s, %s)",
                (sesion_id, "confirmado", None, now, None),
            )
            carrito_id = int(cur.lastrowid)

            cur.execute(
                "INSERT INTO pedidos "
                "(numero, usuario_id, carrito_id, direccion_id, zona_id, metodo_entrega, tipo, "
                "estado, monto, moneda, creado_en, receta_id, auditoria_receta_pendiente, "
                "motorizado_id, asignado_en, reclamo_id) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (
                    numero,
                    cliente_id,
                    carrito_id,
                    None,
                    zona_id,
                    "delivery",
                    "venta",
                    "En camino",
                    45.50,
                    "PEN",
                    now,
                    None,
                    0,
                    motorizado_id,
                    now,
                    None,
                ),
            )
            pedido_id = int(cur.lastrowid)

            # Fila 1: transición automática sin usuario_id (ej. webhook Stripe)
            cur.execute(
                "INSERT INTO pedido_estado_historial "
                "(pedido_id, estado_anterior, estado_nuevo, usuario_id, creado_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                (pedido_id, None, "Registrado", None, now),
            )
            # Fila 2: asignación por admin
            cur.execute(
                "INSERT INTO pedido_estado_historial "
                "(pedido_id, estado_anterior, estado_nuevo, usuario_id, creado_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                (pedido_id, "Registrado", "Preparando producto", admin_id, now),
            )
            # Fila 3: avance por motorizado
            cur.execute(
                "INSERT INTO pedido_estado_historial "
                "(pedido_id, estado_anterior, estado_nuevo, usuario_id, creado_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                (pedido_id, "Preparando producto", "En camino", motorizado_id, now),
            )
            return pedido_id
    finally:
        conn.close()


def _cleanup_kan25_records() -> None:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SET FOREIGN_KEY_CHECKS=0")
            cur.execute(
                "DELETE h FROM pedido_estado_historial h "
                "JOIN pedidos p ON p.id = h.pedido_id "
                "WHERE p.numero LIKE 'BL-9925%'"
            )
            cur.execute("DELETE FROM pedidos WHERE numero LIKE 'BL-9925%'")
            cur.execute("DELETE FROM carritos WHERE sesion_id LIKE 'kan25-%'")
            cur.execute("DELETE FROM sesiones WHERE id LIKE 'kan25-%'")
            cur.execute("DELETE FROM usuarios WHERE email LIKE %s", (f"{EMAIL_PREFIX}%",))
            cur.execute("SET FOREIGN_KEY_CHECKS=1")
    finally:
        conn.close()


@pytest.fixture
def make_client(app):
    def _make():
        host = f"kan25-{uuid.uuid4().hex}"
        transport = ASGITransport(app=app, client=(host, 50000))
        return httpx.AsyncClient(transport=transport, base_url="http://testserver")

    return _make


@pytest.fixture(autouse=True)
def clean_kan25_state(default_env):
    _cleanup_kan25_records()
    yield
    _cleanup_kan25_records()


async def _login_headers(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    resp = await client.post(LOGIN_URL, json={"email": email, "password": TEST_PASSWORD})
    assert resp.status_code == 200, f"Login falló para {email}: {resp.text}"
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


class TestKan25MotorizadosRBAC:
    async def test_sin_token_y_token_invalido_retornan_401(self, make_client):
        async with make_client() as client:
            r_sin_token = await client.get(MOTORIZADOS_URL)
            assert r_sin_token.status_code == 401

            r_invalido = await client.get(
                MOTORIZADOS_URL,
                headers={"Authorization": "Bearer token.invalido.kan25"},
            )
            assert r_invalido.status_code == 401

    @pytest.mark.parametrize("rol", ["cliente", "motorizado", "supervisor"])
    async def test_roles_no_admin_retornan_403(self, make_client, rol: str):
        email = f"{EMAIL_PREFIX}{rol}.{uuid.uuid4().hex[:8]}@ejemplo.com"
        _insert_user(email=email, rol=rol, estado="activo")

        async with make_client() as client:
            headers = await _login_headers(client, email)
            resp = await client.get(MOTORIZADOS_URL, headers=headers)
            assert resp.status_code == 403, f"Rol {rol} debe recibir 403, obtuvo {resp.status_code}"

    async def test_admin_retorna_200_solo_motorizados_activos_ordenados_y_sin_campos_sensibles(
        self, make_client
    ):
        tag = uuid.uuid4().hex[:6]
        admin_email = f"{EMAIL_PREFIX}admin.{tag}@ejemplo.com"
        moto_z_email = f"{EMAIL_PREFIX}z.moto.{tag}@ejemplo.com"
        moto_a_email = f"{EMAIL_PREFIX}a.moto.{tag}@ejemplo.com"
        moto_inactivo_email = f"{EMAIL_PREFIX}inactivo.moto.{tag}@ejemplo.com"
        moto_suspendido_email = f"{EMAIL_PREFIX}suspendido.moto.{tag}@ejemplo.com"
        cliente_email = f"{EMAIL_PREFIX}cliente.{tag}@ejemplo.com"
        supervisor_email = f"{EMAIL_PREFIX}supervisor.{tag}@ejemplo.com"

        _insert_user(admin_email, rol="admin", estado="activo")
        moto_z_id = _insert_user(moto_z_email, rol="motorizado", estado="activo")
        moto_a_id = _insert_user(moto_a_email, rol="motorizado", estado="activo")
        _insert_user(moto_inactivo_email, rol="motorizado", estado="inactivo")
        _insert_user(moto_suspendido_email, rol="motorizado", estado="suspendido")
        _insert_user(cliente_email, rol="cliente", estado="activo")
        _insert_user(supervisor_email, rol="supervisor", estado="activo")

        async with make_client() as client:
            headers = await _login_headers(client, admin_email)
            resp = await client.get(MOTORIZADOS_URL, headers=headers)
            assert resp.status_code == 200, resp.text

            data = resp.json()
            assert isinstance(data, list)

            # Cada ítem expone exactamente {id, email, rol} y nunca password_hash ni otros roles
            for item in data:
                assert set(item.keys()) == {"id", "email", "rol"}
                assert isinstance(item["id"], int)
                assert isinstance(item["email"], str)
                assert item["rol"] == "motorizado"
                assert "password_hash" not in item

            # Ordenamiento global por (email ASC, id ASC)
            claves_orden = [(item["email"], item["id"]) for item in data]
            assert claves_orden == sorted(claves_orden)

            emails_devueltos = [item["email"] for item in data]
            assert moto_a_email in emails_devueltos
            assert moto_z_email in emails_devueltos
            assert emails_devueltos.index(moto_a_email) < emails_devueltos.index(moto_z_email)

            # IDs coinciden con los insertados
            by_email = {item["email"]: item for item in data}
            assert by_email[moto_a_email]["id"] == moto_a_id
            assert by_email[moto_z_email]["id"] == moto_z_id

            # Excluidos estrictamente: inactivos, suspendidos y otros roles
            for excluido in (
                moto_inactivo_email,
                moto_suspendido_email,
                admin_email,
                cliente_email,
                supervisor_email,
            ):
                assert excluido not in emails_devueltos


class TestKan25HistorialResponsable:
    async def test_historial_incluye_usuario_email_y_usuario_rol_o_null_si_es_sistema(
        self, make_client
    ):
        tag = uuid.uuid4().hex[:6]
        admin_email = f"{EMAIL_PREFIX}hist.admin.{tag}@ejemplo.com"
        moto_email = f"{EMAIL_PREFIX}hist.moto.{tag}@ejemplo.com"
        cliente_email = f"{EMAIL_PREFIX}hist.cli.{tag}@ejemplo.com"

        admin_id = _insert_user(admin_email, rol="admin", estado="activo")
        moto_id = _insert_user(moto_email, rol="motorizado", estado="activo")
        cliente_id = _insert_user(cliente_email, rol="cliente", estado="activo")

        numero = f"BL-9925{uuid.uuid4().hex[:4].upper()}"
        _seed_pedido_con_historial(
            numero=numero,
            cliente_id=cliente_id,
            admin_id=admin_id,
            motorizado_id=moto_id,
        )

        async with make_client() as client:
            for actor_email in (admin_email, moto_email):
                headers = await _login_headers(client, actor_email)
                resp = await client.get(_historial_url(numero), headers=headers)
                assert resp.status_code == 200, resp.text

                rows = resp.json()
                assert isinstance(rows, list)
                assert len(rows) == 3

                by_estado = {r["estado_nuevo"]: r for r in rows}

                # Campos backwards-compatible presentes
                for r in rows:
                    assert "estado_anterior" in r
                    assert "estado_nuevo" in r
                    assert "usuario_id" in r
                    assert "timestamp" in r
                    assert "usuario_email" in r
                    assert "usuario_rol" in r

                # Transición automática (usuario_id = None -> usuario_email/rol = None)
                row_sistema = by_estado["Registrado"]
                assert row_sistema["usuario_id"] is None
                assert row_sistema["usuario_email"] is None
                assert row_sistema["usuario_rol"] is None

                # Transición por admin
                row_admin = by_estado["Preparando producto"]
                assert row_admin["usuario_id"] == admin_id
                assert row_admin["usuario_email"] == admin_email
                assert row_admin["usuario_rol"] == "admin"

                # Transición por motorizado
                row_moto = by_estado["En camino"]
                assert row_moto["usuario_id"] == moto_id
                assert row_moto["usuario_email"] == moto_email
                assert row_moto["usuario_rol"] == "motorizado"
