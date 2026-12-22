"""Pruebas de caja negra Backend para HU-12 (Gestion administrativa de usuarios y roles RBAC,
segregacion de staff, delta LPDP en HU-01 y remediacion S-05 / S-08).

Fuente de verdad: `contratos/CONTRATO-HU-12.md` (v1.0, Aprobado 2026-12-14).

Reglas de diseno:
- Todas las pruebas ejercitan la interfaz observable del contrato (API REST `/api/v1/*`,
  esquema MySQL post-migracion 0008, cola RabbitMQ `email.auth`, logs JSON estructurados
  y CLI `python -m src.modules.despacho.seed`), sin importar ni acoplarse a detalles internos
  de la implementacion del DEV.
- Todos los registros creados usan el prefijo `hu12.` para limpieza segura sin afectar el
  seed ni otras suites de regresion.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import logging
import os
import socket
import subprocess
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

import bcrypt
import httpx
from httpx import ASGITransport
import pymysql
import pytest

# ---------------------------------------------------------------------------
# Semilla RBAC de sesion (coherente con setdefault de suites HU-08..HU-11)
# ---------------------------------------------------------------------------
os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("SEED_RBAC_USERS", "true")

ADMIN_EMAIL = os.environ.setdefault("SEED_ADMIN_EMAIL", "hu12.admin@ejemplo.com")
os.environ.setdefault("SEED_ADMIN_PASSWORD", "Admin12345!")
MOTORIZADO_EMAIL = os.environ.setdefault("SEED_MOTORIZADO_EMAIL", "hu12.motorizado@ejemplo.com")
os.environ.setdefault("SEED_MOTORIZADO_PASSWORD", "Moto12345!")

ADMIN_PASSWORD = os.environ["SEED_ADMIN_PASSWORD"]
MOTORIZADO_PASSWORD = os.environ["SEED_MOTORIZADO_PASSWORD"]

# ---------------------------------------------------------------------------
# Nombres que no se negocian (CONTRATO-HU-12.md §Nombres que no se negocian)
# ---------------------------------------------------------------------------
USUARIOS = "/api/v1/backoffice/usuarios"
PERFILES = "/api/v1/backoffice/perfiles"
REGISTRO = "/api/v1/auth/registro"
ACTIVAR = "/api/v1/auth/activar"
LOGIN = "/api/v1/auth/login"
ME = "/api/v1/auth/me"
RESTABLECER = "/api/v1/auth/restablecer"
CAMBIAR_CONTRASENA = "/api/v1/auth/cambiar-contrasena"

DESPACHO_MOTORIZADOS = "/api/v1/despacho/motorizados"
DESPACHO_ZONAS = "/api/v1/despacho/zonas"
DESPACHO_ASIGNACIONES = "/api/v1/despacho/asignaciones"
DESPACHO_PEDIDOS = "/api/v1/despacho/pedidos"
DESPACHO_PENDIENTES = "/api/v1/despacho/pedidos/pendientes"
DESPACHO_MIOS = "/api/v1/despacho/pedidos/mios"
INVENTARIO_PRODUCTOS = "/api/v1/backoffice/productos"
RECLAMOS = "/api/v1/reclamos"
REPORTES_VENTAS = "/api/v1/backoffice/reportes/ventas"
REPORTES_BALANCE = "/api/v1/backoffice/reportes/pedidos-balance"
REPORTES_CRITICO = "/api/v1/backoffice/reportes/inventario-critico"
PAGOS = "/api/v1/pagos"
OCR_RECETAS = "/api/v1/ocr/recetas"
CARRITO = "/api/v1/carrito"

COLA_EMAIL_AUTH = "email.auth"
EVENTO_ACTIVACION = "auth.activacion_solicitada"
EVENTO_RECUPERACION = "auth.recuperacion_solicitada"

PERFILES_ORDEN_FIJO = [
    "admin",
    "supervisor",
    "farmaceutico",
    "operador",
    "motorizado",
    "cliente",
]
PERFILES_STAFF = {"admin", "supervisor", "farmaceutico", "operador", "motorizado"}
ESTADOS_VALIDOS = {"pendiente_activacion", "activo", "suspendido"}
CLAVES_USUARIO_ADMIN = {
    "id",
    "email",
    "rol",
    "estado",
    "debe_cambiar_password",
    "creado_en",
    "actualizado_en",
    "creado_por",
}
CLAVES_PERFIL = {
    "codigo",
    "nombre",
    "categoria",
    "alta_desde_backoffice",
    "rol_editable",
    "modulos_habilitados",
    "descripcion",
}

MSG_NO_AUTENTICADO = "No autenticado o token inválido."
MSG_SOLO_ADMIN = "Acceso restringido a administradores."
MSG_FORBIDDEN_REPORTES = "Acceso restringido al personal autorizado de reportería."
MSG_FORBIDDEN_DESPACHO = "No tienes permisos para realizar esta operación."
MSG_FORBIDDEN_INVENTARIO = "Acceso restringido a operadores de inventario y administradores."
MSG_FORBIDDEN_INSPECCION = (
    "Solo el personal de reparto o administración puede registrar inspecciones en campo."
)
MSG_DEBE_CAMBIAR_PW = "Debes cambiar tu contraseña inicial antes de operar en el sistema."
MSG_EMAIL_DUPLICADO = "El correo electrónico ya se encuentra registrado."
MSG_USUARIO_NO_ENCONTRADO = "Usuario no encontrado."
MSG_CLIENTE_INMUTABLE = "El rol de las cuentas cliente es inmutable y no puede modificarse."
MSG_AUTO_LOCKOUT = (
    "Protección anti-lockout: no puedes suspender ni cambiar el rol de tu propia cuenta de administrador."
)
MSG_ULTIMO_ADMIN = (
    "Protección anti-lockout: debe existir al menos un administrador activo en el sistema."
)
MSG_PENDIENTE_NO_REACTIVABLE = (
    "Una cuenta pendiente de activación debe activarse mediante su enlace de activación."
)
MSG_PATCH_VACIO = "Debe indicar al menos el perfil o el estado a actualizar."
MSG_PW_DEBIL = (
    "La contraseña debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas y números."
)
MSG_PW_IGUAL_INICIAL = "La nueva contraseña debe ser distinta a la contraseña inicial."
MSG_SIN_CAMBIO_PENDIENTE = "No tienes un cambio obligatorio de contraseña pendiente."
MSG_REENVIAR_OK = "Enlace de activación reenviado correctamente."
MSG_RECUPERAR_OK = "Enlace de recuperación de contraseña enviado correctamente."
MSG_REENVIAR_CONFLICT = (
    "Solo se puede reenviar la activación a cuentas en estado pendiente de activación."
)
MSG_RECUPERAR_CONFLICT = (
    "Solo se puede enviar recuperación de contraseña a cuentas en estado activo."
)
MSG_REENVIAR_429 = (
    "Límite de envíos alcanzado: espera 15 minutos entre reenvíos (máximo 3 por cada 24 horas)."
)
MSG_RECUPERAR_429 = (
    "Límite de envíos alcanzado: espera 15 minutos entre envíos (máximo 3 por cada 24 horas)."
)
MSG_LPDP_REQUERIDO = (
    "Debes aceptar el uso de tu información personal (LPDP) para continuar con el registro."
)
MSG_MOTORIZADO_NO_ENCONTRADO = "Motorizado no encontrado."
MSG_CUENTA_SUSPENDIDA = "Cuenta suspendida. Por favor, contacte a soporte."
MSG_ACTIVACION_INVALIDA = "El enlace de activación es inválido o ha expirado."
MSG_RECUPERACION_INVALIDA = "El enlace de recuperación es inválido o ha expirado."
MSG_RESTABLECER_OK = "Contraseña restablecida exitosamente. Ya puedes iniciar sesión."
MSG_RATE_LIMIT = "Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos."
MSG_REGISTRO_OK = "Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón."

PW_INICIAL = "Inicial2026!"
PW_DEFINITIVA = "Definitiva2026!"
EMAIL_PREFIX = "hu12.case."
BACKEND_DIR = Path(__file__).resolve().parent.parent


# ---------------------------------------------------------------------------
# Helpers MySQL, RabbitMQ, JWT y HTTP (caja negra)
# ---------------------------------------------------------------------------
def _unique_email(tag: str = "usr") -> str:
    return f"{EMAIL_PREFIX}{tag}.{uuid.uuid4().hex[:10]}@boticalaluz.pe"


def _db_connect():
    return pymysql.connect(
        host=os.environ.get("MYSQL_HOST", "127.0.0.1"),
        port=int(os.environ.get("MYSQL_PORT", "3306")),
        user=os.environ.get("MYSQL_USER", "test_user"),
        password=os.environ.get("MYSQL_PASSWORD", "test_password"),
        database=os.environ.get("MYSQL_DB", "test_botica"),
        autocommit=True,
    )


def _decode_jwt_payload(token: str) -> dict:
    parts = token.split(".")
    assert len(parts) == 3, f"JWT malformado: {token!r}"
    padded = parts[1] + "=" * (-len(parts[1]) % 4)
    return json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))


def _get_token_table_name() -> str:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'token_hash' "
                "LIMIT 1"
            )
            row = cur.fetchone()
            assert row, "No se encontro la tabla de tokens (columna token_hash) en MySQL"
            return str(row[0])
    finally:
        conn.close()


def _get_user_row(email: str | None = None, user_id: int | None = None) -> dict | None:
    conn = _db_connect()
    try:
        with conn.cursor(pymysql.cursors.DictCursor) as cur:
            if user_id is not None:
                cur.execute("SELECT * FROM usuarios WHERE id = %s", (user_id,))
            else:
                cur.execute("SELECT * FROM usuarios WHERE email = %s", (email,))
            return cur.fetchone()
    finally:
        conn.close()


def _insert_direct_user(
    email: str,
    rol: str,
    estado: str = "activo",
    password: str = PW_DEFINITIVA,
    debe_cambiar_password: int = 0,
    consentimiento_datos_en: datetime | None = None,
) -> int:
    pw_hash = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO usuarios "
                "(email, password_hash, rol, estado, creado_en, consentimiento_datos_en, debe_cambiar_password, token_version) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s, 1)",
                (email, pw_hash, rol, estado, now, consentimiento_datos_en, debe_cambiar_password),
            )
            return int(cur.lastrowid)
    finally:
        conn.close()


def _insert_verification_token(
    usuario_id: int,
    tipo: str,
    ttl_hours: int = 24,
    created_offset_minutes: int = 0,
) -> str:
    """Inserta un token de verificacion SHA-256 (ADR-0003/ADR-0017) sin depender de AMQP."""
    raw_token = str(uuid.uuid4())
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    creado_en = now + timedelta(minutes=created_offset_minutes)
    expira_en = creado_en + timedelta(hours=ttl_hours)
    token_table = _get_token_table_name()
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"INSERT INTO `{token_table}` "
                "(usuario_id, token_hash, tipo, expira_en, usado_en, creado_en) "
                "VALUES (%s, %s, %s, %s, NULL, %s)",
                (usuario_id, token_hash, tipo, expira_en, creado_en),
            )
    finally:
        conn.close()
    return raw_token


def _get_user_tokens(usuario_id: int, tipo: str) -> list[dict]:
    token_table = _get_token_table_name()
    conn = _db_connect()
    try:
        with conn.cursor(pymysql.cursors.DictCursor) as cur:
            cur.execute(
                f"SELECT * FROM `{token_table}` WHERE usuario_id = %s AND tipo = %s ORDER BY id ASC",
                (usuario_id, tipo),
            )
            return list(cur.fetchall())
    finally:
        conn.close()


def _cleanup_hu12_users() -> None:
    conn = _db_connect()
    try:
        token_table = None
        with conn.cursor() as cur:
            cur.execute(
                "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'token_hash' LIMIT 1"
            )
            row = cur.fetchone()
            if row:
                token_table = str(row[0])

            cur.execute("SET FOREIGN_KEY_CHECKS=0")
            cur.execute(
                "SELECT id FROM usuarios WHERE email LIKE %s AND email NOT IN (%s, %s)",
                (f"{EMAIL_PREFIX}%", ADMIN_EMAIL, MOTORIZADO_EMAIL),
            )
            ids = [int(r[0]) for r in cur.fetchall()]
            if ids:
                placeholders = ",".join(["%s"] * len(ids))
                if token_table:
                    cur.execute(
                        f"DELETE FROM `{token_table}` WHERE usuario_id IN ({placeholders})",
                        ids,
                    )
                cur.execute(
                    f"DELETE FROM usuarios WHERE id IN ({placeholders})",
                    ids,
                )
            cur.execute("SET FOREIGN_KEY_CHECKS=1")
    finally:
        conn.close()


def _rabbitmq_available() -> bool:
    url = os.environ.get("RABBITMQ_URL", "amqp://guest:guest@127.0.0.1:5672/")
    parsed = urlparse(url)
    host = parsed.hostname or "127.0.0.1"
    port = parsed.port or 5672
    try:
        with socket.create_connection((host, port), timeout=0.5):
            return True
    except OSError:
        return False


async def _rabbit_queue():
    import aio_pika

    url = os.environ.get("RABBITMQ_URL", "amqp://guest:guest@localhost:5672/")
    connection = await aio_pika.connect_robust(url)
    channel = await connection.channel()
    queue = await channel.declare_queue(COLA_EMAIL_AUTH, durable=True)
    return connection, channel, queue


async def _purge_email_queue() -> None:
    connection, _, queue = await _rabbit_queue()
    try:
        await queue.purge()
    finally:
        await connection.close()


async def _consume_email_event(timeout: float = 5.0) -> dict:
    connection, _, queue = await _rabbit_queue()
    try:
        async with queue.iterator(timeout=1) as iterator:
            message = await asyncio.wait_for(iterator.__anext__(), timeout=timeout)
            async with message.process():
                return json.loads(message.body)
    finally:
        await connection.close()


@pytest.fixture
def make_client(app):
    def _make():
        host = f"hu12-{uuid.uuid4().hex}"
        transport = ASGITransport(app=app, client=(host, 50000))
        return httpx.AsyncClient(transport=transport, base_url="http://testserver")

    return _make


@pytest.fixture(autouse=True)
def clean_hu12_records(default_env):
    yield
    _cleanup_hu12_users()


async def _login_api(client: httpx.AsyncClient, email: str, password: str) -> dict:
    resp = await client.post(LOGIN, json={"email": email, "password": password})
    assert resp.status_code == 200, f"Login fallo para {email}: {resp.status_code} {resp.text}"
    return resp.json()


async def _seeded_admin_session(make_client) -> tuple[httpx.AsyncClient, dict[str, str], dict]:
    async with make_client() as login_client:
        body = await _login_api(login_client, ADMIN_EMAIL, ADMIN_PASSWORD)
    return make_client(), {"Authorization": f"Bearer {body['access_token']}"}, body["usuario"]


async def _create_ready_staff(
    make_client,
    admin_client: httpx.AsyncClient,
    admin_headers: dict[str, str],
    rol: str,
    email: str | None = None,
) -> dict:
    """Crea staff por API publica y completa su cambio obligatorio de clave (DA-02 A)."""
    email = email or _unique_email(rol)
    created = await admin_client.post(
        USUARIOS,
        json={"email": email, "rol": rol, "password_inicial": PW_INICIAL},
        headers=admin_headers,
    )
    assert created.status_code == 201, f"Alta staff {rol} fallo: {created.text}"
    user_data = created.json()

    async with make_client() as setup_client:
        first_login = await _login_api(setup_client, email, PW_INICIAL)
        changed = await setup_client.post(
            CAMBIAR_CONTRASENA,
            json={"nueva_password": PW_DEFINITIVA},
            headers={"Authorization": f"Bearer {first_login['access_token']}"},
        )
        assert changed.status_code == 200, f"Cambio clave {rol} fallo: {changed.text}"
        body = changed.json()
    return {
        "id": user_data["id"],
        "email": email,
        "rol": rol,
        "client": make_client(),
        "token": body["access_token"],
        "headers": {"Authorization": f"Bearer {body['access_token']}"},
    }


async def _create_active_cliente(make_client, email: str | None = None) -> dict:
    """Crea un cliente activo autenticado por API sin requerir RabbitMQ para tests no-AMQP."""
    email = email or _unique_email("cli")
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    _insert_direct_user(
        email=email,
        rol="cliente",
        estado="activo",
        password=PW_DEFINITIVA,
        debe_cambiar_password=0,
        consentimiento_datos_en=now,
    )
    async with make_client() as login_client:
        body = await _login_api(login_client, email, PW_DEFINITIVA)
    return {
        "id": body["usuario"]["id"],
        "email": email,
        "rol": "cliente",
        "client": make_client(),
        "token": body["access_token"],
        "headers": {"Authorization": f"Bearer {body['access_token']}"},
    }


def _collect_json_logs(caplog) -> list[dict]:
    parsed: list[dict] = []
    for record in caplog.records:
        msg = record.getMessage()
        entry: dict = {}
        try:
            obj = json.loads(msg)
            if isinstance(obj, dict):
                entry.update(obj)
        except (ValueError, TypeError):
            entry["message"] = msg
        for attr in (
            "correlation_id",
            "accion",
            "actor_id",
            "usuario_objetivo_id",
            "rol",
            "rol_anterior",
            "rol_nuevo",
            "estado",
        ):
            if hasattr(record, attr) and attr not in entry:
                entry[attr] = getattr(record, attr)
        parsed.append(entry)
    return parsed


# ===========================================================================
# §1. Migracion Alembic 0008 (ADR-0003 v2)
# ===========================================================================
class TestMigracionAlembic0008:
    def test_archivo_migracion_0008_existe_con_revisiones_exactas(self):
        migration = BACKEND_DIR / "alembic" / "versions" / "0008_extend_usuarios_rbac_lpdp.py"
        assert migration.is_file(), f"Falta archivo de migracion: {migration}"
        text = migration.read_text(encoding="utf-8")
        assert 'revision = "0008"' in text or "revision = '0008'" in text or 'revision: str = "0008"' in text
        assert 'down_revision = "0007"' in text or "down_revision = '0007'" in text or 'down_revision: str | None = "0007"' in text or "down_revision: Union" in text

    def test_esquema_mysql_tiene_5_columnas_fk_indice_y_no_crea_tablas_dinamicas(self, default_env):
        conn = _db_connect()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT COLUMN_NAME, IS_NULLABLE, COLUMN_DEFAULT "
                    "FROM INFORMATION_SCHEMA.COLUMNS "
                    "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios'"
                )
                cols = {r[0]: (r[1], r[2]) for r in cur.fetchall()}

                for col in (
                    "consentimiento_datos_en",
                    "debe_cambiar_password",
                    "token_version",
                    "creado_por",
                    "actualizado_en",
                ):
                    assert col in cols, f"Falta columna '{col}' en tabla usuarios tras migracion 0008"

                assert cols["consentimiento_datos_en"][0] == "YES"
                assert cols["debe_cambiar_password"][0] == "NO"
                assert cols["token_version"][0] == "NO"
                assert cols["creado_por"][0] == "YES"
                assert cols["actualizado_en"][0] == "YES"

                # FK fk_usuarios_creado_por -> usuarios(id) ON DELETE SET NULL
                cur.execute(
                    "SELECT rc.CONSTRAINT_NAME, rc.DELETE_RULE, kcu.COLUMN_NAME, kcu.REFERENCED_TABLE_NAME "
                    "FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc "
                    "JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu "
                    "  ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA "
                    " AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME "
                    "WHERE rc.CONSTRAINT_SCHEMA = DATABASE() "
                    "  AND rc.TABLE_NAME = 'usuarios' "
                    "  AND rc.CONSTRAINT_NAME = 'fk_usuarios_creado_por'"
                )
                fk = cur.fetchone()
                assert fk is not None, "Falta FK fk_usuarios_creado_por en usuarios"
                assert fk[1] == "SET NULL"
                assert fk[2] == "creado_por"
                assert fk[3] == "usuarios"

                # Indice compuesto ix_usuarios_rol_estado sobre (rol, estado)
                cur.execute(
                    "SELECT COLUMN_NAME, SEQ_IN_INDEX "
                    "FROM INFORMATION_SCHEMA.STATISTICS "
                    "WHERE TABLE_SCHEMA = DATABASE() "
                    "  AND TABLE_NAME = 'usuarios' "
                    "  AND INDEX_NAME = 'ix_usuarios_rol_estado' "
                    "ORDER BY SEQ_IN_INDEX ASC"
                )
                idx_cols = [r[0] for r in cur.fetchall()]
                assert idx_cols == ["rol", "estado"], f"Indice ix_usuarios_rol_estado incorrecto: {idx_cols}"

                # Prohibido crear roles_permisos o auditoria_usuarios (ADR-0003 v2)
                cur.execute(
                    "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES "
                    "WHERE TABLE_SCHEMA = DATABASE() "
                    "  AND TABLE_NAME IN ('roles_permisos', 'auditoria_usuarios')"
                )
                forbidden = [r[0] for r in cur.fetchall()]
                assert forbidden == [], f"No deben existir tablas prohibidas: {forbidden}"
        finally:
            conn.close()

    def test_insercion_historica_conserva_defaults_de_migracion_0008(self, default_env):
        email = _unique_email("hist0008")
        pw_hash = bcrypt.hashpw(PW_DEFINITIVA.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        conn = _db_connect()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO usuarios (email, password_hash, rol, estado, creado_en) "
                    "VALUES (%s, %s, 'cliente', 'activo', %s)",
                    (email, pw_hash, now),
                )
        finally:
            conn.close()

        row = _get_user_row(email=email)
        assert row is not None
        assert row["consentimiento_datos_en"] is None
        assert int(row["debe_cambiar_password"]) == 0
        assert int(row["token_version"]) == 1
        assert row["creado_por"] is None
        assert row["actualizado_en"] is None


# ===========================================================================
# §2. Revalidacion inmediata contra MySQL (S-05 / DA-03 A1) y JWT (tv)
# ===========================================================================
class TestRevalidacionS05YJwt:
    async def test_jwt_login_contiene_claims_sub_rol_scopes_tv_iat_exp(self, make_client):
        admin_client, _, admin_user = await _seeded_admin_session(make_client)
        async with admin_client:
            login = await _login_api(admin_client, ADMIN_EMAIL, ADMIN_PASSWORD)
            claims = _decode_jwt_payload(login["access_token"])
            row = _get_user_row(user_id=admin_user["id"])

            assert claims["sub"] == str(admin_user["id"])
            assert claims["rol"] == "admin"
            assert claims["scopes"] == ["admin"]
            assert isinstance(claims["tv"], int)
            assert claims["tv"] == int(row["token_version"])
            assert "iat" in claims and "exp" in claims

    async def test_token_ausente_o_malformado_retorna_401(self, make_client):
        async with make_client() as client:
            for url in (ME, USUARIOS, PERFILES):
                r_none = await client.get(url)
                assert r_none.status_code == 401, f"{url}: {r_none.text}"
                assert r_none.json() == {"detail": MSG_NO_AUTENTICADO}

                r_bad = await client.get(url, headers={"Authorization": "Bearer token.invalido.hu12"})
                assert r_bad.status_code == 401, f"{url}: {r_bad.text}"
                assert r_bad.json() == {"detail": MSG_NO_AUTENTICADO}

    async def test_usuario_inexistente_en_mysql_con_jwt_bien_firmado_retorna_401(self, make_client):
        email = _unique_email("ghost")
        uid = _insert_direct_user(email, rol="admin", estado="activo")
        async with make_client() as client:
            login = await _login_api(client, email, PW_DEFINITIVA)
            headers = {"Authorization": f"Bearer {login['access_token']}"}

            # Borrar usuario en BD manteniendo el JWT bien firmado
            conn = _db_connect()
            try:
                with conn.cursor() as cur:
                    cur.execute("DELETE FROM usuarios WHERE id = %s", (uid,))
            finally:
                conn.close()

            resp = await client.get(ME, headers=headers)
            assert resp.status_code == 401, resp.text
            assert resp.json() == {"detail": MSG_NO_AUTENTICADO}

    async def test_revocacion_inmediata_s05_por_suspension_en_los_7_puntos_protegidos(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            # Crear un admin secundario para tener acceso valido a todos los modulos antes de suspenderlo
            target = await _create_ready_staff(make_client, admin_client, admin_headers, rol="admin")
            async with target["client"]:
                # Confirmar que su JWT funciona antes de la suspension
                me_ok = await target["client"].get(ME, headers=target["headers"])
                assert me_ok.status_code == 200, me_ok.text

                # Suspender cuenta -> revocacion inmediata S-05 (0 min ventana)
                susp = await admin_client.patch(
                    f"{USUARIOS}/{target['id']}",
                    json={"estado": "suspendido"},
                    headers=admin_headers,
                )
                assert susp.status_code == 200, susp.text

                # Verificar 401 en los 7 puntos protegidos del contrato §2
                protected_calls = [
                    ("GET", ME),
                    ("GET", USUARIOS),
                    ("GET", PERFILES),
                    ("GET", DESPACHO_PEDIDOS),
                    ("GET", INVENTARIO_PRODUCTOS),
                    ("GET", RECLAMOS),
                    ("GET", REPORTES_BALANCE),
                    ("GET", f"{PAGOS}/pi_inexistente_s05"),
                    ("POST", OCR_RECETAS),
                    ("GET", CARRITO),
                ]
                for method, url in protected_calls:
                    resp = await target["client"].request(method, url, headers=target["headers"])
                    assert resp.status_code == 401, (
                        f"S-05 fallo en {method} {url}: esperaba 401, obtuvo {resp.status_code} ({resp.text})"
                    )
                    assert resp.json() == {"detail": MSG_NO_AUTENTICADO}

                # Carrito SIN Bearer sigue operando como guest (200 OK)
                guest_cart = await target["client"].get(CARRITO)
                assert guest_cart.status_code == 200, guest_cart.text

    async def test_token_revocado_por_incremento_de_token_version_retorna_401(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            staff = await _create_ready_staff(make_client, admin_client, admin_headers, rol="operador")
            old_headers = staff["headers"]

            async with staff["client"]:
                # Cambio de rol incrementa token_version += 1
                patch = await admin_client.patch(
                    f"{USUARIOS}/{staff['id']}",
                    json={"rol": "farmaceutico"},
                    headers=admin_headers,
                )
                assert patch.status_code == 200, patch.text

                # El JWT anterior (tv antiguo) queda revocado de inmediato
                for url in (ME, REPORTES_BALANCE, DESPACHO_PEDIDOS):
                    r = await staff["client"].get(url, headers=old_headers)
                    assert r.status_code == 401, f"{url}: {r.text}"
                    assert r.json() == {"detail": MSG_NO_AUTENTICADO}

    async def test_debe_cambiar_password_permite_me_y_bloquea_endpoints_operativos_con_403(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            email = _unique_email("pwlock")
            created = await admin_client.post(
                USUARIOS,
                json={"email": email, "rol": "admin", "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert created.status_code == 201, created.text

            async with make_client() as staff_client:
                login = await _login_api(staff_client, email, PW_INICIAL)
                assert login["usuario"]["debe_cambiar_password"] is True
                headers = {"Authorization": f"Bearer {login['access_token']}"}

                # GET /auth/me permitido para hidratacion tras F5
                me_resp = await staff_client.get(ME, headers=headers)
                assert me_resp.status_code == 200, me_resp.text
                assert me_resp.json()["debe_cambiar_password"] is True
                assert me_resp.json()["estado"] == "activo"

                # Endpoints operativos bloqueados con 403 exacto
                for url in (
                    USUARIOS,
                    PERFILES,
                    DESPACHO_PEDIDOS,
                    INVENTARIO_PRODUCTOS,
                    RECLAMOS,
                    REPORTES_BALANCE,
                    CARRITO,
                ):
                    r = await staff_client.get(url, headers=headers)
                    assert r.status_code == 403, f"{url}: esperaba 403, obtuvo {r.status_code} ({r.text})"
                    assert r.json() == {"detail": MSG_DEBE_CAMBIAR_PW}

    async def test_s05_valida_rol_vigente_en_mysql_no_solo_claim_del_jwt(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            staff = await _create_ready_staff(make_client, admin_client, admin_headers, rol="admin")
            async with staff["client"]:
                # Simular rol desfasado en BD sin incrementar token_version
                conn = _db_connect()
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            "UPDATE usuarios SET rol = 'supervisor' WHERE id = %s",
                            (staff["id"],),
                        )
                finally:
                    conn.close()

                # El JWT todavia dice rol='admin', pero BD dice 'supervisor' -> 403
                r = await staff["client"].get(USUARIOS, headers=staff["headers"])
                assert r.status_code == 403, r.text
                assert r.json() == {"detail": MSG_SOLO_ADMIN}


# ===========================================================================
# §3. Catalogo de Perfiles y Matriz RBAC Operativa (PA-10, DA-04 A, H-01, H-04)
# ===========================================================================
class TestPerfilesYMatrizRBAC:
    async def test_catalogo_perfiles_admin_orden_y_esquema_exacto(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            resp = await admin_client.get(PERFILES, headers=admin_headers)
            assert resp.status_code == 200, resp.text
            body = resp.json()
            assert set(body.keys()) == {"items"}

            items = body["items"]
            assert [p["codigo"] for p in items] == PERFILES_ORDEN_FIJO

            for p in items:
                assert set(p.keys()) == CLAVES_PERFIL
                assert isinstance(p["nombre"], str) and p["nombre"]
                assert isinstance(p["descripcion"], str) and p["descripcion"]
                assert isinstance(p["modulos_habilitados"], list) and len(p["modulos_habilitados"]) > 0
                if p["codigo"] == "cliente":
                    assert p["categoria"] == "externo"
                    assert p["alta_desde_backoffice"] is False
                    assert p["rol_editable"] is False
                else:
                    assert p["categoria"] == "staff"
                    assert p["alta_desde_backoffice"] is True
                    assert p["rol_editable"] is True

    async def test_crud_dinamico_perfiles_no_existe(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            for method, url in (
                ("POST", PERFILES),
                ("PUT", f"{PERFILES}/admin"),
                ("PATCH", f"{PERFILES}/admin"),
                ("DELETE", f"{PERFILES}/admin"),
            ):
                r = await admin_client.request(
                    method, url, json={"codigo": "nuevo"}, headers=admin_headers
                )
                assert r.status_code in (404, 405), f"{method} {url} devolvio {r.status_code}"

    async def test_matriz_rbac_completa_6_roles_pa10_da04_h01(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            supervisor = await _create_ready_staff(make_client, admin_client, admin_headers, "supervisor")
            farmaceutico = await _create_ready_staff(make_client, admin_client, admin_headers, "farmaceutico")
            operador = await _create_ready_staff(make_client, admin_client, admin_headers, "operador")
            motorizado = await _create_ready_staff(make_client, admin_client, admin_headers, "motorizado")
            cliente = await _create_active_cliente(make_client)

            sessions = {
                "admin": (admin_client, admin_headers),
                "supervisor": (supervisor["client"], supervisor["headers"]),
                "farmaceutico": (farmaceutico["client"], farmaceutico["headers"]),
                "operador": (operador["client"], operador["headers"]),
                "motorizado": (motorizado["client"], motorizado["headers"]),
                "cliente": (cliente["client"], cliente["headers"]),
            }

            try:
                # 1. Usuarios y Perfiles -> exclusivo admin
                for rol, (cli, hdr) in sessions.items():
                    for url in (USUARIOS, PERFILES):
                        r = await cli.get(url, headers=hdr)
                        if rol == "admin":
                            assert r.status_code == 200, f"{rol} {url}: {r.text}"
                        else:
                            assert r.status_code == 403, f"{rol} {url}: {r.status_code}"
                            assert r.json() == {"detail": MSG_SOLO_ADMIN}

                # 2. Despacho Backoffice (motorizados, zonas) -> admin, farmaceutico
                for rol, (cli, hdr) in sessions.items():
                    for url in (DESPACHO_MOTORIZADOS, DESPACHO_ZONAS):
                        r = await cli.get(url, headers=hdr)
                        if rol in ("admin", "farmaceutico"):
                            assert r.status_code == 200, f"{rol} {url}: {r.text}"
                        else:
                            assert r.status_code == 403, f"{rol} {url}: {r.status_code}"
                            assert r.json() == {"detail": MSG_FORBIDDEN_DESPACHO}

                # 3. Despacho Consulta (pedidos) -> admin, farmaceutico, motorizado
                for rol, (cli, hdr) in sessions.items():
                    r = await cli.get(DESPACHO_PEDIDOS, headers=hdr)
                    if rol in ("admin", "farmaceutico", "motorizado"):
                        assert r.status_code == 200, f"{rol} pedidos: {r.text}"
                    else:
                        assert r.status_code == 403, f"{rol} pedidos: {r.status_code}"

                # 4. Despacho Campo (H-01) -> exclusivo motorizado
                for rol, (cli, hdr) in sessions.items():
                    for url in (f"{DESPACHO_PENDIENTES}?zona_id=1", DESPACHO_MIOS):
                        r = await cli.get(url, headers=hdr)
                        if rol == "motorizado":
                            assert r.status_code == 200, f"{rol} {url}: {r.text}"
                        else:
                            assert r.status_code == 403, f"H-01 {rol} {url}: {r.status_code}"

                # 5. Inventario -> admin, operador
                for rol, (cli, hdr) in sessions.items():
                    r = await cli.get(INVENTARIO_PRODUCTOS, headers=hdr)
                    if rol in ("admin", "operador"):
                        assert r.status_code == 200, f"{rol} inventario: {r.text}"
                    else:
                        assert r.status_code == 403, f"{rol} inventario: {r.status_code}"
                        assert r.json() == {"detail": MSG_FORBIDDEN_INVENTARIO}

                # 6. Reclamos Consulta (DA-04 A) -> cliente, motorizado, admin, farmaceutico, operador (NO supervisor)
                for rol, (cli, hdr) in sessions.items():
                    r = await cli.get(RECLAMOS, headers=hdr)
                    if rol == "supervisor":
                        assert r.status_code == 403, f"supervisor reclamos: {r.status_code}"
                    else:
                        assert r.status_code == 200, f"{rol} reclamos: {r.text}"

                # 7. Reclamos Inspeccion en campo (DA-04 A) -> motorizado, admin (NO farmaceutico/operador/supervisor/cliente)
                for rol, (cli, hdr) in sessions.items():
                    r = await cli.post(
                        f"{RECLAMOS}/999999/inspeccion-campo",
                        json={"resultado": "aprobado", "observaciones": "test"},
                        headers=hdr,
                    )
                    if rol in ("motorizado", "admin"):
                        assert r.status_code != 403, f"{rol} no debe recibir 403 en inspeccion-campo"
                    else:
                        assert r.status_code == 403, f"DA-04 A {rol} inspeccion-campo: {r.status_code}"
                        assert r.json() == {"detail": MSG_FORBIDDEN_INSPECCION}

                # 8. Reclamos Registro cliente -> exclusivo cliente
                for rol, (cli, hdr) in sessions.items():
                    if rol == "cliente":
                        continue
                    r = await cli.post(RECLAMOS, headers=hdr)
                    assert r.status_code == 403, f"{rol} POST /reclamos debe ser 403: {r.status_code}"

                # 8b. Reclamos Cero Reembolsos (DA-04 A) -> farmaceutico y operador acceden al bloqueo 400/405, supervisor 403
                for rol in ("farmaceutico", "operador"):
                    cli, hdr = sessions[rol]
                    r = await cli.post(f"{RECLAMOS}/999999/reembolso", headers=hdr)
                    assert r.status_code in (400, 404, 405), (
                        f"DA-04 A {rol} POST /reembolso no debe recibir 403: obtuvo {r.status_code}"
                    )
                sup_cli, sup_hdr = sessions["supervisor"]
                r_sup_reem = await sup_cli.post(f"{RECLAMOS}/999999/reembolso", headers=sup_hdr)
                assert r_sup_reem.status_code == 403, f"supervisor /reembolso debe ser 403: {r_sup_reem.status_code}"

                # 9. Reporteria Backoffice (PA-10 / MD-02 A) -> admin, supervisor, farmaceutico, operador
                for rol, (cli, hdr) in sessions.items():
                    for url in (REPORTES_VENTAS, REPORTES_BALANCE, REPORTES_CRITICO):
                        r = await cli.get(url, headers=hdr)
                        if rol in ("admin", "supervisor", "farmaceutico", "operador"):
                            assert r.status_code == 200, f"{rol} {url}: {r.text}"
                        else:
                            assert r.status_code == 403, f"{rol} {url}: {r.status_code}"
                            assert r.json() == {"detail": MSG_FORBIDDEN_REPORTES}
            finally:
                for s in (supervisor, farmaceutico, operador, motorizado, cliente):
                    await s["client"].aclose()

    async def test_h04_asignacion_despacho_rechaza_motorizado_suspendido_con_404(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            moto = await _create_ready_staff(make_client, admin_client, admin_headers, "motorizado")
            await moto["client"].aclose()
            cliente_id = _insert_direct_user(_unique_email("h04.cli"), rol="cliente", estado="activo")

            # Suspender al motorizado
            susp = await admin_client.patch(
                f"{USUARIOS}/{moto['id']}",
                json={"estado": "suspendido"},
                headers=admin_headers,
            )
            assert susp.status_code == 200, susp.text

            # Obtener una zona valida
            zonas_resp = await admin_client.get(DESPACHO_ZONAS, headers=admin_headers)
            assert zonas_resp.status_code == 200, zonas_resp.text
            zonas = zonas_resp.json()
            zona_list = zonas["items"] if isinstance(zonas, dict) and "items" in zonas else zonas
            zona_id = int(zona_list[0].get("zona_id", zona_list[0].get("id", 1))) if zona_list else 1

            # Sembrar un pedido Registrado real en la zona para aislar la validacion H-04 del motorizado
            numero_pedido = f"BL-H04-{uuid.uuid4().hex[:6].upper()}"
            sesion_id = f"hu12-h04-{uuid.uuid4().hex[:12]}"
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            conn = _db_connect()
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        "INSERT INTO sesiones (id, usuario_id, ip_address, creado_en, expira_en) "
                        "VALUES (%s, %s, %s, %s, %s)",
                        (sesion_id, cliente_id, "127.0.0.1", now, now + timedelta(hours=24)),
                    )
                    cur.execute(
                        "INSERT INTO carritos (sesion_id, estado, reserva_expira_en, creado_en, receta_id) "
                        "VALUES (%s, 'confirmado', NULL, %s, NULL)",
                        (sesion_id, now),
                    )
                    carrito_id = int(cur.lastrowid)
                    cur.execute(
                        "INSERT INTO pedidos "
                        "(numero, usuario_id, carrito_id, direccion_id, zona_id, metodo_entrega, tipo, "
                        "estado, monto, moneda, creado_en, receta_id, auditoria_receta_pendiente, "
                        "motorizado_id, asignado_en, reclamo_id) "
                        "VALUES (%s, %s, %s, NULL, %s, 'delivery', 'venta', 'Registrado', 25.00, 'PEN', %s, NULL, 0, NULL, NULL, NULL)",
                        (numero_pedido, cliente_id, carrito_id, zona_id, now),
                    )

                # Intentar asignar el pedido real al motorizado suspendido -> 404 Motorizado no encontrado.
                asig = await admin_client.post(
                    DESPACHO_ASIGNACIONES,
                    json={
                        "motorizado_id": moto["id"],
                        "zona_id": zona_id,
                        "pedido_numeros": [numero_pedido],
                    },
                    headers=admin_headers,
                )
                assert asig.status_code == 404, asig.text
                assert asig.json() == {"detail": MSG_MOTORIZADO_NO_ENCONTRADO}
            finally:
                with conn.cursor() as cur:
                    cur.execute("SET FOREIGN_KEY_CHECKS=0")
                    cur.execute("DELETE FROM pedidos WHERE numero = %s", (numero_pedido,))
                    cur.execute("DELETE FROM carritos WHERE sesion_id = %s", (sesion_id,))
                    cur.execute("DELETE FROM sesiones WHERE id = %s", (sesion_id,))
                    cur.execute("SET FOREIGN_KEY_CHECKS=1")
                conn.close()


# ===========================================================================
# §4. Listado, Detalle y Alta Administrativa Exclusiva de Staff
# ===========================================================================
class TestUsuariosListadoDetalleAlta:
    async def test_alta_staff_camino_feliz_crea_bcrypt_sin_rabbitmq_y_emite_log_json(
        self, make_client, caplog
    ):
        admin_client, admin_headers, admin_user = await _seeded_admin_session(make_client)
        rabbit_up = _rabbitmq_available()
        if rabbit_up:
            await _purge_email_queue()
        email = _unique_email("qf.alta")

        async with admin_client:
            with caplog.at_level(logging.INFO):
                resp = await admin_client.post(
                    USUARIOS,
                    json={
                        "email": email,
                        "rol": "farmaceutico",
                        "password_inicial": PW_INICIAL,
                    },
                    headers={**admin_headers, "X-Correlation-ID": "cid-hu12-alta-001"},
                )

            assert resp.status_code == 201, resp.text
            body = resp.json()
            assert set(body.keys()) == CLAVES_USUARIO_ADMIN
            assert body["email"] == email
            assert body["rol"] == "farmaceutico"
            assert body["estado"] == "activo"
            assert body["debe_cambiar_password"] is True
            assert body["creado_por"] == admin_user["id"]
            assert body["actualizado_en"] is None
            assert body["creado_en"]

            # Sin exposicion de campos sensibles o PII extra
            for forbidden in ("password_hash", "token_version", "nombre_completo", "telefono", "documento"):
                assert forbidden not in body

            # Verificacion en MySQL: bcrypt ($2b$), token_version=1, consentimiento_datos_en=NULL
            row = _get_user_row(user_id=body["id"])
            assert row is not None
            assert str(row["password_hash"]).startswith("$2b$")
            assert int(row["token_version"]) == 1
            assert int(row["debe_cambiar_password"]) == 1
            assert row["consentimiento_datos_en"] is None
            assert _get_user_tokens(body["id"], "activacion") == []

            # Auditoria JSON sin filtrar password_inicial ni password_hash
            logs_raw = "\n".join(r.getMessage() for r in caplog.records)
            assert PW_INICIAL not in logs_raw
            assert str(row["password_hash"]) not in logs_raw
            logs = _collect_json_logs(caplog)
            assert any(
                entry.get("accion") == "usuario_creado"
                and str(entry.get("usuario_objetivo_id")) == str(body["id"])
                for entry in logs
            ), f"Falta log JSON accion=usuario_creado en {logs}"

            # Si RabbitMQ esta disponible, confirmar que NO publica evento en email.auth
            if rabbit_up:
                with pytest.raises(asyncio.TimeoutError):
                    await _consume_email_event(timeout=1.5)

    async def test_alta_staff_no_publica_evento_en_cola_email_auth(self, make_client):
        if not _rabbitmq_available():
            pytest.skip("NO VERIFICADO: RabbitMQ no disponible en 127.0.0.1:5672")
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        await _purge_email_queue()
        async with admin_client:
            resp = await admin_client.post(
                USUARIOS,
                json={"email": _unique_email("qf.noamqp"), "rol": "farmaceutico", "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert resp.status_code == 201, resp.text
            with pytest.raises(asyncio.TimeoutError):
                await _consume_email_event(timeout=1.5)

    @pytest.mark.parametrize("rol", ["admin", "supervisor", "farmaceutico", "operador", "motorizado"])
    async def test_alta_acepta_los_5_perfiles_staff(self, make_client, rol: str):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            resp = await admin_client.post(
                USUARIOS,
                json={"email": _unique_email(rol), "rol": rol, "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert resp.status_code == 201, f"Alta {rol}: {resp.text}"
            assert resp.json()["rol"] == rol

    @pytest.mark.parametrize("rol_invalido", ["cliente", "superadmin", "invitado", ""])
    async def test_alta_rechaza_rol_cliente_o_invalido_con_422(self, make_client, rol_invalido: str):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        email = _unique_email("badrol")
        async with admin_client:
            resp = await admin_client.post(
                USUARIOS,
                json={"email": email, "rol": rol_invalido, "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert resp.status_code == 422, resp.text
            assert _get_user_row(email=email) is None

    async def test_alta_email_duplicado_case_insensitive_retorna_409(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        email = _unique_email("dup")
        async with admin_client:
            r1 = await admin_client.post(
                USUARIOS,
                json={"email": email, "rol": "operador", "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert r1.status_code == 201, r1.text

            r2 = await admin_client.post(
                USUARIOS,
                json={
                    "email": f"  {email.upper()}  ",
                    "rol": "farmaceutico",
                    "password_inicial": PW_INICIAL,
                },
                headers=admin_headers,
            )
            assert r2.status_code == 409, r2.text
            assert r2.json() == {"detail": MSG_EMAIL_DUPLICADO}

    @pytest.mark.parametrize("bad_email", ["", "sin-arroba", "correo@"])
    async def test_alta_email_invalido_o_vacio_retorna_422(self, make_client, bad_email: str):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            resp = await admin_client.post(
                USUARIOS,
                json={"email": bad_email, "rol": "operador", "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert resp.status_code == 422, resp.text

    @pytest.mark.parametrize("weak_pw", ["abc123", "abcdefgh", "ABCDEFGH1", "abcdefgh1", "Abc1234"])
    async def test_alta_password_debil_retorna_422_exacto(self, make_client, weak_pw: str):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            resp = await admin_client.post(
                USUARIOS,
                json={"email": _unique_email("weak"), "rol": "operador", "password_inicial": weak_pw},
                headers=admin_headers,
            )
            assert resp.status_code == 422, resp.text
            assert resp.json() == {"detail": MSG_PW_DEBIL}

    async def test_listado_filtros_paginacion_y_detalle(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        tag = uuid.uuid4().hex[:8]
        staff_email = f"{EMAIL_PREFIX}list.op.{tag}@boticalaluz.pe"
        cli_email = f"{EMAIL_PREFIX}list.cli.{tag}@boticalaluz.pe"

        async with admin_client:
            created = await admin_client.post(
                USUARIOS,
                json={"email": staff_email, "rol": "operador", "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert created.status_code == 201, created.text
            staff_id = created.json()["id"]

            # Cliente en estado pendiente_activacion (sin depender de AMQP)
            cli_id = _insert_direct_user(
                cli_email,
                rol="cliente",
                estado="pendiente_activacion",
                consentimiento_datos_en=datetime.now(timezone.utc).replace(tzinfo=None),
            )
            cli_row = _get_user_row(user_id=cli_id)
            assert cli_row is not None

            # Listado con busqueda q case-insensitive incluye staff y cliente
            res_q = await admin_client.get(
                USUARIOS,
                params={"q": f"list.{tag}".upper(), "limit": 20, "offset": 0},
                headers=admin_headers,
            )
            assert res_q.status_code == 200, res_q.text
            body_q = res_q.json()
            assert set(body_q.keys()) == {"items", "total", "limit", "offset"}
            assert body_q["limit"] == 20 and body_q["offset"] == 0

            # Busqueda acotada por tag unico -> exactamente nuestros 2 registros ordenados DESC
            res_tag = await admin_client.get(
                USUARIOS, params={"q": tag.upper()}, headers=admin_headers
            )
            assert res_tag.status_code == 200, res_tag.text
            items_tag = res_tag.json()["items"]
            assert res_tag.json()["total"] == 2
            assert [it["email"] for it in items_tag] == [cli_email, staff_email]
            for it in items_tag:
                assert set(it.keys()) == CLAVES_USUARIO_ADMIN

            # Filtro combinado rol=cliente & estado=pendiente_activacion
            res_flt = await admin_client.get(
                USUARIOS,
                params={"q": tag, "rol": "cliente", "estado": "pendiente_activacion"},
                headers=admin_headers,
            )
            assert res_flt.status_code == 200, res_flt.text
            assert res_flt.json()["total"] == 1
            assert res_flt.json()["items"][0]["email"] == cli_email

            # Sin coincidencias -> 200 lista vacia
            res_empty = await admin_client.get(
                USUARIOS,
                params={"q": f"inexistente-{uuid.uuid4().hex}"},
                headers=admin_headers,
            )
            assert res_empty.status_code == 200, res_empty.text
            assert res_empty.json()["items"] == []
            assert res_empty.json()["total"] == 0

            # Filtros invalidos -> 422
            r_bad_rol = await admin_client.get(USUARIOS, params={"rol": "inventado"}, headers=admin_headers)
            assert r_bad_rol.status_code == 422
            r_bad_est = await admin_client.get(USUARIOS, params={"estado": "borrado"}, headers=admin_headers)
            assert r_bad_est.status_code == 422

            # Detalle existente (staff y cliente) + 404 inexistente
            det_staff = await admin_client.get(f"{USUARIOS}/{staff_id}", headers=admin_headers)
            assert det_staff.status_code == 200, det_staff.text
            assert set(det_staff.json().keys()) == CLAVES_USUARIO_ADMIN
            assert det_staff.json()["email"] == staff_email

            det_cli = await admin_client.get(f"{USUARIOS}/{cli_row['id']}", headers=admin_headers)
            assert det_cli.status_code == 200, det_cli.text
            assert det_cli.json()["rol"] == "cliente"

            det_404 = await admin_client.get(f"{USUARIOS}/999999999", headers=admin_headers)
            assert det_404.status_code == 404, det_404.text
            assert det_404.json() == {"detail": MSG_USUARIO_NO_ENCONTRADO}


# ===========================================================================
# §5. Mantenimiento de Usuarios: PA-08, Baja Logica y Anti-Lockout (H-03)
# ===========================================================================
class TestUsuariosMantenimientoYAntiLockout:
    async def test_reasignacion_rol_staff_incrementa_tv_actualiza_fecha_y_loga(
        self, make_client, caplog
    ):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            staff = await _create_ready_staff(make_client, admin_client, admin_headers, "operador")
            tv_antes = int(_get_user_row(user_id=staff["id"])["token_version"])

            async with staff["client"]:
                with caplog.at_level(logging.INFO):
                    resp = await admin_client.patch(
                        f"{USUARIOS}/{staff['id']}",
                        json={"rol": "farmaceutico"},
                        headers=admin_headers,
                    )
                assert resp.status_code == 200, resp.text
                body = resp.json()
                assert body["rol"] == "farmaceutico"
                assert body["actualizado_en"] is not None

                row = _get_user_row(user_id=staff["id"])
                assert int(row["token_version"]) == tv_antes + 1

                # JWT previo revocado inmediatamente
                r_old = await staff["client"].get(ME, headers=staff["headers"])
                assert r_old.status_code == 401

                logs = _collect_json_logs(caplog)
                assert any(
                    e.get("accion") == "usuario_actualizado"
                    and e.get("rol_anterior") == "operador"
                    and e.get("rol_nuevo") == "farmaceutico"
                    for e in logs
                ), f"Falta log JSON usuario_actualizado en {logs}"

    async def test_suspension_y_reactivacion_baja_logica_preserva_registro(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            cliente = await _create_active_cliente(make_client)
            async with cliente["client"]:
                # Suspender cliente
                s = await admin_client.patch(
                    f"{USUARIOS}/{cliente['id']}",
                    json={"estado": "suspendido"},
                    headers=admin_headers,
                )
                assert s.status_code == 200, s.text
                assert s.json()["estado"] == "suspendido"
                assert s.json()["actualizado_en"] is not None

                # Registro sigue existiendo en BD y login devuelve 403 suspendida
                assert _get_user_row(user_id=cliente["id"]) is not None
                login_susp = await cliente["client"].post(
                    LOGIN, json={"email": cliente["email"], "password": PW_DEFINITIVA}
                )
                assert login_susp.status_code == 403, login_susp.text
                assert login_susp.json() == {"detail": MSG_CUENTA_SUSPENDIDA}

                # Reactivar cliente -> vuelve a poder iniciar sesion
                react = await admin_client.patch(
                    f"{USUARIOS}/{cliente['id']}",
                    json={"estado": "activo"},
                    headers=admin_headers,
                )
                assert react.status_code == 200, react.text
                assert react.json()["estado"] == "activo"

                login_ok = await cliente["client"].post(
                    LOGIN, json={"email": cliente["email"], "password": PW_DEFINITIVA}
                )
                assert login_ok.status_code == 200, login_ok.text

    async def test_pa08_cliente_inmutable_409_y_degradar_staff_a_cliente_422(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            cliente = await _create_active_cliente(make_client)
            staff = await _create_ready_staff(make_client, admin_client, admin_headers, "operador")
            await cliente["client"].aclose()
            await staff["client"].aclose()

            # Cliente -> staff: 409 Conflict
            r_cli = await admin_client.patch(
                f"{USUARIOS}/{cliente['id']}",
                json={"rol": "operador"},
                headers=admin_headers,
            )
            assert r_cli.status_code == 409, r_cli.text
            assert r_cli.json() == {"detail": MSG_CLIENTE_INMUTABLE}
            assert _get_user_row(user_id=cliente["id"])["rol"] == "cliente"

            # Staff -> cliente o rol invalido: 422
            for bad_rol in ("cliente", "superadmin"):
                r_st = await admin_client.patch(
                    f"{USUARIOS}/{staff['id']}",
                    json={"rol": bad_rol},
                    headers=admin_headers,
                )
                assert r_st.status_code == 422, r_st.text
                assert _get_user_row(user_id=staff["id"])["rol"] == "operador"

    async def test_anti_lockout_auto_suspension_y_auto_degradacion_retorna_409(self, make_client):
        admin_client, admin_headers, admin_user = await _seeded_admin_session(make_client)
        async with admin_client:
            r_susp = await admin_client.patch(
                f"{USUARIOS}/{admin_user['id']}",
                json={"estado": "suspendido"},
                headers=admin_headers,
            )
            assert r_susp.status_code == 409, r_susp.text
            assert r_susp.json() == {"detail": MSG_AUTO_LOCKOUT}

            r_deg = await admin_client.patch(
                f"{USUARIOS}/{admin_user['id']}",
                json={"rol": "supervisor"},
                headers=admin_headers,
            )
            assert r_deg.status_code == 409, r_deg.text
            assert r_deg.json() == {"detail": MSG_AUTO_LOCKOUT}

            row = _get_user_row(user_id=admin_user["id"])
            assert row["rol"] == "admin" and row["estado"] == "activo"

    async def test_anti_lockout_h03_concurrencia_dos_admins_preserva_al_menos_uno_activo(
        self, make_client
    ):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        preexisting_active_admins: list[int] = []

        async with admin_client:
            admin_a = await _create_ready_staff(make_client, admin_client, admin_headers, "admin")
            admin_b = await _create_ready_staff(make_client, admin_client, admin_headers, "admin")

            conn = _db_connect()
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT id FROM usuarios WHERE rol = 'admin' AND estado = 'activo' "
                        "AND id NOT IN (%s, %s)",
                        (admin_a["id"], admin_b["id"]),
                    )
                    preexisting_active_admins = [int(r[0]) for r in cur.fetchall()]
                    if preexisting_active_admins:
                        ph = ",".join(["%s"] * len(preexisting_active_admins))
                        cur.execute(
                            f"UPDATE usuarios SET estado = 'suspendido' WHERE id IN ({ph})",
                            preexisting_active_admins,
                        )

                # Ambos admins intentan suspenderse mutuamente en paralelo (H-03 FOR UPDATE)
                res_a, res_b = await asyncio.gather(
                    admin_a["client"].patch(
                        f"{USUARIOS}/{admin_b['id']}",
                        json={"estado": "suspendido"},
                        headers=admin_a["headers"],
                    ),
                    admin_b["client"].patch(
                        f"{USUARIOS}/{admin_a['id']}",
                        json={"estado": "suspendido"},
                        headers=admin_b["headers"],
                    ),
                )

                statuses = sorted([res_a.status_code, res_b.status_code])
                assert statuses != [200, 200], "H-03 fallo: ambos admins lograron suspenderse dejando 0 admins activos"
                assert 200 in statuses
                for r in (res_a, res_b):
                    if r.status_code == 409:
                        assert r.json() == {"detail": MSG_ULTIMO_ADMIN}

                # Al menos 1 de los 2 admins sigue activo en MySQL
                row_a = _get_user_row(user_id=admin_a["id"])
                row_b = _get_user_row(user_id=admin_b["id"])
                activos = sum(
                    1 for row in (row_a, row_b) if row["rol"] == "admin" and row["estado"] == "activo"
                )
                assert activos >= 1, "Debe quedar al menos un administrador activo tras concurrencia"
            finally:
                # Restaurar siempre todos los admins preexistentes
                if preexisting_active_admins:
                    with conn.cursor() as cur:
                        ph = ",".join(["%s"] * len(preexisting_active_admins))
                        cur.execute(
                            f"UPDATE usuarios SET estado = 'activo' WHERE id IN ({ph})",
                            preexisting_active_admins,
                        )
                conn.close()
                await admin_a["client"].aclose()
                await admin_b["client"].aclose()

    async def test_reglas_borde_patch_pendiente_vacio_404_y_delete_405(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            # Cuenta pendiente_activacion (sin depender de AMQP)
            email_pend = _unique_email("pend")
            pend_id = _insert_direct_user(email_pend, rol="cliente", estado="pendiente_activacion")

            # Reactivar directamente pendiente_activacion -> 409
            r_act = await admin_client.patch(
                f"{USUARIOS}/{pend_id}",
                json={"estado": "activo"},
                headers=admin_headers,
            )
            assert r_act.status_code == 409, r_act.text
            assert r_act.json() == {"detail": MSG_PENDIENTE_NO_REACTIVABLE}

            # Suspender pendiente_activacion -> 200 permitido
            r_susp = await admin_client.patch(
                f"{USUARIOS}/{pend_id}",
                json={"estado": "suspendido"},
                headers=admin_headers,
            )
            assert r_susp.status_code == 200, r_susp.text
            assert r_susp.json()["estado"] == "suspendido"

            # Transicion a pendiente_activacion o estado invalido -> 422
            for bad_state in ("pendiente_activacion", "eliminado"):
                r_bad = await admin_client.patch(
                    f"{USUARIOS}/{pend_id}",
                    json={"estado": bad_state},
                    headers=admin_headers,
                )
                assert r_bad.status_code == 422, r_bad.text

            # Payload vacio {} -> 422 exacto
            r_empty = await admin_client.patch(
                f"{USUARIOS}/{pend_id}", json={}, headers=admin_headers
            )
            assert r_empty.status_code == 422, r_empty.text
            assert r_empty.json() == {"detail": MSG_PATCH_VACIO}

            # Usuario inexistente -> 404
            r_404 = await admin_client.patch(
                f"{USUARIOS}/999999999",
                json={"estado": "suspendido"},
                headers=admin_headers,
            )
            assert r_404.status_code == 404, r_404.text
            assert r_404.json() == {"detail": MSG_USUARIO_NO_ENCONTRADO}

            # DELETE prohibido -> 405 Method Not Allowed
            r_del = await admin_client.delete(f"{USUARIOS}/{pend_id}", headers=admin_headers)
            assert r_del.status_code == 405, r_del.text


# ===========================================================================
# §6. Soporte Administrativo de Credenciales (RF-09.5, PA-12 A)
# ===========================================================================
class TestSoporteCredencialesPA12:
    async def test_reenviar_activacion_camino_feliz_cooldown_tope_24h_y_errores(
        self, make_client, caplog
    ):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        token_table = _get_token_table_name()

        async with admin_client:
            # Cliente pendiente_activacion con 1 token inicial recien creado
            email = _unique_email("act.pa12")
            uid = _insert_direct_user(email, rol="cliente", estado="pendiente_activacion")
            _insert_verification_token(uid, tipo="activacion", ttl_hours=24, created_offset_minutes=0)
            tokens_before = _get_user_tokens(uid, "activacion")
            assert len(tokens_before) == 1

            # Envio inmediato (< 15 min) -> 429 cooldown y no crea nuevo token
            r_cd = await admin_client.post(
                f"{USUARIOS}/{uid}/reenviar-activacion", headers=admin_headers
            )
            assert r_cd.status_code == 429, r_cd.text
            assert r_cd.json() == {"detail": MSG_REENVIAR_429}
            assert len(_get_user_tokens(uid, "activacion")) == 1

            # Envejecer el token inicial a -20 min -> ahora reenviar-activacion debe retornar 200
            conn = _db_connect()
            try:
                with conn.cursor() as cur:
                    t_old = (datetime.now(timezone.utc) - timedelta(minutes=20)).replace(tzinfo=None)
                    cur.execute(
                        f"UPDATE `{token_table}` SET creado_en = %s WHERE usuario_id = %s",
                        (t_old, uid),
                    )
            finally:
                conn.close()

            with caplog.at_level(logging.INFO):
                r_ok = await admin_client.post(
                    f"{USUARIOS}/{uid}/reenviar-activacion", headers=admin_headers
                )
            assert r_ok.status_code == 200, r_ok.text
            assert r_ok.json() == {"message": MSG_REENVIAR_OK}

            # Verificar en MySQL: token previo invalidado (usado_en != NULL) y nuevo token SHA-256 activo
            tokens_after = _get_user_tokens(uid, "activacion")
            assert len(tokens_after) == 2
            assert tokens_after[0]["usado_en"] is not None
            assert tokens_after[1]["usado_en"] is None
            assert len(str(tokens_after[1]["token_hash"])) == 64

            # Verificar log JSON
            logs = _collect_json_logs(caplog)
            assert any(e.get("accion") == "reenviar_activacion" for e in logs)

            # Envejecer los 2 tokens y enviar el 3.er token en 24h -> 200; luego envejecerlo y el 4.o -> 429 tope 3/24h
            conn = _db_connect()
            try:
                with conn.cursor() as cur:
                    t_old2 = (datetime.now(timezone.utc) - timedelta(minutes=40)).replace(tzinfo=None)
                    cur.execute(
                        f"UPDATE `{token_table}` SET creado_en = %s WHERE usuario_id = %s",
                        (t_old2, uid),
                    )
            finally:
                conn.close()

            r_3rd = await admin_client.post(
                f"{USUARIOS}/{uid}/reenviar-activacion", headers=admin_headers
            )
            assert r_3rd.status_code == 200, r_3rd.text
            assert len(_get_user_tokens(uid, "activacion")) == 3

            # Envejecer todos > 15 min pero aun dentro de 24h (ej. -30 min) -> debe bloquear tope 3/24h
            conn = _db_connect()
            try:
                with conn.cursor() as cur:
                    t_within_24h = (datetime.now(timezone.utc) - timedelta(minutes=30)).replace(tzinfo=None)
                    cur.execute(
                        f"UPDATE `{token_table}` SET creado_en = %s WHERE usuario_id = %s",
                        (t_within_24h, uid),
                    )
            finally:
                conn.close()

            r_cap = await admin_client.post(
                f"{USUARIOS}/{uid}/reenviar-activacion", headers=admin_headers
            )
            assert r_cap.status_code == 429, r_cap.text
            assert r_cap.json() == {"detail": MSG_REENVIAR_429}
            assert len(_get_user_tokens(uid, "activacion")) == 3

            # Estados incompatibles (activo y suspendido) -> 409 Conflict
            staff = await _create_ready_staff(make_client, admin_client, admin_headers, "operador")
            await staff["client"].aclose()
            r_act_conf = await admin_client.post(
                f"{USUARIOS}/{staff['id']}/reenviar-activacion", headers=admin_headers
            )
            assert r_act_conf.status_code == 409, r_act_conf.text
            assert r_act_conf.json() == {"detail": MSG_REENVIAR_CONFLICT}

            await admin_client.patch(
                f"{USUARIOS}/{staff['id']}", json={"estado": "suspendido"}, headers=admin_headers
            )
            r_susp_conf = await admin_client.post(
                f"{USUARIOS}/{staff['id']}/reenviar-activacion", headers=admin_headers
            )
            assert r_susp_conf.status_code == 409, r_susp_conf.text
            assert r_susp_conf.json() == {"detail": MSG_REENVIAR_CONFLICT}

            # Inexistente -> 404
            r_404 = await admin_client.post(
                f"{USUARIOS}/999999999/reenviar-activacion", headers=admin_headers
            )
            assert r_404.status_code == 404, r_404.text
            assert r_404.json() == {"detail": MSG_USUARIO_NO_ENCONTRADO}

    async def test_reenviar_activacion_publica_evento_amqp_en_email_auth(self, make_client, caplog):
        if not _rabbitmq_available():
            pytest.skip("NO VERIFICADO: RabbitMQ no disponible en 127.0.0.1:5672")
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            email = _unique_email("act.amqp")
            uid = _insert_direct_user(email, rol="cliente", estado="pendiente_activacion")
            token1 = _insert_verification_token(uid, tipo="activacion", ttl_hours=24, created_offset_minutes=-20)
            await _purge_email_queue()

            with caplog.at_level(logging.INFO):
                r_ok = await admin_client.post(
                    f"{USUARIOS}/{uid}/reenviar-activacion", headers=admin_headers
                )
            assert r_ok.status_code == 200, r_ok.text
            ev = await _consume_email_event(timeout=10.0)
            assert ev["evento"] == EVENTO_ACTIVACION
            assert ev["payload"]["email"] == email
            token2 = ev["payload"]["token"]
            assert token2 != token1
            uuid.UUID(token2)
            logs_raw = "\n".join(r.getMessage() for r in caplog.records)
            assert token2 not in logs_raw

    async def test_recuperar_contrasena_admin_camino_feliz_cooldown_tope_24h_y_errores(
        self, make_client, caplog
    ):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        token_table = _get_token_table_name()

        async with admin_client:
            staff = await _create_ready_staff(make_client, admin_client, admin_headers, "operador")
            await staff["client"].aclose()
            uid = staff["id"]

            with caplog.at_level(logging.INFO):
                r1 = await admin_client.post(
                    f"{USUARIOS}/{uid}/recuperar-contrasena", headers=admin_headers
                )
            assert r1.status_code == 200, r1.text
            assert r1.json() == {"message": MSG_RECUPERAR_OK}

            tokens_after_1 = _get_user_tokens(uid, "recuperacion")
            assert len(tokens_after_1) == 1
            assert tokens_after_1[0]["usado_en"] is None
            assert len(str(tokens_after_1[0]["token_hash"])) == 64

            logs = _collect_json_logs(caplog)
            assert any(e.get("accion") == "disparar_recuperacion" for e in logs)

            # Inmediato (< 15 min) -> 429 cooldown y no crea nuevo token
            r_cd = await admin_client.post(
                f"{USUARIOS}/{uid}/recuperar-contrasena", headers=admin_headers
            )
            assert r_cd.status_code == 429, r_cd.text
            assert r_cd.json() == {"detail": MSG_RECUPERAR_429}
            assert len(_get_user_tokens(uid, "recuperacion")) == 1

            # Completar 3 envios en 24h (envejeciendo > 15 min cada vez) y verificar tope en el 4.o
            for expected_count in (2, 3):
                conn = _db_connect()
                try:
                    with conn.cursor() as cur:
                        t_old = (datetime.now(timezone.utc) - timedelta(minutes=25)).replace(tzinfo=None)
                        cur.execute(
                            f"UPDATE `{token_table}` SET creado_en = %s WHERE usuario_id = %s",
                            (t_old, uid),
                        )
                finally:
                    conn.close()
                r_next = await admin_client.post(
                    f"{USUARIOS}/{uid}/recuperar-contrasena", headers=admin_headers
                )
                assert r_next.status_code == 200, r_next.text
                tokens_now = _get_user_tokens(uid, "recuperacion")
                assert len(tokens_now) == expected_count
                assert tokens_now[-2]["usado_en"] is not None
                assert tokens_now[-1]["usado_en"] is None

            conn = _db_connect()
            try:
                with conn.cursor() as cur:
                    t_old = (datetime.now(timezone.utc) - timedelta(minutes=25)).replace(tzinfo=None)
                    cur.execute(
                        f"UPDATE `{token_table}` SET creado_en = %s WHERE usuario_id = %s",
                        (t_old, uid),
                    )
            finally:
                conn.close()

            r_4th = await admin_client.post(
                f"{USUARIOS}/{uid}/recuperar-contrasena", headers=admin_headers
            )
            assert r_4th.status_code == 429, r_4th.text
            assert r_4th.json() == {"detail": MSG_RECUPERAR_429}
            assert len(_get_user_tokens(uid, "recuperacion")) == 3

            # Estados incompatibles (suspendido y pendiente_activacion) -> 409 Conflict
            await admin_client.patch(
                f"{USUARIOS}/{uid}", json={"estado": "suspendido"}, headers=admin_headers
            )
            r_susp = await admin_client.post(
                f"{USUARIOS}/{uid}/recuperar-contrasena", headers=admin_headers
            )
            assert r_susp.status_code == 409, r_susp.text
            assert r_susp.json() == {"detail": MSG_RECUPERAR_CONFLICT}

            pend_email = _unique_email("pend.rec")
            pend_id = _insert_direct_user(pend_email, rol="cliente", estado="pendiente_activacion")
            r_pend = await admin_client.post(
                f"{USUARIOS}/{pend_id}/recuperar-contrasena", headers=admin_headers
            )
            assert r_pend.status_code == 409, r_pend.text
            assert r_pend.json() == {"detail": MSG_RECUPERAR_CONFLICT}

            # Inexistente -> 404
            r_404 = await admin_client.post(
                f"{USUARIOS}/999999999/recuperar-contrasena", headers=admin_headers
            )
            assert r_404.status_code == 404, r_404.text
            assert r_404.json() == {"detail": MSG_USUARIO_NO_ENCONTRADO}

    async def test_recuperar_contrasena_publica_evento_amqp_en_email_auth(self, make_client, caplog):
        if not _rabbitmq_available():
            pytest.skip("NO VERIFICADO: RabbitMQ no disponible en 127.0.0.1:5672")
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            staff = await _create_ready_staff(make_client, admin_client, admin_headers, "operador")
            await staff["client"].aclose()
            await _purge_email_queue()

            with caplog.at_level(logging.INFO):
                r1 = await admin_client.post(
                    f"{USUARIOS}/{staff['id']}/recuperar-contrasena", headers=admin_headers
                )
            assert r1.status_code == 200, r1.text
            ev = await _consume_email_event(timeout=10.0)
            assert ev["evento"] == EVENTO_RECUPERACION
            assert ev["payload"]["email"] == staff["email"]
            token = ev["payload"]["token"]
            uuid.UUID(token)
            logs_raw = "\n".join(r.getMessage() for r in caplog.records)
            assert token not in logs_raw


# ===========================================================================
# §7. Cambio Obligatorio (DA-02 A), /activar y /restablecer (PA-11 A, H-02)
# ===========================================================================
class TestCambioObligatorioYRestablecer:
    async def test_cambiar_contrasena_camino_feliz_emite_nuevo_jwt_revoca_anterior_y_loga(
        self, make_client, caplog
    ):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            email = _unique_email("da02")
            created = await admin_client.post(
                USUARIOS,
                json={"email": email, "rol": "farmaceutico", "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert created.status_code == 201, created.text
            uid = created.json()["id"]

            async with make_client() as staff_client:
                first_login = await _login_api(staff_client, email, PW_INICIAL)
                old_token = first_login["access_token"]
                old_claims = _decode_jwt_payload(old_token)
                assert first_login["usuario"]["debe_cambiar_password"] is True

                with caplog.at_level(logging.INFO):
                    resp = await staff_client.post(
                        CAMBIAR_CONTRASENA,
                        json={"nueva_password": PW_DEFINITIVA},
                        headers={"Authorization": f"Bearer {old_token}"},
                    )
                assert resp.status_code == 200, resp.text
                body = resp.json()

                assert set(body.keys()) == {"access_token", "token_type", "expires_in", "usuario"}
                assert body["token_type"] == "bearer"
                assert body["expires_in"] == 3600
                assert body["usuario"]["id"] == uid
                assert body["usuario"]["email"] == email
                assert body["usuario"]["rol"] == "farmaceutico"
                assert body["usuario"]["debe_cambiar_password"] is False

                new_claims = _decode_jwt_payload(body["access_token"])
                assert new_claims["tv"] == old_claims["tv"] + 1

                # BD actualizada
                row = _get_user_row(user_id=uid)
                assert int(row["debe_cambiar_password"]) == 0
                assert int(row["token_version"]) == old_claims["tv"] + 1
                assert row["actualizado_en"] is not None

                # JWT anterior revocado inmediatamente; nuevo JWT opera normalmente
                r_old = await staff_client.get(ME, headers={"Authorization": f"Bearer {old_token}"})
                assert r_old.status_code == 401
                r_new = await staff_client.get(
                    REPORTES_BALANCE,
                    headers={"Authorization": f"Bearer {body['access_token']}"},
                )
                assert r_new.status_code == 200, r_new.text

                # Log JSON sin contraseñas
                logs_raw = "\n".join(r.getMessage() for r in caplog.records)
                assert PW_INICIAL not in logs_raw
                assert PW_DEFINITIVA not in logs_raw
                logs = _collect_json_logs(caplog)
                assert any(e.get("accion") == "cambio_password_obligatorio" for e in logs)

    async def test_cambiar_contrasena_errores_422_409_401_y_rate_limit_429(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            email = _unique_email("pwerr")
            created = await admin_client.post(
                USUARIOS,
                json={"email": email, "rol": "operador", "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert created.status_code == 201
            uid = created.json()["id"]

            async with make_client() as staff_client:
                first_login = await _login_api(staff_client, email, PW_INICIAL)
                headers = {"Authorization": f"Bearer {first_login['access_token']}"}

                # 1. Clave debil -> 422
                r_weak = await staff_client.post(
                    CAMBIAR_CONTRASENA, json={"nueva_password": "abc123"}, headers=headers
                )
                assert r_weak.status_code == 422, r_weak.text
                assert r_weak.json() == {"detail": MSG_PW_DEBIL}

                # 2. Clave igual a la inicial -> 422
                r_same = await staff_client.post(
                    CAMBIAR_CONTRASENA, json={"nueva_password": PW_INICIAL}, headers=headers
                )
                assert r_same.status_code == 422, r_same.text
                assert r_same.json() == {"detail": MSG_PW_IGUAL_INICIAL}
                assert int(_get_user_row(user_id=uid)["debe_cambiar_password"]) == 1

            # 3. Cuenta sin cambio pendiente -> 409 Conflict
            async with make_client() as admin_c2:
                r_409 = await admin_c2.post(
                    CAMBIAR_CONTRASENA,
                    json={"nueva_password": "OtraClave2026!"},
                    headers=admin_headers,
                )
                assert r_409.status_code == 409, r_409.text
                assert r_409.json() == {"detail": MSG_SIN_CAMBIO_PENDIENTE}

            # 4. Sin token -> 401
            async with make_client() as anon_client:
                r_401 = await anon_client.post(
                    CAMBIAR_CONTRASENA, json={"nueva_password": PW_DEFINITIVA}
                )
                assert r_401.status_code == 401, r_401.text

            # 5. Rate limit 3 req/min/IP (ADR-0019) -> 4ta peticion retorna 429
            async with make_client() as rl_client:
                for _ in range(3):
                    r = await rl_client.post(
                        CAMBIAR_CONTRASENA, json={"nueva_password": PW_DEFINITIVA}
                    )
                    assert r.status_code == 401, r.text
                r_429 = await rl_client.post(
                    CAMBIAR_CONTRASENA, json={"nueva_password": PW_DEFINITIVA}
                )
                assert r_429.status_code == 429, r_429.text
                assert r_429.json() == {"detail": MSG_RATE_LIMIT}

    async def test_h02_activar_rechaza_cuenta_suspendida_con_400(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        email = _unique_email("h02.act")
        uid = _insert_direct_user(email, rol="cliente", estado="pendiente_activacion")
        token = _insert_verification_token(uid, tipo="activacion", ttl_hours=24)

        async with admin_client:
            # Admin suspende la cuenta antes de que el usuario active el enlace
            susp = await admin_client.patch(
                f"{USUARIOS}/{uid}", json={"estado": "suspendido"}, headers=admin_headers
            )
            assert susp.status_code == 200

            async with make_client() as cli:
                r_act = await cli.post(
                    ACTIVAR, json={"token": token, "password": PW_DEFINITIVA}
                )
                assert r_act.status_code == 400, r_act.text
                assert r_act.json() == {"detail": MSG_ACTIVACION_INVALIDA}
                assert _get_user_row(user_id=uid)["estado"] == "suspendido"

    async def test_h02_restablecer_rechaza_cuenta_suspendida_con_400(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            staff = await _create_ready_staff(make_client, admin_client, admin_headers, "operador")
            await staff["client"].aclose()
            token = _insert_verification_token(staff["id"], tipo="recuperacion", ttl_hours=1)

            # Admin suspende la cuenta antes de que use el token de recuperacion
            susp = await admin_client.patch(
                f"{USUARIOS}/{staff['id']}",
                json={"estado": "suspendido"},
                headers=admin_headers,
            )
            assert susp.status_code == 200

            async with make_client() as cli:
                r_res = await cli.post(
                    RESTABLECER, json={"token": token, "password": "OtraPassword2026!"}
                )
                assert r_res.status_code == 400, r_res.text
                assert r_res.json() == {"detail": MSG_RECUPERACION_INVALIDA}
                assert _get_user_row(user_id=staff["id"])["estado"] == "suspendido"

    async def test_pa11a_restablecer_limpia_debe_cambiar_password_e_incrementa_tv(self, make_client):
        admin_client, admin_headers, _ = await _seeded_admin_session(make_client)
        async with admin_client:
            email = _unique_email("pa11a")
            created = await admin_client.post(
                USUARIOS,
                json={"email": email, "rol": "operador", "password_inicial": PW_INICIAL},
                headers=admin_headers,
            )
            assert created.status_code == 201
            uid = created.json()["id"]

            # Primer login con debe_cambiar_password=true -> obtiene JWT1
            async with make_client() as staff_client:
                login1 = await _login_api(staff_client, email, PW_INICIAL)
                jwt1 = login1["access_token"]
                assert login1["usuario"]["debe_cambiar_password"] is True

                # Token de recuperacion valido (via AMQP si esta levantado, o SHA-256 en MySQL)
                if _rabbitmq_available():
                    await _purge_email_queue()
                    rec = await admin_client.post(
                        f"{USUARIOS}/{uid}/recuperar-contrasena", headers=admin_headers
                    )
                    assert rec.status_code == 200, rec.text
                    ev = await _consume_email_event(timeout=10.0)
                    token = ev["payload"]["token"]
                else:
                    token = _insert_verification_token(uid, tipo="recuperacion", ttl_hours=1)

                # Restablecer contrasena -> limpia debe_cambiar_password, incrementa tv y revoca JWT1
                res = await staff_client.post(
                    RESTABLECER, json={"token": token, "password": PW_DEFINITIVA}
                )
                assert res.status_code == 200, res.text
                assert res.json() == {"message": MSG_RESTABLECER_OK}

                row = _get_user_row(user_id=uid)
                assert int(row["debe_cambiar_password"]) == 0
                assert int(row["token_version"]) == 2
                assert row["actualizado_en"] is not None

                # JWT1 revocado inmediatamente
                r_old = await staff_client.get(ME, headers={"Authorization": f"Bearer {jwt1}"})
                assert r_old.status_code == 401

                # Nuevo login entra directo con debe_cambiar_password=false
                login2 = await _login_api(staff_client, email, PW_DEFINITIVA)
                assert login2["usuario"]["debe_cambiar_password"] is False


# ===========================================================================
# §8. Delta LPDP en Autoregistro de Clientes (HU-01)
# ===========================================================================
class TestDeltaLpdpRegistro:
    async def test_registro_con_consentimiento_persiste_consentimiento_datos_en_utc(self, make_client):
        rabbit_up = _rabbitmq_available()
        if rabbit_up:
            await _purge_email_queue()
        email = _unique_email("lpdp.ok")

        async with make_client() as client:
            r1 = await client.post(
                REGISTRO, json={"email": email, "acepta_tratamiento_datos": True}
            )
            assert r1.status_code == 200, r1.text
            assert r1.json() == {"message": MSG_REGISTRO_OK}
            if rabbit_up:
                await _consume_email_event(timeout=10.0)

            row1 = _get_user_row(email=email)
            assert row1 is not None
            assert row1["rol"] == "cliente"
            assert row1["estado"] == "pendiente_activacion"
            assert row1["consentimiento_datos_en"] is not None
            assert int(row1["debe_cambiar_password"]) == 0
            assert int(row1["token_version"]) == 1
            ts_original = row1["consentimiento_datos_en"]

            # Reintento duplicado mantiene mensaje anti-enumeracion y no altera consentimiento_datos_en
            r2 = await client.post(
                REGISTRO, json={"email": email, "acepta_tratamiento_datos": True}
            )
            assert r2.status_code == 200, r2.text
            assert r2.json() == {"message": MSG_REGISTRO_OK}
            assert _get_user_row(email=email)["consentimiento_datos_en"] == ts_original

    async def test_orden_validacion_email_invalido_prevalece_sobre_lpdp_false(self, make_client):
        async with make_client() as client:
            r = await client.post(
                REGISTRO,
                json={"email": "correo_sin_dominio.com", "acepta_tratamiento_datos": False},
            )
            assert r.status_code == 422, r.text
            assert r.json() == {"detail": "Formato de correo electrónico inválido"}

    async def test_lpdp_false_o_ausente_retorna_422_y_no_crea_cuenta(self, make_client):
        email = _unique_email("lpdp.no")
        rabbit_up = _rabbitmq_available()
        if rabbit_up:
            await _purge_email_queue()
        async with make_client() as client:
            for payload in (
                {"email": email, "acepta_tratamiento_datos": False},
                {"email": email},
            ):
                r = await client.post(REGISTRO, json=payload)
                assert r.status_code == 422, r.text
                assert r.json() == {"detail": MSG_LPDP_REQUERIDO}

            assert _get_user_row(email=email) is None
            if rabbit_up:
                with pytest.raises(asyncio.TimeoutError):
                    await _consume_email_event(timeout=1.5)


# ===========================================================================
# §9.2 Seed Bootstrap No Destructivo (S-08, H-09)
# ===========================================================================
class TestSeedBootstrapNoDestructivo:
    def _run_seed(self, extra_env: dict[str, str]) -> subprocess.CompletedProcess:
        env = os.environ.copy()
        env.update(
            {
                "MYSQL_HOST": os.environ.get("MYSQL_HOST", "127.0.0.1"),
                "MYSQL_PORT": os.environ.get("MYSQL_PORT", "3306"),
                "MYSQL_USER": os.environ.get("MYSQL_USER", "test_user"),
                "MYSQL_PASSWORD": os.environ.get("MYSQL_PASSWORD", "test_password"),
                "MYSQL_DB": os.environ.get("MYSQL_DB", "test_botica"),
                "DATABASE_URL": os.environ.get(
                    "DATABASE_URL",
                    "mysql+aiomysql://test_user:test_password@127.0.0.1:3306/test_botica",
                ),
            }
        )
        env.update(extra_env)
        return subprocess.run(
            [sys.executable, "-m", "src.modules.despacho.seed"],
            cwd=str(BACKEND_DIR),
            env=env,
            capture_output=True,
            text=True,
            timeout=30,
        )

    def test_seed_s08_crea_si_no_existe_y_nunca_sobrescribe_cuenta_existente(self, default_env):
        seed_admin = _unique_email("seed.adm")
        seed_moto = _unique_email("seed.mot")
        seed_pw = "SeedPass2026!"

        # 1. Primera ejecucion: crea cuentas inexistentes sin filtrar password en salida
        res1 = self._run_seed(
            {
                "APP_ENV": "test",
                "SEED_RBAC_USERS": "true",
                "SEED_ADMIN_EMAIL": seed_admin,
                "SEED_ADMIN_PASSWORD": seed_pw,
                "SEED_MOTORIZADO_EMAIL": seed_moto,
                "SEED_MOTORIZADO_PASSWORD": seed_pw,
            }
        )
        assert res1.returncode == 0, f"Seed fallo: stdout={res1.stdout} stderr={res1.stderr}"
        assert seed_pw not in (res1.stdout + res1.stderr)

        row_adm = _get_user_row(email=seed_admin)
        assert row_adm is not None
        assert row_adm["rol"] == "admin"
        assert row_adm["estado"] == "activo"
        assert int(row_adm["debe_cambiar_password"]) == 0
        assert int(row_adm["token_version"]) == 1
        assert str(row_adm["password_hash"]).startswith("$2b$")

        # 2. Modificar rol, estado y password_hash desde "Backoffice" y re-ejecutar seed (S-08)
        custom_hash = bcrypt.hashpw(b"CambiadaBackoffice99!", bcrypt.gensalt()).decode("utf-8")
        conn = _db_connect()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE usuarios SET rol = 'supervisor', estado = 'suspendido', password_hash = %s "
                    "WHERE email = %s",
                    (custom_hash, seed_admin),
                )
        finally:
            conn.close()

        res2 = self._run_seed(
            {
                "APP_ENV": "test",
                "SEED_RBAC_USERS": "true",
                "SEED_ADMIN_EMAIL": seed_admin,
                "SEED_ADMIN_PASSWORD": "OtraPasswordSeed99!",
                "SEED_MOTORIZADO_EMAIL": seed_moto,
                "SEED_MOTORIZADO_PASSWORD": seed_pw,
            }
        )
        assert res2.returncode == 0, f"Seed re-ejecucion fallo: {res2.stderr}"

        row_after = _get_user_row(email=seed_admin)
        assert row_after["rol"] == "supervisor", "S-08 violado: seed sobrescribio rol"
        assert row_after["estado"] == "suspendido", "S-08 violado: seed sobrescribio estado"
        assert row_after["password_hash"] == custom_hash, "S-08 violado: seed sobrescribio password_hash"

    def test_seed_h09_en_production_no_siembra_si_ya_existe_admin_activo(self, default_env):
        # Garantizar al menos un admin activo existente
        existing_admin = _unique_email("prod.existing")
        _insert_direct_user(existing_admin, rol="admin", estado="activo")

        prod_seed_email = _unique_email("prod.shouldnotexist")
        res = self._run_seed(
            {
                "APP_ENV": "production",
                "ENVIRONMENT": "testing",  # H-09: debe usar APP_ENV, no ENVIRONMENT
                # S-12: en producción las credenciales internas no pueden usar defaults.
                "RABBITMQ_URL": "amqp://prod:prod@rabbitmq:5672/",
                "MEILISEARCH_API_KEY": "prod-test-key-0123456789",
                # S-04 (R3D): el arranque productivo exige claves Stripe válidas.
                "STRIPE_SECRET_KEY": "r3d-valid-stripe-secret-key-0123456789",
                "STRIPE_WEBHOOK_SECRET": "r3d-valid-webhook-secret-0123456789",
                "SEED_RBAC_USERS": "true",
                "SEED_ADMIN_EMAIL": prod_seed_email,
                "SEED_ADMIN_PASSWORD": "ProdSeed2026!",
            }
        )
        assert res.returncode == 0, f"Seed production fallo: {res.stderr}"
        assert _get_user_row(email=prod_seed_email) is None, (
            "H-09 violado: en APP_ENV=production no debe sembrar si ya existe un admin activo"
        )
