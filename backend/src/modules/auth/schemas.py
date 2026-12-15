from typing import Optional

from pydantic import BaseModel, ConfigDict


class RegistroRequest(BaseModel):
    """Peticion de autoregistro con correo electronico y consentimiento LPDP (HU-01 / HU-12)."""

    model_config = ConfigDict(extra="ignore")

    email: str
    acepta_tratamiento_datos: Optional[bool] = None


class ActivacionRequest(BaseModel):
    """Peticion de activacion: token opaco + nueva contrasena del cliente."""

    model_config = ConfigDict(extra="ignore")

    token: str
    password: str


class LoginRequest(BaseModel):
    """Peticion de inicio de sesion con email y contrasena."""

    model_config = ConfigDict(extra="ignore")

    email: str
    password: str


class RecuperarRequest(BaseModel):
    """Peticion de recuperacion con el email de la cuenta."""

    model_config = ConfigDict(extra="ignore")

    email: str


class RestablecerRequest(BaseModel):
    """Peticion de restablecimiento con token opaco y nueva contrasena."""

    model_config = ConfigDict(extra="ignore")

    token: str
    password: str


class CambiarContrasenaRequest(BaseModel):
    """Peticion de cambio obligatorio de contrasena inicial (HU-12 / DA-02 A)."""

    model_config = ConfigDict(extra="ignore")

    nueva_password: str


class MensajeResponse(BaseModel):
    """Respuesta generica con un unico mensaje visible."""

    message: str


class UsuarioPublico(BaseModel):
    """Representacion publica del usuario dentro de la respuesta de login."""

    id: int
    email: str
    rol: str
    debe_cambiar_password: bool = False


class LoginResponse(BaseModel):
    """Respuesta de login con JWT de acceso y perfil del usuario (ADR-0004 v2)."""

    access_token: str
    token_type: str
    expires_in: int
    usuario: UsuarioPublico


class MeResponse(BaseModel):
    """Perfil de la sesion activa (GET /api/v1/auth/me)."""

    id: int
    email: str
    rol: str
    estado: str
    debe_cambiar_password: bool = False
