from typing import Optional, Union

from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import get_settings
from src.core.csrf import ACCESS_TOKEN_COOKIE
from src.core.database import get_db_session
from src.core.rbac import resolve_principal
from src.modules.carrito.guest_session import (
    firmar_guest_session,
    nueva_guest_session_id,
    verificar_guest_session,
)
from src.modules.carrito.schemas import (
    CarritoItemInput,
    CarritoResponse,
    CantidadInput,
    CheckoutResponse,
)
from src.modules.carrito.service import CartActor, CartService
from src.modules.pagos.schemas import CheckoutInput, CheckoutPagoResponse

router = APIRouter(tags=["Carrito"])
_bearer = HTTPBearer(auto_error=False)
GUEST_COOKIE = "guest_session_id"


def get_cart_service() -> CartService:
    return CartService()


async def get_cart_actor(
    request: Request,
    response: Response,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    session: AsyncSession = Depends(get_db_session),
) -> CartActor:
    user_id: Optional[int] = None
    # S-13 (Bearer-first): resolver principal con Bearer O cookie access_token; el
    # guest queda solo cuando no hay ni Bearer ni cookie access_token.
    if credentials is not None or request.cookies.get(ACCESS_TOKEN_COOKIE):
        principal = await resolve_principal(
            request,
            credentials,
            session,
            allow_password_change_pending=False,
        )
        user_id = principal.usuario_id

    forwarded = request.headers.get("X-Forwarded-For")
    ip_address = (
        forwarded.split(",")[0].strip()
        if forwarded
        else (request.client.host if request.client else "unknown")
    )
    if user_id is not None:
        return CartActor(
            session_id=f"user:{user_id}",
            user_id=user_id,
            ip_address=ip_address,
            is_guest=False,
        )

    settings = get_settings()
    cookie_value = request.cookies.get(GUEST_COOKIE)
    session_id = (
        verificar_guest_session(cookie_value, settings.guest_cart_secret)
        if cookie_value
        else None
    )
    if session_id is None:
        # S-02: sin cookie o cookie invalida (firma, formato o prefijo `user:`) ->
        # se ignora en silencio y se regenera una sesion guest nueva (200, nunca
        # 400/403). El carrito de otro usuario no se lee ni se modifica.
        session_id = nueva_guest_session_id()
        response.set_cookie(
            GUEST_COOKIE,
            firmar_guest_session(session_id, settings.guest_cart_secret),
            max_age=settings.cart_reservation_ttl_seconds,
            httponly=True,
            samesite="lax",
            secure=settings.app_env == "production",
        )
    return CartActor(
        session_id=session_id,
        user_id=None,
        ip_address=ip_address,
        is_guest=True,
    )


@router.get("/carrito", response_model=CarritoResponse)
async def get_cart(
    actor: CartActor = Depends(get_cart_actor),
    session: AsyncSession = Depends(get_db_session),
    service: CartService = Depends(get_cart_service),
) -> CarritoResponse:
    return await service.get_cart(session, actor)


@router.post("/carrito/items", response_model=CarritoResponse)
async def add_cart_item(
    payload: CarritoItemInput,
    actor: CartActor = Depends(get_cart_actor),
    session: AsyncSession = Depends(get_db_session),
    service: CartService = Depends(get_cart_service),
) -> CarritoResponse:
    return await service.add_item(session, actor, payload)


@router.patch("/carrito/items/{producto_id}", response_model=CarritoResponse)
async def update_cart_item(
    producto_id: int,
    payload: CantidadInput,
    actor: CartActor = Depends(get_cart_actor),
    session: AsyncSession = Depends(get_db_session),
    service: CartService = Depends(get_cart_service),
) -> CarritoResponse:
    return await service.update_item(session, actor, producto_id, payload)


@router.delete("/carrito/items/{producto_id}", response_model=CarritoResponse)
async def delete_cart_item(
    producto_id: int,
    actor: CartActor = Depends(get_cart_actor),
    session: AsyncSession = Depends(get_db_session),
    service: CartService = Depends(get_cart_service),
) -> CarritoResponse:
    return await service.delete_item(session, actor, producto_id)


@router.post("/checkout", response_model=Union[CheckoutPagoResponse, CheckoutResponse])
async def checkout(
    payload: Optional[CheckoutInput] = None,
    actor: CartActor = Depends(get_cart_actor),
    session: AsyncSession = Depends(get_db_session),
    service: CartService = Depends(get_cart_service),
):
    # El caso guest sigue siendo el checkout HU-05 (solo reserva); el caso
    # autenticado se delega al modulo de pagos (ADR-0013).
    from src.modules.pagos.service import PagoService

    pago_service = PagoService(cart_service=service)
    return await pago_service.iniciar_checkout(session, actor, payload)
