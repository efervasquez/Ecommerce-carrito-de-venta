"""Logica de negocio de gestion administrativa de usuarios y perfiles (HU-12)."""

import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import get_settings
from src.core import broker as broker_module
from src.core.logging import get_correlation_id
from src.core.rbac import ALL_ROLES, Principal, STAFF_ROLES, USER_STATES
from src.modules.auth.models import Usuario
from src.modules.auth.repository import AuthRepository
from src.modules.auth.security import (
    generate_opaque_token,
    hash_password,
    hash_token,
    is_strong_password,
    utcnow,
)
from src.modules.auth.service import (
    COOLDOWN_MINUTES,
    EMAIL_RE,
    EVENTO_ACTIVACION,
    EVENTO_RECUPERACION,
    MENSAJE_EMAIL_INVALIDO,
    MENSAJE_EMAIL_REQUERIDO,
    MENSAJE_PASSWORD_DEBIL,
    QUEUE_EMAIL_AUTH,
    RECOVERY_DAILY_LIMIT,
    RECOVERY_TOKEN_TTL_HOURS,
    TOKEN_TTL_HOURS,
)
from src.modules.usuarios.repository import UsuariosRepository
from src.modules.usuarios.schemas import (
    MensajeAccionResponse,
    PerfilPredefinidoItem,
    PerfilesResponse,
    UsuarioAdminItem,
    UsuarioCreateRequest,
    UsuariosListadoResponse,
    UsuarioUpdateRequest,
)

logger = logging.getLogger(__name__)

MSG_USUARIO_NO_ENCONTRADO = "Usuario no encontrado."
MSG_EMAIL_DUPLICADO = "El correo electrónico ya se encuentra registrado."
MSG_ROL_STAFF_INVALIDO = (
    "Perfil inválido. Solo se permite asignar perfiles de staff."
)
MSG_ROL_FILTRO_INVALIDO = "El parámetro rol es inválido."
MSG_ESTADO_FILTRO_INVALIDO = "El parámetro estado es inválido."
MSG_ESTADO_ACTUALIZACION_INVALIDO = (
    "Estado inválido. Solo se permite 'activo' o 'suspendido'."
)
MSG_PAYLOAD_VACIO = "Debe indicar al menos el perfil o el estado a actualizar."
MSG_CLIENTE_INMUTABLE = (
    "El rol de las cuentas cliente es inmutable y no puede modificarse."
)
MSG_ANTI_LOCKOUT_SELF = (
    "Protección anti-lockout: no puedes suspender ni cambiar el rol de tu propia "
    "cuenta de administrador."
)
MSG_ANTI_LOCKOUT_LAST = (
    "Protección anti-lockout: debe existir al menos un administrador activo en "
    "el sistema."
)
MSG_PENDIENTE_ACTIVACION_REACTIVAR = (
    "Una cuenta pendiente de activación debe activarse mediante su enlace de "
    "activación."
)
MSG_REENVIAR_ACTIVACION_OK = "Enlace de activación reenviado correctamente."
MSG_REENVIAR_ACTIVACION_ESTADO = (
    "Solo se puede reenviar la activación a cuentas en estado pendiente de "
    "activación."
)
MSG_REENVIAR_ACTIVACION_429 = (
    "Límite de envíos alcanzado: espera 15 minutos entre reenvíos (máximo 3 por "
    "cada 24 horas)."
)
MSG_RECUPERAR_OK = "Enlace de recuperación de contraseña enviado correctamente."
MSG_RECUPERAR_ESTADO = (
    "Solo se puede enviar recuperación de contraseña a cuentas en estado activo."
)
MSG_RECUPERAR_429 = (
    "Límite de envíos alcanzado: espera 15 minutos entre envíos (máximo 3 por "
    "cada 24 horas)."
)

ESTADOS_EDITABLES = {"activo", "suspendido"}

PERFILES_PREDEFINIDOS: tuple[PerfilPredefinidoItem, ...] = (
    PerfilPredefinidoItem(
        codigo="admin",
        nombre="Administrador",
        categoria="staff",
        alta_desde_backoffice=True,
        rol_editable=True,
        modulos_habilitados=[
            "Despacho",
            "Inventario",
            "Reclamos",
            "Reportes",
            "Usuarios y Perfiles",
            "Estado del sistema",
        ],
        descripcion=(
            "Acceso administrativo integral al backoffice, gestión exclusiva de "
            "usuarios/perfiles y estado del sistema."
        ),
    ),
    PerfilPredefinidoItem(
        codigo="supervisor",
        nombre="Supervisor",
        categoria="staff",
        alta_desde_backoffice=True,
        rol_editable=True,
        modulos_habilitados=["Reportes", "Estado del sistema"],
        descripcion=(
            "Acceso de supervisión y solo lectura a reportería del backoffice y "
            "estado del sistema."
        ),
    ),
    PerfilPredefinidoItem(
        codigo="farmaceutico",
        nombre="Farmacéutico",
        categoria="staff",
        alta_desde_backoffice=True,
        rol_editable=True,
        modulos_habilitados=["Despacho", "Reclamos", "Reportes"],
        descripcion=(
            "Operación farmacéutica de despacho, consulta de reclamos y "
            "reportería operativa."
        ),
    ),
    PerfilPredefinidoItem(
        codigo="operador",
        nombre="Operador de inventario",
        categoria="staff",
        alta_desde_backoffice=True,
        rol_editable=True,
        modulos_habilitados=["Inventario", "Reclamos", "Reportes"],
        descripcion=(
            "Gestión de catálogo y stock de inventario (incluyendo Precios bajos), "
            "consulta de reclamos y reportería."
        ),
    ),
    PerfilPredefinidoItem(
        codigo="motorizado",
        nombre="Motorizado",
        categoria="staff",
        alta_desde_backoffice=True,
        rol_editable=True,
        modulos_habilitados=["Hoja de ruta", "Inspección en campo"],
        descripcion=(
            "Reparto en campo mediante hoja de ruta (/despacho) y registro de "
            "inspecciones en campo de reclamos."
        ),
    ),
    PerfilPredefinidoItem(
        codigo="cliente",
        nombre="Cliente",
        categoria="externo",
        alta_desde_backoffice=False,
        rol_editable=False,
        modulos_habilitados=[
            "Catálogo",
            "Carrito",
            "Recetas OCR",
            "Pagos",
            "Mis reclamos",
        ],
        descripcion=(
            "Cuenta externa creada exclusivamente por autoregistro (/registro) "
            "con rol inmutable."
        ),
    ),
)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _to_admin_item(usuario: Usuario) -> UsuarioAdminItem:
    return UsuarioAdminItem(
        id=int(usuario.id),
        email=usuario.email,
        rol=usuario.rol,
        estado=usuario.estado,
        debe_cambiar_password=bool(usuario.debe_cambiar_password),
        creado_en=_as_utc(usuario.creado_en) or datetime.now(timezone.utc),
        actualizado_en=_as_utc(usuario.actualizado_en),
        creado_por=int(usuario.creado_por) if usuario.creado_por is not None else None,
    )


def _emit_audit_log(payload: Dict[str, Any]) -> None:
    corr_id = get_correlation_id() or str(uuid.uuid4())
    data = {"correlation_id": corr_id, **payload}
    logger.info(json.dumps(data, ensure_ascii=False), extra=data)


class UsuariosService:
    """Gestion administrativa de usuarios, perfiles, baja logica y soporte de credenciales."""

    def __init__(
        self,
        repository: Optional[UsuariosRepository] = None,
        auth_repository: Optional[AuthRepository] = None,
    ) -> None:
        self.repository = repository or UsuariosRepository()
        self.auth_repository = auth_repository or AuthRepository()

    def listar_perfiles(self) -> PerfilesResponse:
        return PerfilesResponse(items=list(PERFILES_PREDEFINIDOS))

    async def listar_usuarios(
        self,
        session: AsyncSession,
        *,
        q: Optional[str] = None,
        rol: Optional[str] = None,
        estado: Optional[str] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> UsuariosListadoResponse:
        if rol is not None and rol != "":
            if rol not in ALL_ROLES:
                raise HTTPException(status_code=422, detail=MSG_ROL_FILTRO_INVALIDO)
        else:
            rol = None

        if estado is not None and estado != "":
            if estado not in USER_STATES:
                raise HTTPException(status_code=422, detail=MSG_ESTADO_FILTRO_INVALIDO)
        else:
            estado = None

        items, total = await self.repository.listar(
            session,
            q=q if q and q.strip() else None,
            rol=rol,
            estado=estado,
            limit=limit,
            offset=offset,
        )
        return UsuariosListadoResponse(
            items=[_to_admin_item(usuario) for usuario in items],
            total=total,
            limit=limit,
            offset=offset,
        )

    async def obtener_usuario(
        self, session: AsyncSession, usuario_id: int
    ) -> UsuarioAdminItem:
        usuario = await self.repository.get_by_id(session, usuario_id)
        if usuario is None:
            raise HTTPException(status_code=404, detail=MSG_USUARIO_NO_ENCONTRADO)
        return _to_admin_item(usuario)

    async def crear_staff(
        self,
        session: AsyncSession,
        payload: UsuarioCreateRequest,
        actor: Principal,
    ) -> UsuarioAdminItem:
        email = (payload.email or "").strip()
        if not email:
            raise HTTPException(status_code=422, detail=MENSAJE_EMAIL_REQUERIDO)
        if not EMAIL_RE.match(email):
            raise HTTPException(status_code=422, detail=MENSAJE_EMAIL_INVALIDO)

        rol = (payload.rol or "").strip()
        if rol not in STAFF_ROLES:
            raise HTTPException(status_code=422, detail=MSG_ROL_STAFF_INVALIDO)

        if not is_strong_password(payload.password_inicial or ""):
            raise HTTPException(status_code=422, detail=MENSAJE_PASSWORD_DEBIL)

        existente = await self.repository.get_by_email_ci(session, email)
        if existente is not None:
            raise HTTPException(status_code=409, detail=MSG_EMAIL_DUPLICADO)

        usuario = Usuario(
            email=email,
            password_hash=hash_password(payload.password_inicial),
            rol=rol,
            estado="activo",
            debe_cambiar_password=True,
            token_version=1,
            creado_por=actor.usuario_id,
            actualizado_en=None,
            consentimiento_datos_en=None,
            creado_en=utcnow(),
        )
        session.add(usuario)
        try:
            await session.commit()
        except IntegrityError as exc:
            await session.rollback()
            raise HTTPException(status_code=409, detail=MSG_EMAIL_DUPLICADO) from exc
        await session.refresh(usuario)

        _emit_audit_log(
            {
                "accion": "usuario_creado",
                "actor_id": actor.usuario_id,
                "usuario_objetivo_id": int(usuario.id),
                "rol": usuario.rol,
            }
        )
        return _to_admin_item(usuario)

    async def actualizar_usuario(
        self,
        session: AsyncSession,
        usuario_id: int,
        payload: UsuarioUpdateRequest,
        actor: Principal,
    ) -> UsuarioAdminItem:
        if payload.rol is None and payload.estado is None:
            raise HTTPException(status_code=422, detail=MSG_PAYLOAD_VACIO)

        if payload.estado is not None and payload.estado not in ESTADOS_EDITABLES:
            raise HTTPException(
                status_code=422, detail=MSG_ESTADO_ACTUALIZACION_INVALIDO
            )

        if payload.rol is not None and payload.rol not in ALL_ROLES:
            raise HTTPException(status_code=422, detail=MSG_ROL_STAFF_INVALIDO)

        usuario = await self.repository.get_by_id(session, usuario_id)
        if usuario is None:
            raise HTTPException(status_code=404, detail=MSG_USUARIO_NO_ENCONTRADO)

        # PA-08: rol cliente estrictamente inmutable; edicion solo entre 5 perfiles staff.
        if payload.rol is not None:
            if usuario.rol == "cliente":
                raise HTTPException(status_code=409, detail=MSG_CLIENTE_INMUTABLE)
            if payload.rol not in STAFF_ROLES:
                raise HTTPException(status_code=422, detail=MSG_ROL_STAFF_INVALIDO)

        if usuario.estado == "pendiente_activacion" and payload.estado == "activo":
            raise HTTPException(
                status_code=409, detail=MSG_PENDIENTE_ACTIVACION_REACTIVAR
            )

        cambia_rol_fuera_admin = payload.rol is not None and payload.rol != "admin"
        suspende_cuenta = payload.estado == "suspendido"

        # RF-09.6: proteccion anti-lockout propia cuenta del admin en sesion.
        if int(usuario.id) == actor.usuario_id and (
            suspende_cuenta or cambia_rol_fuera_admin
        ):
            raise HTTPException(status_code=409, detail=MSG_ANTI_LOCKOUT_SELF)

        # H-03: bloqueo pesimista para proteger al ultimo admin activo ante concurrencia.
        if (
            usuario.rol == "admin"
            and usuario.estado == "activo"
            and (suspende_cuenta or cambia_rol_fuera_admin)
        ):
            active_admin_ids = await self.repository.lock_active_admin_ids(session)
            await session.refresh(usuario)
            if (
                usuario.rol == "admin"
                and usuario.estado == "activo"
                and len(active_admin_ids) <= 1
            ):
                await session.rollback()
                raise HTTPException(status_code=409, detail=MSG_ANTI_LOCKOUT_LAST)

        rol_anterior = usuario.rol
        estado_anterior = usuario.estado
        rol_modificado = payload.rol is not None and payload.rol != usuario.rol

        if payload.rol is not None:
            usuario.rol = payload.rol
        if payload.estado is not None:
            usuario.estado = payload.estado

        if rol_modificado or payload.estado == "suspendido":
            usuario.token_version = int(usuario.token_version) + 1

        usuario.actualizado_en = utcnow()
        await session.commit()
        await session.refresh(usuario)

        _emit_audit_log(
            {
                "accion": "usuario_actualizado",
                "actor_id": actor.usuario_id,
                "usuario_objetivo_id": int(usuario.id),
                "rol_anterior": rol_anterior,
                "rol_nuevo": usuario.rol,
                "estado_anterior": estado_anterior,
                "estado_nuevo": usuario.estado,
            }
        )
        return _to_admin_item(usuario)

    async def reenviar_activacion(
        self,
        session: AsyncSession,
        usuario_id: int,
        actor: Principal,
    ) -> MensajeAccionResponse:
        usuario = await self.repository.get_by_id(session, usuario_id)
        if usuario is None:
            raise HTTPException(status_code=404, detail=MSG_USUARIO_NO_ENCONTRADO)
        if usuario.estado != "pendiente_activacion":
            raise HTTPException(status_code=409, detail=MSG_REENVIAR_ACTIVACION_ESTADO)

        ahora = utcnow()
        ultimo = await self.auth_repository.get_latest_activation_token(
            session, int(usuario.id)
        )
        cooldown_activo = bool(
            ultimo is not None
            and ultimo.creado_en > ahora - timedelta(minutes=COOLDOWN_MINUTES)
        )
        envios_24h = await self.auth_repository.count_activation_tokens_since(
            session, int(usuario.id), ahora - timedelta(hours=24)
        )
        if cooldown_activo or envios_24h >= RECOVERY_DAILY_LIMIT:
            raise HTTPException(status_code=429, detail=MSG_REENVIAR_ACTIVACION_429)

        await self.auth_repository.invalidate_unused_activation_tokens(
            session, int(usuario.id)
        )
        token = generate_opaque_token()
        expira_en = ahora + timedelta(hours=TOKEN_TTL_HOURS)
        await self.auth_repository.create_token(
            session,
            usuario_id=int(usuario.id),
            token_hash=hash_token(token),
            tipo="activacion",
            expira_en=expira_en,
        )
        await session.commit()

        settings = get_settings()
        corr_id = get_correlation_id() or str(uuid.uuid4())
        event_payload = {
            "evento": EVENTO_ACTIVACION,
            "correlation_id": corr_id,
            "timestamp": utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
            "payload": {
                "email": usuario.email,
                "token": token,
                "url_activacion": f"{settings.frontend_base_url}/activar?token={token}",
                "expira_en": expira_en.strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
        }
        await self._publicar_email_auth(event_payload)

        _emit_audit_log(
            {
                "accion": "reenviar_activacion",
                "actor_id": actor.usuario_id,
                "usuario_objetivo_id": int(usuario.id),
            }
        )
        return MensajeAccionResponse(message=MSG_REENVIAR_ACTIVACION_OK)

    async def recuperar_contrasena(
        self,
        session: AsyncSession,
        usuario_id: int,
        actor: Principal,
    ) -> MensajeAccionResponse:
        usuario = await self.repository.get_by_id(session, usuario_id)
        if usuario is None:
            raise HTTPException(status_code=404, detail=MSG_USUARIO_NO_ENCONTRADO)
        if usuario.estado != "activo":
            raise HTTPException(status_code=409, detail=MSG_RECUPERAR_ESTADO)

        ahora = utcnow()
        ultimo = await self.auth_repository.get_latest_recovery_token(
            session, int(usuario.id)
        )
        cooldown_activo = bool(
            ultimo is not None
            and ultimo.creado_en > ahora - timedelta(minutes=COOLDOWN_MINUTES)
        )
        envios_24h = await self.auth_repository.count_recovery_tokens_since(
            session, int(usuario.id), ahora - timedelta(hours=24)
        )
        if cooldown_activo or envios_24h >= RECOVERY_DAILY_LIMIT:
            raise HTTPException(status_code=429, detail=MSG_RECUPERAR_429)

        await self.auth_repository.invalidate_unused_recovery_tokens(
            session, int(usuario.id)
        )
        token = generate_opaque_token()
        expira_en = ahora + timedelta(hours=RECOVERY_TOKEN_TTL_HOURS)
        await self.auth_repository.create_token(
            session,
            usuario_id=int(usuario.id),
            token_hash=hash_token(token),
            tipo="recuperacion",
            expira_en=expira_en,
        )
        await session.commit()

        settings = get_settings()
        corr_id = get_correlation_id() or str(uuid.uuid4())
        event_payload = {
            "evento": EVENTO_RECUPERACION,
            "correlation_id": corr_id,
            "timestamp": utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
            "payload": {
                "email": usuario.email,
                "token": token,
                "url_recuperacion": f"{settings.frontend_base_url}/restablecer?token={token}",
                "expira_en": expira_en.strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
        }
        await self._publicar_email_auth(event_payload)

        _emit_audit_log(
            {
                "accion": "disparar_recuperacion",
                "actor_id": actor.usuario_id,
                "usuario_objetivo_id": int(usuario.id),
            }
        )
        return MensajeAccionResponse(message=MSG_RECUPERAR_OK)

    async def _publicar_email_auth(self, payload: Dict[str, Any]) -> None:
        try:
            await broker_module.publish_event(QUEUE_EMAIL_AUTH, payload, timeout=1.0)
        except Exception as exc:
            logger.warning(
                "No se pudo publicar evento de soporte de credenciales en RabbitMQ: %s",
                type(exc).__name__,
            )
