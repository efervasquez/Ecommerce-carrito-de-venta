"""Endpoints administrativos de usuarios y perfiles RBAC (HU-12)."""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db_session
from src.modules.usuarios.auth import Principal, require_admin
from src.modules.usuarios.schemas import (
    MensajeAccionResponse,
    PerfilesResponse,
    UsuarioAdminItem,
    UsuarioCreateRequest,
    UsuariosListadoResponse,
    UsuarioUpdateRequest,
)
from src.modules.usuarios.service import UsuariosService

router = APIRouter(prefix="/backoffice", tags=["Backoffice Usuarios"])


def get_usuarios_service() -> UsuariosService:
    return UsuariosService()


@router.get("/perfiles", response_model=PerfilesResponse)
async def listar_perfiles(
    _principal: Principal = Depends(require_admin),
    service: UsuariosService = Depends(get_usuarios_service),
) -> PerfilesResponse:
    return service.listar_perfiles()


@router.get("/usuarios", response_model=UsuariosListadoResponse)
async def listar_usuarios(
    q: Optional[str] = Query(default=None),
    rol: Optional[str] = Query(default=None),
    estado: Optional[str] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _principal: Principal = Depends(require_admin),
    session: AsyncSession = Depends(get_db_session),
    service: UsuariosService = Depends(get_usuarios_service),
) -> UsuariosListadoResponse:
    return await service.listar_usuarios(
        session,
        q=q,
        rol=rol,
        estado=estado,
        limit=limit,
        offset=offset,
    )


@router.get("/usuarios/{usuario_id}", response_model=UsuarioAdminItem)
async def obtener_usuario(
    usuario_id: int,
    _principal: Principal = Depends(require_admin),
    session: AsyncSession = Depends(get_db_session),
    service: UsuariosService = Depends(get_usuarios_service),
) -> UsuarioAdminItem:
    return await service.obtener_usuario(session, usuario_id)


@router.post("/usuarios", response_model=UsuarioAdminItem, status_code=201)
async def crear_usuario(
    payload: UsuarioCreateRequest,
    principal: Principal = Depends(require_admin),
    session: AsyncSession = Depends(get_db_session),
    service: UsuariosService = Depends(get_usuarios_service),
) -> UsuarioAdminItem:
    return await service.crear_staff(session, payload, principal)


@router.patch("/usuarios/{usuario_id}", response_model=UsuarioAdminItem)
async def actualizar_usuario(
    usuario_id: int,
    payload: UsuarioUpdateRequest,
    principal: Principal = Depends(require_admin),
    session: AsyncSession = Depends(get_db_session),
    service: UsuariosService = Depends(get_usuarios_service),
) -> UsuarioAdminItem:
    return await service.actualizar_usuario(session, usuario_id, payload, principal)


@router.post(
    "/usuarios/{usuario_id}/reenviar-activacion",
    response_model=MensajeAccionResponse,
)
async def reenviar_activacion(
    usuario_id: int,
    principal: Principal = Depends(require_admin),
    session: AsyncSession = Depends(get_db_session),
    service: UsuariosService = Depends(get_usuarios_service),
) -> MensajeAccionResponse:
    return await service.reenviar_activacion(session, usuario_id, principal)


@router.post(
    "/usuarios/{usuario_id}/recuperar-contrasena",
    response_model=MensajeAccionResponse,
)
async def recuperar_contrasena(
    usuario_id: int,
    principal: Principal = Depends(require_admin),
    session: AsyncSession = Depends(get_db_session),
    service: UsuariosService = Depends(get_usuarios_service),
) -> MensajeAccionResponse:
    return await service.recuperar_contrasena(session, usuario_id, principal)
