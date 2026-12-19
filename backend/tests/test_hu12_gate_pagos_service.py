"""Pruebas unitarias de cobertura (gate §7 HU-12) para src/modules/pagos/service.py.

Solo con mocks: sin MySQL, sin RabbitMQ ni red. Cubren los huecos del term-missing
del CI del PR #27 (listados, creación de dirección, checkout W-03/guest/delivery/
retiro, webhook, sandbox, confirmación/rechazo de pago, eventos y consultas de
pedido). Fuente de verdad: contratos/CONTRATO-CIERRE-HU-12.md (v1.0).
"""

from __future__ import annotations

from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from src.modules.auth.security import utcnow
from src.modules.carrito.models import Carrito
from src.modules.carrito.schemas import CarritoItemResponse, CarritoResponse, CheckoutResponse
from src.modules.carrito.service import CartActor
from src.modules.ocr.constants import RECETA_BLOCK_MESSAGE
from src.modules.pagos import gateway
from src.modules.pagos.models import Direccion, Pago, Pedido, Zona
from src.modules.pagos.schemas import CheckoutInput, DireccionInput
from src.modules.pagos.service import (
    DIRECCION_MESSAGE,
    EMPTY_CART_MESSAGE,
    RESERVA_MESSAGE,
    STRIPE_ERROR_MESSAGE,
    ZONA_MESSAGE,
    PagoService,
)

# ---------------------------------------------------------------------------
# Helpers de modelos SQLAlchemy (sin sesión): se crean vacíos y se setean
# atributos para no depender del constructor declarativo.
# ---------------------------------------------------------------------------


def _zona(id: int = 1, activo: bool = True) -> Zona:
    z = Zona()
    z.id = id
    z.nombre = "Centro"
    z.distrito = "Lima"
    z.tiempo_estimado_min = 30
    z.activo = activo
    return z


def _direccion(id: int = 5, usuario_id: int = 1, zona_id: int = 1, referencia=None) -> Direccion:
    d = Direccion()
    d.id = id
    d.usuario_id = usuario_id
    d.zona_id = zona_id
    d.direccion_linea1 = "Av. Principal 123"
    d.referencia = referencia
    d.telefono_contacto = "999888777"
    return d


def _carrito(
    id: int = 10,
    *,
    receta_id=None,
    reserva_expira_en=None,
    estado: str = "activo",
) -> Carrito:
    c = Carrito()
    c.id = id
    c.receta_id = receta_id
    c.reserva_expira_en = reserva_expira_en
    c.estado = estado
    return c


def _pago(
    *,
    payment_intent_id: str = "pi_test_abc",
    estado: str = "procesando",
    carrito_id: int = 10,
    usuario_id: int = 1,
    pedido_id=None,
) -> Pago:
    p = Pago()
    p.payment_intent_id = payment_intent_id
    p.estado = estado
    p.carrito_id = carrito_id
    p.usuario_id = usuario_id
    p.pedido_id = pedido_id
    p.direccion_id = None
    p.zona_id = 1
    p.metodo_entrega = "retiro"
    p.monto = 57.5
    p.moneda = "PEN"
    return p


def _pedido(
    id: int = 77,
    *,
    numero: str = "BL-10077",
    estado: str = "Registrado",
    metodo_entrega: str = "retiro",
    direccion_id=None,
) -> Pedido:
    p = Pedido()
    p.id = id
    p.numero = numero
    p.estado = estado
    p.monto = 57.5
    p.moneda = "PEN"
    p.metodo_entrega = metodo_entrega
    p.direccion_id = direccion_id
    p.usuario_id = 1
    p.zona_id = 1
    return p


def _item(producto_id: int = 1, cantidad: int = 2, reservada: int = 2, precio: float = 28.75):
    return SimpleNamespace(
        producto_id=producto_id,
        nombre="Paracetamol 500mg",
        cantidad=cantidad,
        cantidad_reservada=reservada,
        precio_unitario=precio,
        subtotal=round(precio * cantidad, 2),
    )


def _cart_response(total: float = 57.5) -> CarritoResponse:
    item = CarritoItemResponse(
        producto_id=1,
        nombre="Paracetamol 500mg",
        cantidad=2,
        precio_regular=30.0,
        descuento_porcentaje=5.0,
        precio_final=28.75,
        subtotal=57.5,
        ahorro=2.5,
        stock_disponible=10,
    )
    return CarritoResponse(
        items_oferta=[],
        items_regulares=[item],
        subtotal=total,
        ahorro_total=2.5,
        total=total,
        reserva_expira_en=utcnow() + timedelta(minutes=10),
    )


def _empty_cart_response() -> CarritoResponse:
    return CarritoResponse(
        items_oferta=[],
        items_regulares=[],
        subtotal=0.0,
        ahorro_total=0.0,
        total=0.0,
        reserva_expira_en=None,
    )


def _session() -> MagicMock:
    session = MagicMock()
    session.execute = AsyncMock()
    session.get = AsyncMock(return_value=None)
    session.scalar = AsyncMock(return_value=None)
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    session.rollback = AsyncMock()
    session.flush = AsyncMock()
    return session


def _result(items: list) -> MagicMock:
    result = MagicMock()
    result.scalars.return_value.all.return_value = items
    return result


def _cart_service() -> MagicMock:
    cs = MagicMock()
    cs._get_or_create_cart = AsyncMock()
    cs._get_items = AsyncMock(return_value=[])
    cs._get_product = AsyncMock()
    cs.get_cart = AsyncMock()
    cs.checkout_guest = AsyncMock()
    return cs


def _service() -> tuple[PagoService, MagicMock, MagicMock]:
    cs = _cart_service()
    inventory = MagicMock()
    inventory.confirm_deduction_batch = AsyncMock(return_value=True)
    inventory.release_reservation_batch = AsyncMock()
    return PagoService(cart_service=cs, inventory=inventory), cs, inventory


def _actor(*, guest: bool = False) -> CartActor:
    return CartActor(
        session_id="ses-gate-1",
        user_id=None if guest else 1,
        ip_address="127.0.0.1",
        is_guest=guest,
    )


@pytest.fixture
def settings(monkeypatch):
    settings = SimpleNamespace(
        app_env="test",
        stripe_secret_key="",
        stripe_webhook_secret="whsec_test",
        # S-04: confirmar_sandbox exige la bandera explícita SANDBOX_PAGOS=true;
        # sin ella el camino queda cerrado (403). Los casos fail-closed (producción
        # / clave real / sin bandera) se cubren en tests dedicados.
        sandbox_pagos=True,
        stripe_api_url="https://api.stripe.com/v1",
        checkout_prorroga_seconds=600,
        pedido_secuencia_base=10000,
        frontend_base_url="https://localhost:5173",
    )
    monkeypatch.setattr("src.modules.pagos.service.get_settings", lambda: settings)
    return settings


def _patch_intent(monkeypatch, intent=None, error: Exception | None = None):
    if error is not None:
        mock = AsyncMock(side_effect=error)
    else:
        mock = AsyncMock(return_value=intent)
    monkeypatch.setattr(gateway, "create_payment_intent", mock)
    return mock


# ---------------------------------------------------------------------------
# Listados (líneas 56 y 74)
# ---------------------------------------------------------------------------


async def test_listar_zonas_camino_feliz(settings):
    svc, _, _ = _service()
    session = _session()
    session.execute = AsyncMock(return_value=_result([_zona(1), _zona(2)]))

    zonas = await svc.listar_zonas(session)

    assert [z.id for z in zonas] == [1, 2]
    assert zonas[0].distrito == "Lima"


async def test_listar_direcciones_camino_feliz(settings):
    svc, _, _ = _service()
    session = _session()
    session.execute = AsyncMock(return_value=_result([_direccion(id=9)]))

    direcciones = await svc.listar_direcciones(session, usuario_id=1)

    assert len(direcciones) == 1
    assert direcciones[0].id == 9
    assert direcciones[0].direccion_linea1 == "Av. Principal 123"


# ---------------------------------------------------------------------------
# crear_direccion (líneas 89-100): zona inexistente/inactiva → 409 y alta feliz
# ---------------------------------------------------------------------------


async def test_crear_direccion_zona_inexistente_409(settings):
    svc, _, _ = _service()
    session = _session()
    session.get = AsyncMock(return_value=None)
    payload = DireccionInput(
        direccion_linea1="Av. Principal 123", telefono_contacto="999888777", zona_id=1
    )

    with pytest.raises(HTTPException) as exc:
        await svc.crear_direccion(session, usuario_id=1, payload=payload)

    assert exc.value.status_code == 409
    assert exc.value.detail == ZONA_MESSAGE
    session.commit.assert_not_awaited()


async def test_crear_direccion_zona_inactiva_409(settings):
    svc, _, _ = _service()
    session = _session()
    session.get = AsyncMock(return_value=_zona(activo=False))
    payload = DireccionInput(
        direccion_linea1="Av. Principal 123", telefono_contacto="999888777", zona_id=1
    )

    with pytest.raises(HTTPException) as exc:
        await svc.crear_direccion(session, usuario_id=1, payload=payload)

    assert exc.value.status_code == 409


async def test_crear_direccion_camino_feliz(settings):
    svc, _, _ = _service()
    session = _session()
    session.get = AsyncMock(return_value=_zona())
    session.refresh = AsyncMock(side_effect=lambda obj: setattr(obj, "id", 42))
    payload = DireccionInput(
        direccion_linea1="Av. Principal 123",
        referencia="Frente al parque",
        telefono_contacto="999888777",
        zona_id=1,
    )

    response = await svc.crear_direccion(session, usuario_id=7, payload=payload)

    assert response.id == 42
    assert response.zona_id == 1
    session.add.assert_called_once()
    session.commit.assert_awaited_once()


# ---------------------------------------------------------------------------
# iniciar_checkout: W-03 receta, guest, carrito vacío, métodos y validaciones
# ---------------------------------------------------------------------------


async def test_iniciar_checkout_bloquea_producto_con_receta_faltante(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=None, reserva_expira_en=utcnow() + timedelta(minutes=5))
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs._get_items = AsyncMock(return_value=[_item()])
    cs._get_product = AsyncMock(return_value={"requiere_receta": True})

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(session, _actor(), None)

    assert exc.value.status_code == 409
    assert exc.value.detail == RECETA_BLOCK_MESSAGE


async def test_iniciar_checkout_con_receta_validada_no_bloquea(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=77, reserva_expira_en=utcnow() + timedelta(minutes=5))
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.checkout_guest = AsyncMock(
        return_value=CheckoutResponse(
            message="Reserva extendida",
            reserva_expira_en=utcnow() + timedelta(hours=24),
        )
    )

    respuesta = await svc.iniciar_checkout(session, _actor(guest=True), None)

    assert respuesta.requiere_autenticacion is True
    cs._get_items.assert_not_awaited()


async def test_iniciar_checkout_guest_reserva_sin_pago(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=None, reserva_expira_en=utcnow() + timedelta(minutes=5))
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs._get_items = AsyncMock(return_value=[])
    cs.checkout_guest = AsyncMock(
        return_value=CheckoutResponse(
            message="Reserva extendida",
            reserva_expira_en=utcnow() + timedelta(hours=24),
        )
    )

    respuesta = await svc.iniciar_checkout(session, _actor(guest=True), None)

    assert respuesta.requiere_autenticacion is True
    cs.checkout_guest.assert_awaited_once()


async def test_iniciar_checkout_carrito_vacio_409(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=None)
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_empty_cart_response())

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(session, _actor(), CheckoutInput(metodo_entrega="retiro"))

    assert exc.value.status_code == 409
    assert exc.value.detail == EMPTY_CART_MESSAGE


async def test_iniciar_checkout_metodo_entrega_invalido_422(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=1)
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_cart_response())

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(session, _actor(), CheckoutInput(metodo_entrega="express"))

    assert exc.value.status_code == 422


async def test_iniciar_checkout_delivery_sin_direccion_409(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=1)
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_cart_response())

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(
            session, _actor(), CheckoutInput(metodo_entrega="delivery", direccion_id=None)
        )

    assert exc.value.status_code == 409
    assert "dirección" in exc.value.detail.lower()


async def test_iniciar_checkout_delivery_direccion_ajena_404(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=1)
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_cart_response())
    session.get = AsyncMock(return_value=_direccion(usuario_id=99))

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(
            session, _actor(), CheckoutInput(metodo_entrega="delivery", direccion_id=5)
        )

    assert exc.value.status_code == 404
    assert exc.value.detail == DIRECCION_MESSAGE


async def test_iniciar_checkout_delivery_zona_inactiva_409(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=1)
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_cart_response())
    direccion = _direccion(usuario_id=1, zona_id=2)

    async def _get(model, pk, **kwargs):
        if model is Direccion:
            return direccion
        if model is Zona:
            return _zona(id=2, activo=False)
        return None

    session.get = AsyncMock(side_effect=_get)

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(
            session, _actor(), CheckoutInput(metodo_entrega="delivery", direccion_id=5)
        )

    assert exc.value.status_code == 409
    assert exc.value.detail == ZONA_MESSAGE


async def test_iniciar_checkout_retiro_sin_zonas_disponibles_409(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=1)
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_cart_response())
    session.scalar = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(session, _actor(), CheckoutInput(metodo_entrega="retiro"))

    assert exc.value.status_code == 409
    assert exc.value.detail == ZONA_MESSAGE


async def test_iniciar_checkout_reserva_vencida_409(settings):
    svc, cs, _ = _service()
    session = _session()
    carrito_vigente = _carrito(receta_id=1, reserva_expira_en=utcnow() + timedelta(minutes=5))
    carrito_vencido = _carrito(
        receta_id=1, reserva_expira_en=utcnow() - timedelta(minutes=1)
    )
    cs._get_or_create_cart = AsyncMock(side_effect=[carrito_vigente, carrito_vencido])
    cs.get_cart = AsyncMock(return_value=_cart_response())

    def _scalar(stmt):
        return _zona() if "zonas" in str(stmt) else 0

    session.scalar = AsyncMock(side_effect=_scalar)

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(session, _actor(), CheckoutInput(metodo_entrega="retiro"))

    assert exc.value.status_code == 409
    assert exc.value.detail == RESERVA_MESSAGE


async def test_iniciar_checkout_fallo_stripe_revierte_y_502(settings, monkeypatch):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=1, reserva_expira_en=utcnow() + timedelta(minutes=5))
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_cart_response())
    _patch_intent(monkeypatch, error=gateway.StripeGatewayError("stripe caido"))

    def _scalar(stmt):
        return _zona() if "zonas" in str(stmt) else 0

    session.scalar = AsyncMock(side_effect=_scalar)

    with pytest.raises(HTTPException) as exc:
        await svc.iniciar_checkout(session, _actor(), CheckoutInput(metodo_entrega="retiro"))

    assert exc.value.status_code == 502
    assert exc.value.detail == STRIPE_ERROR_MESSAGE
    assert carrito.estado == "activo"
    session.add.assert_not_called()


async def test_iniciar_checkout_retiro_camino_feliz(settings, monkeypatch):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=1, reserva_expira_en=utcnow() + timedelta(minutes=5))
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_cart_response())
    intent = SimpleNamespace(payment_intent_id="pi_test_ok", client_secret="sec_ok")
    intent_mock = _patch_intent(monkeypatch, intent=intent)
    added: list = []
    session.add.side_effect = added.append

    def _scalar(stmt):
        return _zona() if "zonas" in str(stmt) else 0

    session.scalar = AsyncMock(side_effect=_scalar)

    response = await svc.iniciar_checkout(
        session, _actor(), CheckoutInput(metodo_entrega="retiro")
    )

    assert response.payment_intent_id == "pi_test_ok"
    assert response.monto == 57.5
    assert carrito.estado == "en_pago"
    assert added[0].metodo_entrega == "retiro"
    assert added[0].idempotencia_key == f"pedido-{carrito.id}-1"
    intent_mock.assert_awaited_once()
    session.commit.assert_awaited_once()


async def test_iniciar_checkout_delivery_camino_feliz(settings, monkeypatch):
    svc, cs, _ = _service()
    session = _session()
    carrito = _carrito(receta_id=1, reserva_expira_en=utcnow() + timedelta(minutes=5))
    cs._get_or_create_cart = AsyncMock(return_value=carrito)
    cs.get_cart = AsyncMock(return_value=_cart_response())
    direccion = _direccion(id=5, usuario_id=1, zona_id=3)
    intent = SimpleNamespace(payment_intent_id="pi_test_del", client_secret="sec_del")
    _patch_intent(monkeypatch, intent=intent)
    added: list = []
    session.add.side_effect = added.append

    async def _get(model, pk, **kwargs):
        if model is Direccion:
            return direccion
        if model is Zona:
            return _zona(id=3)
        return None

    session.get = AsyncMock(side_effect=_get)
    session.scalar = AsyncMock(return_value=0)

    response = await svc.iniciar_checkout(
        session, _actor(), CheckoutInput(metodo_entrega="delivery", direccion_id=5)
    )

    assert response.payment_intent_id == "pi_test_del"
    assert added[0].direccion_id == 5
    assert added[0].zona_id == 3
    assert added[0].metodo_entrega == "delivery"


# ---------------------------------------------------------------------------
# procesar_webhook (líneas 223, 225-228)
# ---------------------------------------------------------------------------


async def test_procesar_webhook_sin_id_retorna_false(settings):
    svc, _, _ = _service()
    session = _session()

    procesado = await svc.procesar_webhook(
        session, {"type": "payment_intent.succeeded", "data": {"object": {}}}
    )

    assert procesado is False


async def test_procesar_webhook_tipo_desconocido_retorna_false(settings):
    svc, _, _ = _service()
    session = _session()

    procesado = await svc.procesar_webhook(
        session, {"type": "charge.refunded", "data": {"object": {"id": "ch_1"}}}
    )

    assert procesado is False


async def test_procesar_webhook_succeeded_delega_en_confirmacion(settings):
    svc, _, _ = _service()
    session = _session()
    svc._confirmar_pago = AsyncMock(return_value=True)

    procesado = await svc.procesar_webhook(
        session, {"type": "payment_intent.succeeded", "data": {"object": {"id": "pi_1"}}}
    )

    assert procesado is True
    svc._confirmar_pago.assert_awaited_once_with(session, "pi_1")


async def test_procesar_webhook_failed_delega_en_rechazo(settings):
    svc, _, _ = _service()
    session = _session()
    svc._rechazar_pago = AsyncMock(return_value=True)

    procesado = await svc.procesar_webhook(
        session,
        {"type": "payment_intent.payment_failed", "data": {"object": {"id": "pi_2"}}},
    )

    assert procesado is True
    svc._rechazar_pago.assert_awaited_once_with(session, "pi_2")


# ---------------------------------------------------------------------------
# confirmar_sandbox (líneas 239-245, 247-251, 259-267, 280-287)
# ---------------------------------------------------------------------------


async def test_confirmar_sandbox_deshabilitado_en_produccion_403(settings):
    settings.app_env = "production"
    svc, _, _ = _service()
    session = _session()

    with pytest.raises(HTTPException) as exc:
        await svc.confirmar_sandbox(session, "pi_test_1", 1, "succeeded")

    assert exc.value.status_code == 403


async def test_confirmar_sandbox_rechaza_clave_stripe_real_403(settings):
    settings.stripe_secret_key = "sk_live_1234567890"
    svc, _, _ = _service()
    session = _session()

    with pytest.raises(HTTPException) as exc:
        await svc.confirmar_sandbox(session, "pi_test_1", 1, "succeeded")

    assert exc.value.status_code == 403


async def test_confirmar_sandbox_prefijo_invalido_400(settings):
    svc, _, _ = _service()
    session = _session()

    with pytest.raises(HTTPException) as exc:
        await svc.confirmar_sandbox(session, "pi_123", 1, "succeeded")

    assert exc.value.status_code == 400
    assert "pi_test_" in exc.value.detail


async def test_confirmar_sandbox_pago_no_encontrado_404(settings):
    svc, _, _ = _service()
    session = _session()
    session.scalar = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.confirmar_sandbox(session, "pi_test_1", 1, "succeeded")

    assert exc.value.status_code == 404


async def test_confirmar_sandbox_camino_feliz(settings):
    svc, _, _ = _service()
    session = _session()
    pago_procesando = _pago(estado="procesando")
    pago_confirmado = _pago(estado="confirmado")
    session.scalar = AsyncMock(side_effect=[pago_procesando, pago_confirmado])
    svc.procesar_webhook = AsyncMock(return_value=True)

    response = await svc.confirmar_sandbox(session, "pi_test_1", 1, "succeeded")

    assert response.recibido is True
    assert response.procesado is True
    assert response.estado == "confirmado"


async def test_confirmar_sandbox_pago_desaparece_usa_estado_previo(settings):
    svc, _, _ = _service()
    session = _session()
    pago_procesando = _pago(estado="procesando")
    session.scalar = AsyncMock(side_effect=[pago_procesando, None])
    svc.procesar_webhook = AsyncMock(return_value=False)

    response = await svc.confirmar_sandbox(session, "pi_test_1", 1, "failed")

    assert response.procesado is False
    assert response.estado == "procesando"


# ---------------------------------------------------------------------------
# _confirmar_pago (líneas 297-328, 331-335, 353-355)
# ---------------------------------------------------------------------------


async def test_confirmar_pago_sin_pago_retorna_false(settings):
    svc, _, _ = _service()
    session = _session()
    session.scalar = AsyncMock(return_value=None)

    assert await svc._confirmar_pago(session, "pi_x") is False


async def test_confirmar_pago_estado_no_procesable_retorna_false(settings):
    svc, _, _ = _service()
    session = _session()
    session.scalar = AsyncMock(return_value=_pago(estado="confirmado"))

    assert await svc._confirmar_pago(session, "pi_x") is False


async def test_confirmar_pago_carrito_inexistente_retorna_false(settings):
    svc, _, _ = _service()
    session = _session()
    session.scalar = AsyncMock(return_value=_pago(estado="procesando"))
    session.get = AsyncMock(return_value=None)

    assert await svc._confirmar_pago(session, "pi_x") is False


def _prepare_confirmacion(svc, cs, session, *, conforme: bool, con_producto: bool):
    """Armaza el escenario completo de _confirmar_pago sobre mocks."""
    pago = _pago(estado="procesando")
    cart = _carrito(estado="en_pago", reserva_expira_en=utcnow() + timedelta(minutes=5))
    item = _item()
    session.scalar = AsyncMock(return_value=pago)
    session.get = AsyncMock(return_value=cart)
    cs._get_items = AsyncMock(return_value=[item])
    svc.inventory.confirm_deduction_batch = AsyncMock(return_value=conforme)
    if con_producto:
        cs._get_product = AsyncMock(return_value={"nombre": "Paracetamol 500mg"})
    else:
        cs._get_product = AsyncMock(side_effect=HTTPException(status_code=404, detail="x"))
    added: list = []
    session.add.side_effect = added.append
    session.flush = AsyncMock(
        side_effect=lambda *a, **k: setattr(added[-1], "id", 42) if added else None
    )
    return pago, cart, item, added


async def test_confirmar_pago_camino_feliz_registra_pedido(settings, monkeypatch):
    svc, cs, _ = _service()
    session = _session()
    publicar = AsyncMock()
    monkeypatch.setattr("src.modules.pagos.service.publish_event", publicar)
    pago, cart, item, added = _prepare_confirmacion(
        svc, cs, session, conforme=True, con_producto=True
    )

    procesado = await svc._confirmar_pago(session, "pi_x")

    assert procesado is True
    assert pago.estado == "confirmado"
    assert pago.pedido_id == 42
    assert cart.estado == "completado"
    pedido = added[0]
    assert pedido.estado == "Registrado"
    assert pedido.numero.startswith("BL-")
    assert len(added) == 2  # pedido + 1 PedidoItem
    session.commit.assert_awaited_once()
    assert publicar.await_count >= 1


async def test_confirmar_producto_desconocido_usa_nombre_fallback(settings, monkeypatch):
    svc, cs, _ = _service()
    session = _session()
    monkeypatch.setattr("src.modules.pagos.service.publish_event", AsyncMock())
    _, _, _, added = _prepare_confirmacion(svc, cs, session, conforme=True, con_producto=False)

    procesado = await svc._confirmar_pago(session, "pi_x")

    assert procesado is True
    item_agregado = added[1]
    assert item_agregado.nombre == f"Producto {item_agregado.producto_id}"


async def test_confirmar_pago_incidencia_stock(settings, monkeypatch):
    svc, cs, _ = _service()
    session = _session()
    monkeypatch.setattr("src.modules.pagos.service.publish_event", AsyncMock())
    pago, cart, _, added = _prepare_confirmacion(
        svc, cs, session, conforme=False, con_producto=True
    )

    procesado = await svc._confirmar_pago(session, "pi_x")

    assert procesado is True
    assert added[0].estado == "incidencia_stock"
    assert pago.estado == "confirmado"


# ---------------------------------------------------------------------------
# _rechazar_pago (líneas 366-369, 377-385)
# ---------------------------------------------------------------------------


async def test_rechazar_pago_sin_pago_retorna_false(settings):
    svc, _, _ = _service()
    session = _session()
    session.scalar = AsyncMock(return_value=None)

    assert await svc._rechazar_pago(session, "pi_x") is False


async def test_rechazar_pago_carrito_aun_asi_rechaza(settings):
    svc, _, _ = _service()
    session = _session()
    pago = _pago(estado="procesando")
    session.scalar = AsyncMock(return_value=pago)
    session.get = AsyncMock(return_value=None)

    procesado = await svc._rechazar_pago(session, "pi_x")

    assert procesado is True
    assert pago.estado == "rechazado"
    session.commit.assert_awaited_once()


async def test_rechazar_pago_libera_reservas_y_reactiva_carrito(settings):
    svc, cs, inventory = _service()
    session = _session()
    pago = _pago(estado="procesando")
    cart = _carrito(estado="en_pago", reserva_expira_en=utcnow() + timedelta(minutes=5))
    item = _item(reservada=2)
    session.scalar = AsyncMock(return_value=pago)
    session.get = AsyncMock(return_value=cart)
    cs._get_items = AsyncMock(return_value=[item])

    procesado = await svc._rechazar_pago(session, "pi_x")

    assert procesado is True
    inventory.release_reservation_batch.assert_awaited_once_with(session, [(1, 2)])
    assert item.cantidad_reservada == 0
    assert cart.estado == "activo"
    assert cart.reserva_expira_en is None
    assert pago.estado == "rechazado"


# ---------------------------------------------------------------------------
# _publicar_eventos (líneas 411-418): el fallo del broker no propaga
# ---------------------------------------------------------------------------


async def test_publicar_eventos_toleranza_fallo_broker(settings, monkeypatch, caplog):
    import logging

    svc, _, _ = _service()
    monkeypatch.setattr(
        "src.modules.pagos.service.publish_event",
        AsyncMock(side_effect=RuntimeError("broker caido")),
    )
    caplog.set_level(logging.WARNING)
    pedido = _pedido()

    await svc._publicar_eventos(pedido)  # no debe lanzar

    warnings = [r for r in caplog.records if r.levelno >= logging.WARNING]
    assert warnings, "debería registrar el fallo de publicación"


# ---------------------------------------------------------------------------
# estado_pago (líneas 429-441)
# ---------------------------------------------------------------------------


async def test_estado_pago_no_encontrado_404(settings):
    svc, _, _ = _service()
    session = _session()
    session.scalar = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.estado_pago(session, "pi_x", usuario_id=1)

    assert exc.value.status_code == 404


async def test_estado_pago_confirmado_con_pedido(settings):
    svc, _, _ = _service()
    session = _session()
    pago = _pago(estado="confirmado", pedido_id=77)
    entity = _pedido(id=77, numero="BL-10077")
    session.scalar = AsyncMock(return_value=pago)
    session.get = AsyncMock(return_value=entity)

    response = await svc.estado_pago(session, "pi_x", usuario_id=1)

    assert response.estado == "confirmado"
    assert response.pedido is not None
    assert response.pedido.numero == "BL-10077"
    assert response.pedido.monto == 57.5


async def test_estado_pago_sin_pedido_asociado(settings):
    svc, _, _ = _service()
    session = _session()
    session.scalar = AsyncMock(return_value=_pago(estado="procesando"))

    response = await svc.estado_pago(session, "pi_x", usuario_id=1)

    assert response.estado == "procesando"
    assert response.pedido is None


# ---------------------------------------------------------------------------
# obtener_pedido (líneas 451-475)
# ---------------------------------------------------------------------------


async def test_obtener_pedido_no_encontrado_404(settings):
    svc, _, _ = _service()
    session = _session()
    session.scalar = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc:
        await svc.obtener_pedido(session, "BL-999", usuario_id=1)

    assert exc.value.status_code == 404


async def test_obtener_pedido_retiro_camino_feliz(settings):
    svc, _, _ = _service()
    session = _session()
    pedido = _pedido(numero="BL-10077", metodo_entrega="retiro")
    item = _item()
    result = _result([item])
    session.scalar = AsyncMock(return_value=pedido)
    session.execute = AsyncMock(return_value=result)

    response = await svc.obtener_pedido(session, "BL-10077", usuario_id=1)

    assert response.numero == "BL-10077"
    assert response.entrega == "Retiro en botica"
    assert len(response.items) == 1
    assert response.items[0].subtotal == 57.5


async def test_obtener_pedido_delivery_con_referencia(settings):
    svc, _, _ = _service()
    session = _session()
    pedido = _pedido(numero="BL-10078", metodo_entrega="delivery", direccion_id=5)
    item = _item()
    result = _result([item])
    session.scalar = AsyncMock(return_value=pedido)
    session.execute = AsyncMock(return_value=result)
    session.get = AsyncMock(return_value=_direccion(id=5, referencia="Frente al parque"))

    response = await svc.obtener_pedido(session, "BL-10078", usuario_id=1)

    assert response.entrega == "Av. Principal 123 (Frente al parque)"


async def test_obtener_pedido_delivery_sin_direccion_resuelve(settings):
    svc, _, _ = _service()
    session = _session()
    pedido = _pedido(numero="BL-10079", metodo_entrega="delivery", direccion_id=9)
    result = _result([_item()])
    session.scalar = AsyncMock(return_value=pedido)
    session.execute = AsyncMock(return_value=result)
    session.get = AsyncMock(return_value=None)

    response = await svc.obtener_pedido(session, "BL-10079", usuario_id=1)

    assert response.entrega == "Retiro en botica"
