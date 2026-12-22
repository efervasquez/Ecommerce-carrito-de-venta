import json
import os
from functools import lru_cache
from typing import List, Tuple, Union
from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# S-01 (SECURITY-REPORT.md): valor historico publico que ya no se acepta en
# ningun entorno; se conserva solo para rechazarlo de forma explicita.
JWT_SECRET_HISTORICO = "insecure-dev-secret-cambiar-en-produccion"
JWT_SECRET_MIN_BYTES = 32
# S-02 (SECURITY-REPORT.md): secreto dedicado para firmar la cookie guest.
GUEST_CART_SECRET_MIN_BYTES = 32
# S-04 (SECURITY-REPORT.md): en produccion las claves de Stripe no pueden faltar
# ni usar el placeholder (mismo criterio que gateway.PLACEHOLDER_PREFIX).
STRIPE_PLACEHOLDER_PREFIX = "REEMPLAZAR"


class Settings(BaseSettings):
    app_env: str = Field(default="development", alias="APP_ENV")
    app_port: int = Field(default=8000, alias="APP_PORT")
    log_level: str = Field(default="INFO", alias="LOG_LEVEL")
    cors_origins: Union[List[str], str] = Field(
        default=["http://localhost:5173", "http://127.0.0.1:5173"],
        alias="CORS_ORIGINS",
    )

    # MySQL Database Settings
    mysql_host: str = Field(default="127.0.0.1", alias="MYSQL_HOST")
    mysql_port: int = Field(default=3306, alias="MYSQL_PORT")
    mysql_user: str = Field(default="ecommerce_user", alias="MYSQL_USER")
    mysql_password: str = Field(default="ecommerce_pass", alias="MYSQL_PASSWORD")
    mysql_db: str = Field(default="ecommerce_botica", alias="MYSQL_DB")
    mysql_pool_size: int = Field(default=10, alias="MYSQL_POOL_SIZE")
    mysql_max_overflow: int = Field(default=5, alias="MYSQL_MAX_OVERFLOW")

    # RabbitMQ Settings
    rabbitmq_url: str = Field(
        default="amqp://guest:guest@localhost:5672/", alias="RABBITMQ_URL"
    )

    # Seguridad y Autenticacion (ADR-0004, ADR-0017, ADR-0018)
    # S-01: sin valor por defecto (el default historico era publico). El secreto
    # se define por variable de entorno y es obligatorio en todos los entornos:
    # si falta, esta vacio, es el valor historico o mide menos de 32 bytes, el
    # arranque falla (ver validar_jwt_secret).
    jwt_secret: str = Field(default="", alias="JWT_SECRET")
    jwt_expires_seconds: int = Field(default=3600, alias="JWT_EXPIRES_SECONDS")
    frontend_base_url: str = Field(
        default="https://localhost:5173", alias="FRONTEND_BASE_URL"
    )

    # Catalogo de lectura CQRS / Meilisearch (ADR-0005, ADR-0006)
    meilisearch_url: str = Field(
        default="http://127.0.0.1:7700", alias="MEILISEARCH_URL"
    )
    meilisearch_api_key: str = Field(default="", alias="MEILISEARCH_API_KEY")
    meilisearch_index: str = Field(default="productos", alias="MEILISEARCH_INDEX")
    catalog_seed_fallback: bool = Field(default=True, alias="CATALOG_SEED_FALLBACK")

    # Carrito y reservas (ADR-0011, ADR-0016)
    # S-02: secreto dedicado para firmar la cookie guest_session_id. Obligatorio
    # en todos los entornos (>=32 bytes) y sin default (ver validar_guest_cart_secret).
    guest_cart_secret: str = Field(default="", alias="GUEST_CART_SECRET")
    cart_reservation_ttl_seconds: int = Field(
        default=86400, alias="CART_RESERVATION_TTL_SECONDS"
    )
    guest_max_units_per_sku: int = Field(default=3, alias="GUEST_MAX_UNITS_PER_SKU")
    guest_max_distinct_products: int = Field(
        default=10, alias="GUEST_MAX_DISTINCT_PRODUCTS"
    )
    guest_max_reserved_units_per_ip: int = Field(
        default=15, alias="GUEST_MAX_RESERVED_UNITS_PER_IP"
    )
    cart_add_burst: int = Field(default=5, alias="CART_ADD_BURST")
    checkout_rate_limit_per_minute: int = Field(
        default=3, alias="CHECKOUT_RATE_LIMIT_PER_MINUTE"
    )

    # Pasarela de pagos Stripe Sandbox (ADR-0013). Sin secretos reales en el codigo.
    # S-04: bandera explicita (fail-closed, por defecto false) que habilita los
    # caminos de sandbox: fallback whsec_test del webhook y
    # POST /pagos/{id}/sandbox-confirmar. En produccion sigue cerrado aunque
    # la bandera este activa.
    sandbox_pagos: bool = Field(default=False, alias="SANDBOX_PAGOS")
    stripe_secret_key: str = Field(default="", alias="STRIPE_SECRET_KEY")
    stripe_publishable_key: str = Field(default="", alias="STRIPE_PUBLISHABLE_KEY")
    stripe_webhook_secret: str = Field(default="", alias="STRIPE_WEBHOOK_SECRET")
    stripe_api_url: str = Field(
        default="https://api.stripe.com/v1", alias="STRIPE_API_URL"
    )
    checkout_prorroga_seconds: int = Field(
        default=600, alias="CHECKOUT_PRORROGA_SECONDS"
    )
    pedido_secuencia_base: int = Field(default=10000, alias="PEDIDO_SECUENCIA_BASE")

    # OCR de recetas (ADR-0008, ADR-0015)
    ocr_test_mode: bool = Field(default=False, alias="OCR_TEST_MODE")
    ocr_worker_enabled: bool = Field(default=True, alias="OCR_WORKER_ENABLED")
    ocr_poll_interval_ms: int = Field(default=1500, alias="OCR_POLL_INTERVAL_MS")
    ocr_confidence_threshold: float = Field(default=65.0, alias="OCR_CONFIDENCE_THRESHOLD")
    tesseract_cmd: str = Field(default="", alias="TESSERACT_CMD")

    # Despacho logistico y seed RBAC (HU-08). Credenciales solo por entorno.
    seed_rbac_users: bool = Field(default=False, alias="SEED_RBAC_USERS")
    seed_admin_email: str = Field(default="", alias="SEED_ADMIN_EMAIL")
    seed_admin_password: str = Field(default="", alias="SEED_ADMIN_PASSWORD")
    seed_motorizado_email: str = Field(default="", alias="SEED_MOTORIZADO_EMAIL")
    seed_motorizado_password: str = Field(default="", alias="SEED_MOTORIZADO_PASSWORD")

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            v_trimmed = v.strip()
            if v_trimmed.startswith("[") and v_trimmed.endswith("]"):
                try:
                    return json.loads(v_trimmed)
                except Exception:
                    pass
            return [origin.strip() for origin in v_trimmed.split(",") if origin.strip()]
        return v

    @model_validator(mode="after")
    def validar_jwt_secret(self) -> "Settings":
        """S-01: arranque fail-closed en todos los entornos (decision A7, opcion A).

        JWT_SECRET es obligatorio sin importar APP_ENV: si falta, esta vacio, es
        el valor historico o mide menos de JWT_SECRET_MIN_BYTES bytes, no se
        construye Settings y la aplicacion no arranca.
        """
        if not self.jwt_secret:
            raise ValueError(
                "JWT_SECRET no esta definido: es obligatorio en todos los "
                "entornos (S-01)."
            )
        if self.jwt_secret == JWT_SECRET_HISTORICO:
            raise ValueError(
                "JWT_SECRET usa el valor historico publico: genera uno nuevo de "
                f"al menos {JWT_SECRET_MIN_BYTES} bytes (S-01)."
            )
        if len(self.jwt_secret.encode("utf-8")) < JWT_SECRET_MIN_BYTES:
            raise ValueError(
                f"JWT_SECRET debe medir al menos {JWT_SECRET_MIN_BYTES} bytes (S-01)."
            )
        return self

    @model_validator(mode="after")
    def validar_guest_cart_secret(self) -> "Settings":
        """S-02: arranque fail-closed para el secreto de la cookie guest.

        Mismo criterio que S-01/A7: obligatorio en todos los entornos, sin
        default y con un minimo de GUEST_CART_SECRET_MIN_BYTES bytes.
        """
        if not self.guest_cart_secret:
            raise ValueError(
                "GUEST_CART_SECRET no esta definido: es obligatorio en todos los "
                "entornos (S-02)."
            )
        if len(self.guest_cart_secret.encode("utf-8")) < GUEST_CART_SECRET_MIN_BYTES:
            raise ValueError(
                f"GUEST_CART_SECRET debe medir al menos "
                f"{GUEST_CART_SECRET_MIN_BYTES} bytes (S-02)."
            )
        return self

    @model_validator(mode="after")
    def validar_credenciales_produccion(self) -> "Settings":
        """S-12: sin credenciales por defecto en produccion (solo APP_ENV=production).

        En desarrollo se conservan los defaults (no-regresion S12e). Distinto de
        S-01/A7/S-02, que son fail-closed en todos los entornos: aqui la
        remediation del hallazgo es explicita solo para produccion.
        """
        if self.app_env.strip().lower() != "production":
            return self
        pendientes = []
        if not self.mysql_password or self.mysql_password == "ecommerce_pass":
            pendientes.append("MYSQL_PASSWORD")
        if not self.rabbitmq_url or "guest:guest" in self.rabbitmq_url:
            pendientes.append("RABBITMQ_URL")
        if not self.meilisearch_api_key:
            pendientes.append("MEILISEARCH_API_KEY")
        if pendientes:
            raise ValueError(
                "Credenciales por defecto en produccion (S-12): "
                + ", ".join(pendientes)
                + ". Define valores reales por variable de entorno."
            )
        return self

    @model_validator(mode="after")
    def validar_stripe_produccion(self) -> "Settings":
        """S-04: en produccion las claves de Stripe son obligatorias y reales.

        Fail-closed solo para APP_ENV=production (en desarrollo se conservan los
        defaults de sandbox). Se rechazan valores ausentes, vacios o que usen el
        placeholder REEMPLAZAR (mismo criterio que gateway._using_real_stripe).
        """
        if self.app_env.strip().lower() != "production":
            return self
        if (
            not self.stripe_secret_key.strip()
            or STRIPE_PLACEHOLDER_PREFIX in self.stripe_secret_key
        ):
            raise ValueError(
                "STRIPE_SECRET_KEY no está definido o usa el placeholder "
                "REEMPLAZAR: es obligatorio en producción (S-04)."
            )
        if (
            not self.stripe_webhook_secret.strip()
            or STRIPE_PLACEHOLDER_PREFIX in self.stripe_webhook_secret
        ):
            raise ValueError(
                "STRIPE_WEBHOOK_SECRET no está definido o usa el placeholder "
                "REEMPLAZAR: es obligatorio en producción (S-04)."
            )
        return self

    @property
    def database_url(self) -> str:
        return (
            f"mysql+aiomysql://{self.mysql_user}:{self.mysql_password}@"
            f"{self.mysql_host}:{self.mysql_port}/{self.mysql_db}"
        )


@lru_cache(maxsize=32)
def _get_cached_settings(
    cwd: str,
    env_snapshot: Tuple[Tuple[str, str], ...],
) -> Settings:
    # KAN-14: incluir entorno y cwd en la clave de cache para que mutaciones
    # temporales (p. ej. monkeypatch en pruebas) no contaminen llamadas futuras.
    return Settings()


def _build_env_snapshot() -> Tuple[Tuple[str, str], ...]:
    # Excluir PYTEST_CURRENT_TEST para reutilizar la cache entre pruebas con el mismo entorno.
    return tuple(
        sorted(
            (key, value)
            for key, value in os.environ.items()
            if key != "PYTEST_CURRENT_TEST"
        )
    )


def get_settings() -> Settings:
    return _get_cached_settings(os.getcwd(), _build_env_snapshot())


get_settings.cache_clear = _get_cached_settings.cache_clear  # type: ignore[attr-defined]
get_settings.cache_info = _get_cached_settings.cache_info  # type: ignore[attr-defined]
