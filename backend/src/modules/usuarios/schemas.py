"""Esquemas Pydantic de gestion administrativa de usuarios y perfiles (HU-12)."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict


class PerfilPredefinidoItem(BaseModel):
    codigo: str
    nombre: str
    categoria: Literal["staff", "externo"]
    alta_desde_backoffice: bool
    rol_editable: bool
    modulos_habilitados: list[str]
    descripcion: str


class PerfilesResponse(BaseModel):
    items: list[PerfilPredefinidoItem]


class UsuarioAdminItem(BaseModel):
    id: int
    email: str
    rol: str
    estado: str
    debe_cambiar_password: bool
    creado_en: datetime
    actualizado_en: Optional[datetime]
    creado_por: Optional[int]


class UsuariosListadoResponse(BaseModel):
    items: list[UsuarioAdminItem]
    total: int
    limit: int
    offset: int


class UsuarioCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    email: str
    rol: str
    password_inicial: str


class UsuarioUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    rol: Optional[str] = None
    estado: Optional[str] = None


class MensajeAccionResponse(BaseModel):
    message: str
