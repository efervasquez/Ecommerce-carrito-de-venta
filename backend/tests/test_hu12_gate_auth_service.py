"""Pruebas unitarias de cobertura (gate §7 HU-12) para src/modules/auth/service.py.

Solo con mocks: sin MySQL, sin RabbitMQ ni red. Cubren los huecos del term-missing
del CI del PR #27 (registro con cooldown/anti-enumeración, activación, recuperación
con cuota diaria, restablecimiento, login, cambio obligatorio, get_me, emisión de
tokens y tolerancia a fallos del broker). Fuente de verdad:
contratos/CONTRATO-CIERRE-HU-12.md (v1.0) y CONTRATO-HU-01.md.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from src.modules.auth.models import Token, Usuario
from src.modules.auth.security import (
    decode_access_token,
    hash_password,
    utcnow,
)
from src.modules.auth.service import (
    COOLDOWN_MINUTES,
    MENSAJE_ACTIVACION_OK,
    MENSAJE_EMAIL_INVALIDO,
    MENSAJE_LOGIN_FALLIDO,
    MENSAJE_NO_AUTENTICADO,
    MENSAJE_RECUPERACION,
    MENSAJE_REGISTRO,
    MENSAJE_RESTABLECIMIENTO_OK,
    MENSAJE_SUSPENDIDO,
    MENSAJE_TOKEN_INVALIDO,
    MENSAJE_TOKEN_RECUPERACION_INVALIDO,
    MENSAJE_SIN_CAMBIO_PENDIENTE,
    RECOVERY_DAILY_LIMIT,
    AuthService,
)

STRONG = "Password123!"
STRONG_ALT = "NuevaClave123!"
WEAK = "password"
USER_HASH = hash_password(STRONG)  # se calcula una sola vez (bcrypt)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _usuario(
    id: int = 5,
    *,
    email: str = "cliente@ejemplo.com",
    rol: str = "cliente",
    estado: str = "activo",
    debe_cambiar_password: bool = False,
    password_hash: str | None = USER_HASH,
    token_version: int = 1,
) -> Usuario:
    u = Usuario()
    u.id = id
    u.email = email
    u.rol = rol
    u.estado = estado
    u.debe_cambiar_password = debe_cambiar_password
    u.password_hash = password_hash
    u.token_version = token_version
    u.creado_en = utcnow()
    u.actualizado_en = None
    u.creado_por = None
    return u


def _token(
    *,
    id: int = 9,
    tipo: str = "activacion",
    usuario_id: int = 5,
    creado_en: datetime | None = None,
    usado_en: datetime | None = None,
    expira_en: datetime | None = None,
) -> Token:
    t = Token()
    t.id = id
    t.tipo = tipo
    t.usuario_id = usuario_id
    t.creado_en = creado_en or utcnow()
    t.usado_en = usado_en
    t.expira_en = expira_en or (utcnow() + timedelta(hours=24))
    t.token_hash = "x" * 64
    return t


def _repo() -> MagicMock:
    repo = MagicMock()
    repo.get_usuario_by_email = AsyncMock(return_value=None)
    repo.get_usuario_by_id = AsyncMock(return_value=None)
    repo.create_usuario = AsyncMock()
    repo.get_token_by_hash = AsyncMock(return_value=None)
    repo.set_usuario_activo = AsyncMock()
    repo.set_usuario_password = AsyncMock()
    repo.invalidate_unused_activation_tokens = AsyncMock()
    repo.invalidate_unused_recovery_tokens = AsyncMock()
    repo.create_token = AsyncMock()
    repo.get_latest_activation_token = AsyncMock(return_value=None)
    repo.get_latest_recovery_token = AsyncMock(return_value=None)
    repo.count_recovery_tokens_since = AsyncMock(return_value=0)
    return repo


def _session() -> MagicMock:
    session = MagicMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    return session


def _service() -> tuple[AuthService, MagicMock]:
    repo = _repo()
    return AuthService(repository=repo), repo


@pytest.fixture
def publish_patch(monkeypatch):
    """Evita que la publicación en background toque RabbitMQ."""
    mock = AsyncMock()
    monkeypatch.setattr("src.modules.auth.service.publish_event", mock)
    return mock


async def _flush_background_tasks(svc: AuthService) -> None:
    """Da tiempo a que las tareas de publicación en background terminen."""
    for _ in range(5):
        await asyncio.sleep(0.01)


# ---------------------------------------------------------------------------
# solicitar_registro (líneas 104-123)
# ---------------------------------------------------------------------------


async def test_registro_email_requerido_o_invalido_422():
    svc, repo = _service()
    session = _session()

    with pytest.raises(HTTPException) as exc:
        await svc.solicitar_registro("   ", session, acepta_tratamiento_datos=True)
    assert exc.value.status_code == 422

    with pytest.raises(HTTPException) as exc:
        await svc.solicitar_registro("no-email", session, acepta_tratamiento_datos=True)
    assert exc.value.status_code == 422
    assert exc.value.detail == MENSAJE_EMAIL_INVALIDO

    with pytest.raises(HTTPException) as exc:
        await svc.solicitar_registro("nuevo@ejemplo.com", session, acepta_tratamiento_datos=False)
    assert exc.value.status_code == 422

    repo.create_usuario.assert_not_awaited()


async def test_registro_usuario_nuevo_crea_y_emite(publish_patch):
    svc, repo = _service()
    session = _session()
    nuevo = _usuario(estado="pendiente_activacion", password_hash=None)
    repo.create_usuario = AsyncMock(return_value=nuevo)

    mensaje = await svc.solicitar_registro(
        "nuevo@ejemplo.com", session, acepta_tratamiento_datos=True
    )
    await _flush_background_tasks(svc)

    assert mensaje == MENSAJE_REGISTRO
    repo.create_usuario.assert_awaited_once()
    repo.create_token.assert_awaited_once()
    session.commit.assert_awaited_once()
    assert publish_patch.await_count >= 1


async def test_registro_existente_cooldown_activo_no_reemite(publish_patch):
    svc, repo = _service()
    session = _session()
    existente = _usuario(estado="pendiente_activacion", password_hash=None)
    repo.get_usuario_by_email = AsyncMock(return_value=existente)
    repo.get_latest_activation_token = AsyncMock(
        return_value=_token(creado_en=utcnow() - timedelta(minutes=1))
    )

    mensaje = await svc.solicitar_registro(
        "repetido@ejemplo.com", session, acepta_tratamiento_datos=True
    )
    await _flush_background_tasks(svc)

    assert mensaje == MENSAJE_REGISTRO
    repo.create_token.assert_not_awaited()
    publish_patch.assert_not_awaited()


async def test_registro_existente_reemite_tras_cooldown_vencido(publish_patch):
    svc, repo = _service()
    session = _session()
    existente = _usuario(estado="pendiente_activacion", password_hash=None)
    repo.get_usuario_by_email = AsyncMock(return_value=existente)
    repo.get_latest_activation_token = AsyncMock(
        return_value=_token(creado_en=utcnow() - timedelta(minutes=COOLDOWN_MINUTES + 1))
    )

    mensaje = await svc.solicitar_registro(
        "repetido@ejemplo.com", session, acepta_tratamiento_datos=True
    )
    await _flush_background_tasks(svc)

    assert mensaje == MENSAJE_REGISTRO
    repo.invalidate_unused_activation_tokens.assert_awaited_once()
    repo.create_token.assert_awaited_once()
    assert publish_patch.await_count >= 1


async def test_registro_existente_sin_token_previo_no_bloquea_por_cooldown(publish_patch):
    """_cooldown_activo con get_latest_activation_token → None no debe cortar (367-368)."""
    svc, repo = _service()
    session = _session()
    existente = _usuario(estado="pendiente_activacion", password_hash=None)
    repo.get_usuario_by_email = AsyncMock(return_value=existente)
    repo.get_latest_activation_token = AsyncMock(return_value=None)

    await svc.solicitar_registro("repetido@ejemplo.com", session, acepta_tratamiento_datos=True)
    await _flush_background_tasks(svc)

    repo.create_token.assert_awaited_once()


async def test_registro_cuenta_activa_no_reemite_token(publish_patch):
    svc, repo = _service()
    session = _session()
    activa = _usuario(estado="activo")
    repo.get_usuario_by_email = AsyncMock(return_value=activa)
    repo.get_latest_activation_token = AsyncMock(return_value=None)

    mensaje = await svc.solicitar_registro("activo@ejemplo.com", session, acepta_tratamiento_datos=True)
    await _flush_background_tasks(svc)

    assert mensaje == MENSAJE_REGISTRO
    repo.create_token.assert_not_awaited()
    publish_patch.assert_not_awaited()


# ---------------------------------------------------------------------------
# activar_cuenta (líneas 133-159)
# ---------------------------------------------------------------------------


async def test_activar_password_debil_422():
    svc, repo = _service()
    session = _session()

    with pytest.raises(HTTPException) as exc:
        await svc.activar_cuenta("token", WEAK, session)

    assert exc.value.status_code == 422
    repo.get_token_by_hash.assert_not_awaited()


async def test_activar_token_inexistente_400():
    svc, repo = _service()
    session = _session()
    repo.get_token_by_hash = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.activar_cuenta("token", STRONG, session)

    assert exc.value.status_code == 400
    assert exc.value.detail == MENSAJE_TOKEN_INVALIDO


async def test_activar_token_ya_usado_400():
    svc, repo = _service()
    session = _session()
    repo.get_token_by_hash = AsyncMock(return_value=_token(usado_en=utcnow()))

    with pytest.raises(HTTPException) as exc:
        await svc.activar_cuenta("token", STRONG, session)

    assert exc.value.status_code == 400


async def test_activar_token_expirado_400():
    svc, repo = _service()
    session = _session()
    repo.get_token_by_hash = AsyncMock(
        return_value=_token(expira_en=utcnow() - timedelta(minutes=1))
    )

    with pytest.raises(HTTPException) as exc:
        await svc.activar_cuenta("token", STRONG, session)

    assert exc.value.status_code == 400


async def test_activar_usuario_inexistente_400():
    svc, repo = _service()
    session = _session()
    repo.get_token_by_hash = AsyncMock(return_value=_token())
    repo.get_usuario_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.activar_cuenta("token", STRONG, session)

    assert exc.value.status_code == 400


async def test_activar_usuario_no_pendiente_400():
    svc, repo = _service()
    session = _session()
    repo.get_token_by_hash = AsyncMock(return_value=_token())
    repo.get_usuario_by_id = AsyncMock(return_value=_usuario(estado="activo"))

    with pytest.raises(HTTPException) as exc:
        await svc.activar_cuenta("token", STRONG, session)

    assert exc.value.status_code == 400


async def test_activar_cuenta_camino_feliz():
    svc, repo = _service()
    session = _session()
    pendiente = _usuario(estado="pendiente_activacion", password_hash=None)
    repo.get_token_by_hash = AsyncMock(return_value=_token())
    repo.get_usuario_by_id = AsyncMock(return_value=pendiente)

    mensaje = await svc.activar_cuenta("token", STRONG, session)

    assert mensaje == MENSAJE_ACTIVACION_OK
    repo.set_usuario_activo.assert_awaited_once()
    repo.invalidate_unused_activation_tokens.assert_awaited_once()
    session.commit.assert_awaited_once()


# ---------------------------------------------------------------------------
# solicitar_recuperacion (líneas 167-188)
# ---------------------------------------------------------------------------


async def test_recuperacion_email_requerido_o_invalido_422():
    svc, repo = _service()
    session = _session()

    with pytest.raises(HTTPException) as exc:
        await svc.solicitar_recuperacion("  ", session)
    assert exc.value.status_code == 422

    with pytest.raises(HTTPException) as exc:
        await svc.solicitar_recuperacion("malo", session)
    assert exc.value.status_code == 422

    repo.create_token.assert_not_awaited()


async def test_recuperacion_usuario_inexistente_no_emite(publish_patch):
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=None)

    mensaje = await svc.solicitar_recuperacion("nadie@ejemplo.com", session)
    await _flush_background_tasks(svc)

    assert mensaje == MENSAJE_RECUPERACION
    repo.create_token.assert_not_awaited()
    publish_patch.assert_not_awaited()


async def test_recuperacion_cuenta_no_activa_no_emite(publish_patch):
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(
        return_value=_usuario(estado="pendiente_activacion")
    )

    await svc.solicitar_recuperacion("pendiente@ejemplo.com", session)
    await _flush_background_tasks(svc)

    repo.create_token.assert_not_awaited()
    publish_patch.assert_not_awaited()


async def test_recuperacion_cooldown_activo_15min_no_emite(publish_patch):
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=_usuario(estado="activo"))
    repo.get_latest_recovery_token = AsyncMock(
        return_value=_token(creado_en=utcnow() - timedelta(minutes=2))
    )
    repo.count_recovery_tokens_since = AsyncMock(return_value=1)

    await svc.solicitar_recuperacion("activo@ejemplo.com", session)
    await _flush_background_tasks(svc)

    repo.create_token.assert_not_awaited()
    publish_patch.assert_not_awaited()


async def test_recuperacion_tope_diario_3_por_24h_no_emite(publish_patch):
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=_usuario(estado="activo"))
    repo.get_latest_recovery_token = AsyncMock(return_value=None)
    repo.count_recovery_tokens_since = AsyncMock(return_value=RECOVERY_DAILY_LIMIT)

    await svc.solicitar_recuperacion("activo@ejemplo.com", session)
    await _flush_background_tasks(svc)

    repo.create_token.assert_not_awaited()
    publish_patch.assert_not_awaited()


async def test_recuperacion_camino_feliz_emite_token(publish_patch):
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=_usuario(estado="activo"))
    repo.get_latest_recovery_token = AsyncMock(return_value=None)
    repo.count_recovery_tokens_since = AsyncMock(return_value=0)

    mensaje = await svc.solicitar_recuperacion("activo@ejemplo.com", session)
    await _flush_background_tasks(svc)

    assert mensaje == MENSAJE_RECUPERACION
    repo.invalidate_unused_recovery_tokens.assert_awaited_once()
    repo.create_token.assert_awaited_once()
    kwargs = repo.create_token.await_args.kwargs
    assert kwargs["tipo"] == "recuperacion"
    assert publish_patch.await_count >= 1


# ---------------------------------------------------------------------------
# restablecer_contrasena (líneas 198-230)
# ---------------------------------------------------------------------------


async def test_restablecer_password_debil_422():
    svc, repo = _service()
    session = _session()

    with pytest.raises(HTTPException) as exc:
        await svc.restablecer_contrasena("token", WEAK, session)

    assert exc.value.status_code == 422
    repo.get_token_by_hash.assert_not_awaited()


async def test_restablecer_token_invalido_400():
    svc, repo = _service()
    session = _session()
    repo.get_token_by_hash = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.restablecer_contrasena("token", STRONG, session)

    assert exc.value.status_code == 400
    assert exc.value.detail == MENSAJE_TOKEN_RECUPERACION_INVALIDO


async def test_restablecer_usuario_inexistente_400():
    svc, repo = _service()
    session = _session()
    repo.get_token_by_hash = AsyncMock(return_value=_token(tipo="recuperacion"))
    repo.get_usuario_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.restablecer_contrasena("token", STRONG, session)

    assert exc.value.status_code == 400


async def test_restablecer_cuenta_suspendida_400():
    svc, repo = _service()
    session = _session()
    repo.get_token_by_hash = AsyncMock(return_value=_token(tipo="recuperacion"))
    repo.get_usuario_by_id = AsyncMock(return_value=_usuario(estado="suspendido"))

    with pytest.raises(HTTPException) as exc:
        await svc.restablecer_contrasena("token", STRONG, session)

    assert exc.value.status_code == 400


async def test_restablecer_camino_feliz_incrementa_token_version():
    svc, repo = _service()
    session = _session()
    usuario = _usuario(debe_cambiar_password=True, token_version=3)
    repo.get_token_by_hash = AsyncMock(return_value=_token(tipo="recuperacion"))
    repo.get_usuario_by_id = AsyncMock(return_value=usuario)

    mensaje = await svc.restablecer_contrasena("token", STRONG_ALT, session)

    assert mensaje == MENSAJE_RESTABLECIMIENTO_OK
    assert usuario.debe_cambiar_password is False
    assert usuario.token_version == 4
    repo.set_usuario_password.assert_awaited_once()
    repo.invalidate_unused_recovery_tokens.assert_awaited_once()
    session.commit.assert_awaited_once()


# ---------------------------------------------------------------------------
# login (líneas 236-265)
# ---------------------------------------------------------------------------


async def test_login_usuario_inexistente_401():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.login("nadie@ejemplo.com", STRONG, session)

    assert exc.value.status_code == 401
    assert exc.value.detail == MENSAJE_LOGIN_FALLIDO


async def test_login_cuenta_suspendida_403():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=_usuario(estado="suspendido"))

    with pytest.raises(HTTPException) as exc:
        await svc.login("cliente@ejemplo.com", STRONG, session)

    assert exc.value.status_code == 403
    assert exc.value.detail == MENSAJE_SUSPENDIDO


async def test_login_cuenta_no_activa_401():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(
        return_value=_usuario(estado="pendiente_activacion")
    )

    with pytest.raises(HTTPException) as exc:
        await svc.login("cliente@ejemplo.com", STRONG, session)

    assert exc.value.status_code == 401


async def test_login_sin_password_hash_401():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=_usuario(password_hash=None))

    with pytest.raises(HTTPException) as exc:
        await svc.login("cliente@ejemplo.com", STRONG, session)

    assert exc.value.status_code == 401


async def test_login_password_incorrecta_401():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=_usuario())

    with pytest.raises(HTTPException) as exc:
        await svc.login("cliente@ejemplo.com", "OtraClave999", session)

    assert exc.value.status_code == 401


async def test_login_camino_feliz_entrega_jwt():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_email = AsyncMock(return_value=_usuario(token_version=2))

    respuesta = await svc.login("cliente@ejemplo.com", STRONG, session)

    assert respuesta["token_type"] == "bearer"
    payload = decode_access_token(respuesta["access_token"])
    assert payload["sub"] == "5"
    assert payload["tv"] == 2
    assert respuesta["usuario"]["email"] == "cliente@ejemplo.com"


# ---------------------------------------------------------------------------
# cambiar_contrasena_obligatoria (líneas 271-318)
# ---------------------------------------------------------------------------


async def test_cambiar_sin_cuenta_activa_401():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.cambiar_contrasena_obligatoria(5, STRONG_ALT, session)

    assert exc.value.status_code == 401
    assert exc.value.detail == MENSAJE_NO_AUTENTICADO


async def test_cambiar_sin_pendiente_409():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_id = AsyncMock(return_value=_usuario(debe_cambiar_password=False))

    with pytest.raises(HTTPException) as exc:
        await svc.cambiar_contrasena_obligatoria(5, STRONG_ALT, session)

    assert exc.value.status_code == 409
    assert exc.value.detail == MENSAJE_SIN_CAMBIO_PENDIENTE


async def test_cambiar_password_debil_422():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_id = AsyncMock(return_value=_usuario(debe_cambiar_password=True))

    with pytest.raises(HTTPException) as exc:
        await svc.cambiar_contrasena_obligatoria(5, WEAK, session)

    assert exc.value.status_code == 422


async def test_cambiar_password_igual_a_la_inicial_422():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_id = AsyncMock(return_value=_usuario(debe_cambiar_password=True))

    with pytest.raises(HTTPException) as exc:
        await svc.cambiar_contrasena_obligatoria(5, STRONG, session)

    assert exc.value.status_code == 422


async def test_cambiar_password_obligatoria_camino_feliz():
    svc, repo = _service()
    session = _session()
    usuario = _usuario(debe_cambiar_password=True, token_version=1)
    repo.get_usuario_by_id = AsyncMock(return_value=usuario)

    respuesta = await svc.cambiar_contrasena_obligatoria(5, STRONG_ALT, session)

    assert usuario.debe_cambiar_password is False
    assert usuario.token_version == 2
    payload = decode_access_token(respuesta["access_token"])
    assert payload["tv"] == 2
    assert respuesta["usuario"]["debe_cambiar_password"] is False
    session.commit.assert_awaited_once()


# ---------------------------------------------------------------------------
# get_me (líneas 321-330)
# ---------------------------------------------------------------------------


async def test_get_me_sin_cuenta_401():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.get_me(5, session)

    assert exc.value.status_code == 401
    assert exc.value.detail == MENSAJE_NO_AUTENTICADO


async def test_get_me_cuenta_suspendida_401():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_id = AsyncMock(return_value=_usuario(estado="suspendido"))

    with pytest.raises(HTTPException) as exc:
        await svc.get_me(5, session)

    assert exc.value.status_code == 401


async def test_get_me_camino_feliz():
    svc, repo = _service()
    session = _session()
    repo.get_usuario_by_id = AsyncMock(return_value=_usuario(debe_cambiar_password=True))

    respuesta = await svc.get_me(5, session)

    assert respuesta["id"] == 5
    assert respuesta["estado"] == "activo"
    assert respuesta["debe_cambiar_password"] is True


# ---------------------------------------------------------------------------
# _publish_in_background (líneas 391-395): fallo del broker no propaga
# ---------------------------------------------------------------------------


async def test_publicacion_background_tolerancia_fallo_broker(monkeypatch, caplog):
    monkeypatch.setattr(
        "src.modules.auth.service.publish_event",
        AsyncMock(side_effect=RuntimeError("broker caido")),
    )
    caplog.set_level(logging.WARNING)
    svc, _ = _service()

    await svc._publish_in_background({"evento": "x"})  # no debe lanzar

    assert any("RabbitMQ" in r.message % r.args for r in caplog.records)
