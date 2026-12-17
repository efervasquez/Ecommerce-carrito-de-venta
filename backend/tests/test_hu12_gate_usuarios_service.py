"""Pruebas unitarias de cobertura (gate §7 HU-12) para src/modules/usuarios/service.py.

Solo con mocks: sin MySQL, sin RabbitMQ ni red. Cubren los huecos del term-missing
del CI del PR #27 (_as_utc con tz, listado/detalle, alta de staff con IntegrityError,
actualización con anti-lockout PA-08/H-03, reenvío de activación y recuperación con
cooldown/tope 24h, y tolerancia a fallos del broker). Fuente de verdad:
contratos/CONTRATO-CIERRE-HU-12.md (v1.0).
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from src.core.rbac import ALL_ROLES, Principal
from src.modules.auth.models import Token, Usuario
from src.modules.auth.security import utcnow
from src.modules.auth.service import (
    COOLDOWN_MINUTES,
    MENSAJE_EMAIL_INVALIDO,
    MENSAJE_EMAIL_REQUERIDO,
    MENSAJE_PASSWORD_DEBIL,
    RECOVERY_DAILY_LIMIT,
)
from src.modules.usuarios.schemas import UsuarioCreateRequest, UsuarioUpdateRequest
from src.modules.usuarios.service import (
    MSG_ANTI_LOCKOUT_LAST,
    MSG_ANTI_LOCKOUT_SELF,
    MSG_CLIENTE_INMUTABLE,
    MSG_EMAIL_DUPLICADO,
    MSG_ESTADO_ACTUALIZACION_INVALIDO,
    MSG_ESTADO_FILTRO_INVALIDO,
    MSG_PENDIENTE_ACTIVACION_REACTIVAR,
    MSG_PAYLOAD_VACIO,
    MSG_RECUPERAR_429,
    MSG_RECUPERAR_OK,
    MSG_REENVIAR_ACTIVACION_429,
    MSG_REENVIAR_ACTIVACION_ESTADO,
    MSG_REENVIAR_ACTIVACION_OK,
    MSG_ROL_FILTRO_INVALIDO,
    MSG_ROL_STAFF_INVALIDO,
    MSG_USUARIO_NO_ENCONTRADO,
    UsuariosService,
    _as_utc,
)

STRONG = "Password123!"
ACTOR = Principal(usuario_id=1, rol="admin", email="admin@ejemplo.com")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _usuario(
    id: int = 5,
    *,
    email: str = "staff@ejemplo.com",
    rol: str = "supervisor",
    estado: str = "activo",
    debe_cambiar_password: bool = False,
    token_version: int = 1,
    creado_por: int | None = 1,
) -> Usuario:
    u = Usuario()
    u.id = id
    u.email = email
    u.rol = rol
    u.estado = estado
    u.debe_cambiar_password = debe_cambiar_password
    u.token_version = token_version
    u.password_hash = "$2b$12$hashficticio"
    u.creado_en = utcnow()
    u.actualizado_en = None
    u.creado_por = creado_por
    return u


def _token(*, creado_en: datetime | None = None, tipo: str = "activacion") -> Token:
    t = Token()
    t.id = 9
    t.tipo = tipo
    t.usuario_id = 5
    t.creado_en = creado_en or utcnow()
    t.usado_en = None
    t.expira_en = utcnow() + timedelta(hours=24)
    t.token_hash = "x" * 64
    return t


def _repos() -> tuple[MagicMock, MagicMock]:
    repo = MagicMock()
    repo.listar = AsyncMock(return_value=([], 0))
    repo.get_by_id = AsyncMock(return_value=None)
    repo.get_by_email_ci = AsyncMock(return_value=None)
    repo.lock_active_admin_ids = AsyncMock(return_value=[1])

    auth_repo = MagicMock()
    auth_repo.get_latest_activation_token = AsyncMock(return_value=None)
    auth_repo.get_latest_recovery_token = AsyncMock(return_value=None)
    auth_repo.count_activation_tokens_since = AsyncMock(return_value=0)
    auth_repo.count_recovery_tokens_since = AsyncMock(return_value=0)
    auth_repo.invalidate_unused_activation_tokens = AsyncMock()
    auth_repo.invalidate_unused_recovery_tokens = AsyncMock()
    auth_repo.create_token = AsyncMock()
    return repo, auth_repo


def _session() -> MagicMock:
    session = MagicMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    session.rollback = AsyncMock()
    return session


def _service() -> tuple[UsuariosService, MagicMock, MagicMock, MagicMock]:
    repo, auth_repo = _repos()
    session = _session()
    svc = UsuariosService(repository=repo, auth_repository=auth_repo)
    return svc, repo, auth_repo, session


@pytest.fixture
def broker_patch(monkeypatch):
    mock = AsyncMock()
    monkeypatch.setattr("src.core.broker.publish_event", mock)
    return mock


# ---------------------------------------------------------------------------
# _as_utc (línea 192) y _to_admin_item
# ---------------------------------------------------------------------------


def test_as_utc_con_zona_horaria_convierte_a_utc():
    argentina = timezone(timedelta(hours=-3))
    dt = datetime(2026, 6, 1, 21, 30, tzinfo=argentina)

    resultado = _as_utc(dt)

    assert resultado.tzinfo == timezone.utc
    assert resultado.hour == 0  # 21:30 -03:00 == 00:30 UTC
    assert resultado.minute == 30


def test_as_utc_naive_y_none():
    naive = datetime(2026, 6, 1, 12, 0)
    assert _as_utc(naive) == naive.replace(tzinfo=timezone.utc)
    assert _as_utc(None) is None


# ---------------------------------------------------------------------------
# listar_usuarios (líneas 238-263) y obtener_usuario (269-271)
# ---------------------------------------------------------------------------


async def test_listar_usuarios_filtro_rol_invalido_422():
    svc, repo, _, _ = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.listar_usuarios(_session(), rol="superadmin")

    assert exc.value.status_code == 422
    assert exc.value.detail == MSG_ROL_FILTRO_INVALIDO
    repo.listar.assert_not_awaited()


async def test_listar_usuarios_filtro_estado_invalido_422():
    svc, repo, _, _ = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.listar_usuarios(_session(), estado="borrado")

    assert exc.value.status_code == 422
    assert exc.value.detail == MSG_ESTADO_FILTRO_INVALIDO


async def test_listar_usuarios_camino_feliz():
    svc, repo, _, _ = _service()
    repo.listar = AsyncMock(return_value=([_usuario(id=5), _usuario(id=6)], 2))

    respuesta = await svc.listar_usuarios(_session(), rol="supervisor", limit=10, offset=5)

    assert respuesta.total == 2
    assert [item.id for item in respuesta.items] == [5, 6]
    assert respuesta.limit == 10
    assert respuesta.offset == 5


async def test_obtener_usuario_no_encontrado_404():
    svc, repo, _, _ = _service()
    repo.get_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.obtener_usuario(_session(), 999)

    assert exc.value.status_code == 404
    assert exc.value.detail == MSG_USUARIO_NO_ENCONTRADO


async def test_obtener_usuario_camino_feliz():
    svc, repo, _, _ = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(id=7))

    item = await svc.obtener_usuario(_session(), 7)

    assert item.id == 7
    assert item.rol == "supervisor"


# ---------------------------------------------------------------------------
# crear_staff (líneas 279-324)
# ---------------------------------------------------------------------------


def _payload(email: str = "nuevo@ejemplo.com", rol: str = "supervisor", password: str = STRONG):
    return UsuarioCreateRequest(email=email, rol=rol, password_inicial=password)


async def test_alta_staff_email_requerido_422():
    svc, repo, _, session = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.crear_staff(session, _payload(email="   "), ACTOR)

    assert exc.value.status_code == 422
    assert exc.value.detail == MENSAJE_EMAIL_REQUERIDO


async def test_alta_staff_email_invalido_422():
    svc, repo, _, session = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.crear_staff(session, _payload(email="no-es-email"), ACTOR)

    assert exc.value.status_code == 422
    assert exc.value.detail == MENSAJE_EMAIL_INVALIDO


async def test_alta_staff_rol_no_staff_422():
    svc, repo, _, session = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.crear_staff(session, _payload(rol="cliente"), ACTOR)

    assert exc.value.status_code == 422
    assert exc.value.detail == MSG_ROL_STAFF_INVALIDO


async def test_alta_staff_password_debil_422():
    svc, repo, _, session = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.crear_staff(session, _payload(password="corta"), ACTOR)

    assert exc.value.status_code == 422
    assert exc.value.detail == MENSAJE_PASSWORD_DEBIL


async def test_alta_staff_email_duplicado_409():
    svc, repo, _, session = _service()
    repo.get_by_email_ci = AsyncMock(return_value=_usuario())

    with pytest.raises(HTTPException) as exc:
        await svc.crear_staff(session, _payload(), ACTOR)

    assert exc.value.status_code == 409
    assert exc.value.detail == MSG_EMAIL_DUPLICADO
    session.commit.assert_not_awaited()


async def test_alta_staff_integrity_error_409():
    svc, repo, _, session = _service()
    session.commit = AsyncMock(
        side_effect=IntegrityError("INSERT INTO usuarios", {}, Exception("dup"))
    )

    with pytest.raises(HTTPException) as exc:
        await svc.crear_staff(session, _payload(), ACTOR)

    assert exc.value.status_code == 409
    assert exc.value.detail == MSG_EMAIL_DUPLICADO
    session.rollback.assert_awaited_once()


async def test_alta_staff_camino_feliz():
    svc, repo, _, session = _service()
    session.refresh = AsyncMock(side_effect=lambda obj: setattr(obj, "id", 42))

    item = await svc.crear_staff(session, _payload(), ACTOR)

    assert item.id == 42
    assert item.rol == "supervisor"
    assert item.debe_cambiar_password is True
    session.add.assert_called_once()
    session.commit.assert_awaited_once()
    kwargs = repo.get_by_email_ci.await_args.args
    assert kwargs[1] == "nuevo@ejemplo.com"


# ---------------------------------------------------------------------------
# actualizar_usuario (líneas 333-412): validaciones, PA-08 y anti-lockout H-03
# ---------------------------------------------------------------------------


def _update(rol: str | None = None, estado: str | None = None) -> UsuarioUpdateRequest:
    return UsuarioUpdateRequest(rol=rol, estado=estado)


async def test_actualizar_payload_vacio_422():
    svc, repo, _, session = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 5, _update(), ACTOR)

    assert exc.value.status_code == 422
    assert exc.value.detail == MSG_PAYLOAD_VACIO


async def test_actualizar_estado_invalido_422():
    svc, repo, _, session = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 5, _update(estado="borrado"), ACTOR)

    assert exc.value.status_code == 422
    assert exc.value.detail == MSG_ESTADO_ACTUALIZACION_INVALIDO


async def test_actualizar_rol_invalido_422():
    svc, repo, _, session = _service()

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 5, _update(rol="superadmin"), ACTOR)

    assert exc.value.status_code == 422
    assert exc.value.detail == MSG_ROL_STAFF_INVALIDO


async def test_actualizar_usuario_no_encontrado_404():
    svc, repo, _, session = _service()
    repo.get_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 999, _update(estado="activo"), ACTOR)

    assert exc.value.status_code == 404
    assert exc.value.detail == MSG_USUARIO_NO_ENCONTRADO


async def test_actualizar_rol_cliente_es_inmutable_409():
    svc, repo, _, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(id=5, rol="cliente"))

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 5, _update(rol="supervisor"), ACTOR)

    assert exc.value.status_code == 409
    assert exc.value.detail == MSG_CLIENTE_INMUTABLE


async def test_actualizar_degradar_a_cliente_422():
    svc, repo, _, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(id=5, rol="supervisor"))

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 5, _update(rol="cliente"), ACTOR)

    assert exc.value.status_code == 422
    assert exc.value.detail == MSG_ROL_STAFF_INVALIDO


async def test_actualizar_pendiente_a_activo_409():
    svc, repo, _, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(id=5, estado="pendiente_activacion"))

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 5, _update(estado="activo"), ACTOR)

    assert exc.value.status_code == 409
    assert exc.value.detail == MSG_PENDIENTE_ACTIVACION_REACTIVAR


async def test_actualizar_anti_lockout_cuenta_propia_409():
    """PA-08/RF-09.6: el admin en sesión no se suspende ni se degrada a sí mismo."""
    svc, repo, _, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(id=1, rol="admin"))

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 1, _update(estado="suspendido"), ACTOR)

    assert exc.value.status_code == 409
    assert exc.value.detail == MSG_ANTI_LOCKOUT_SELF

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 1, _update(rol="supervisor"), ACTOR)

    assert exc.value.status_code == 409
    assert exc.value.detail == MSG_ANTI_LOCKOUT_SELF


async def test_actualizar_anti_lockout_ultimo_admin_409():
    """H-03: con un solo admin activo, suspenderlo/degradarlo está bloqueado."""
    svc, repo, _, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(id=2, rol="admin"))
    repo.lock_active_admin_ids = AsyncMock(return_value=[2])

    with pytest.raises(HTTPException) as exc:
        await svc.actualizar_usuario(session, 2, _update(estado="suspendido"), ACTOR)

    assert exc.value.status_code == 409
    assert exc.value.detail == MSG_ANTI_LOCKOUT_LAST
    repo.lock_active_admin_ids.assert_awaited_once()
    session.rollback.assert_awaited_once()


async def test_actualizar_suspende_staff_sin_cambiar_rol():
    svc, repo, _, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(id=5, rol="supervisor", token_version=1))

    item = await svc.actualizar_usuario(session, 5, _update(estado="suspendido"), ACTOR)

    assert item.estado == "suspendido"
    session.commit.assert_awaited_once()
    session.refresh.assert_awaited()


async def test_actualizar_reasigna_rol_con_varios_admins_activos():
    """Con >=2 admins activos la reasignación procede y rota token_version."""
    svc, repo, _, session = _service()
    objetivo = _usuario(id=2, rol="admin", token_version=1)
    repo.get_by_id = AsyncMock(return_value=objetivo)
    repo.lock_active_admin_ids = AsyncMock(return_value=[1, 2])

    item = await svc.actualizar_usuario(session, 2, _update(rol="supervisor"), ACTOR)

    assert item.rol == "supervisor"
    assert objetivo.token_version == 2  # rol modificado → revocación S-05
    session.commit.assert_awaited_once()


# ---------------------------------------------------------------------------
# reenviar_activacion (líneas 420-476)
# ---------------------------------------------------------------------------


async def test_reenviar_activacion_no_encontrado_404():
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.reenviar_activacion(session, 999, ACTOR)

    assert exc.value.status_code == 404
    assert exc.value.detail == MSG_USUARIO_NO_ENCONTRADO


async def test_reenviar_activacion_estado_invalido_409():
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(estado="activo"))

    with pytest.raises(HTTPException) as exc:
        await svc.reenviar_activacion(session, 5, ACTOR)

    assert exc.value.status_code == 409
    assert exc.value.detail == MSG_REENVIAR_ACTIVACION_ESTADO


async def test_reenviar_activacion_cooldown_15min_429():
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(estado="pendiente_activacion"))
    auth_repo.get_latest_activation_token = AsyncMock(
        return_value=_token(creado_en=utcnow() - timedelta(minutes=1))
    )

    with pytest.raises(HTTPException) as exc:
        await svc.reenviar_activacion(session, 5, ACTOR)

    assert exc.value.status_code == 429
    assert exc.value.detail == MSG_REENVIAR_ACTIVACION_429
    auth_repo.create_token.assert_not_awaited()


async def test_reenviar_activacion_tope_24h_429():
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(estado="pendiente_activacion"))
    auth_repo.get_latest_activation_token = AsyncMock(return_value=None)
    auth_repo.count_activation_tokens_since = AsyncMock(return_value=RECOVERY_DAILY_LIMIT)

    with pytest.raises(HTTPException) as exc:
        await svc.reenviar_activacion(session, 5, ACTOR)

    assert exc.value.status_code == 429
    auth_repo.create_token.assert_not_awaited()


async def test_reenviar_activacion_camino_feliz(broker_patch):
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(estado="pendiente_activacion"))
    auth_repo.get_latest_activation_token = AsyncMock(return_value=None)
    auth_repo.count_activation_tokens_since = AsyncMock(return_value=0)

    respuesta = await svc.reenviar_activacion(session, 5, ACTOR)

    assert respuesta.message == MSG_REENVIAR_ACTIVACION_OK
    auth_repo.invalidate_unused_activation_tokens.assert_awaited_once()
    kwargs = auth_repo.create_token.await_args.kwargs
    assert kwargs["tipo"] == "activacion"
    session.commit.assert_awaited_once()
    assert broker_patch.await_count >= 1


# ---------------------------------------------------------------------------
# recuperar_contrasena (líneas 484-540)
# ---------------------------------------------------------------------------


async def test_recuperar_no_encontrado_404():
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.recuperar_contrasena(session, 999, ACTOR)

    assert exc.value.status_code == 404


async def test_recuperar_estado_invalido_409():
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(estado="pendiente_activacion"))

    with pytest.raises(HTTPException) as exc:
        await svc.recuperar_contrasena(session, 5, ACTOR)

    assert exc.value.status_code == 409


async def test_recuperar_cooldown_15min_429():
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(estado="activo"))
    auth_repo.get_latest_recovery_token = AsyncMock(
        return_value=_token(creado_en=utcnow() - timedelta(minutes=2), tipo="recuperacion")
    )

    with pytest.raises(HTTPException) as exc:
        await svc.recuperar_contrasena(session, 5, ACTOR)

    assert exc.value.status_code == 429
    assert exc.value.detail == MSG_RECUPERAR_429
    auth_repo.create_token.assert_not_awaited()


async def test_recuperar_tope_24h_429():
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(estado="activo"))
    auth_repo.get_latest_recovery_token = AsyncMock(return_value=None)
    auth_repo.count_recovery_tokens_since = AsyncMock(return_value=RECOVERY_DAILY_LIMIT)

    with pytest.raises(HTTPException) as exc:
        await svc.recuperar_contrasena(session, 5, ACTOR)

    assert exc.value.status_code == 429
    auth_repo.create_token.assert_not_awaited()


async def test_recuperar_camino_feliz(broker_patch):
    svc, repo, auth_repo, session = _service()
    repo.get_by_id = AsyncMock(return_value=_usuario(estado="activo"))
    auth_repo.get_latest_recovery_token = AsyncMock(return_value=None)
    auth_repo.count_recovery_tokens_since = AsyncMock(return_value=0)

    respuesta = await svc.recuperar_contrasena(session, 5, ACTOR)

    assert respuesta.message == MSG_RECUPERAR_OK
    auth_repo.invalidate_unused_recovery_tokens.assert_awaited_once()
    kwargs = auth_repo.create_token.await_args.kwargs
    assert kwargs["tipo"] == "recuperacion"
    session.commit.assert_awaited_once()
    assert broker_patch.await_count >= 1


# ---------------------------------------------------------------------------
# _publicar_email_auth (líneas 542-549): fallo del broker no propaga
# ---------------------------------------------------------------------------


async def test_publicar_email_auth_tolerancia_fallo_broker(monkeypatch, caplog):
    monkeypatch.setattr(
        "src.core.broker.publish_event",
        AsyncMock(side_effect=RuntimeError("broker caido")),
    )
    caplog.set_level(logging.WARNING)
    svc, _, _, _ = _service()

    await svc._publicar_email_auth({"evento": "x"})  # no debe lanzar

    assert any(r.levelno >= logging.WARNING for r in caplog.records)
