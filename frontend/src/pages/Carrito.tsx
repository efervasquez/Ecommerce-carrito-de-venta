import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { LeerReceta } from '../components/LeerReceta';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  PRODUCT_PLACEHOLDER_URL,
} from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import {
  CartItem,
  CartResponse,
  checkoutCart,
  deleteCartItem,
  getCart,
  updateCartItem,
} from '../services/cart';
import { useAuthStore } from '../store/useAuthStore';
import styles from './Carrito.module.css';

export const Carrito: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const cartQuery = useQuery({ queryKey: ['carrito'], queryFn: getCart });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isAuthenticated = Boolean(accessToken || localStorage.getItem('access_token'));

  const updateMutation = useMutation({
    mutationFn: ({ productId, quantity }: { productId: number; quantity: number }) =>
      updateCartItem(productId, quantity),
    onSuccess: (data: CartResponse) => {
      queryClient.setQueryData(['carrito'], data);
      setErrorMessage(null);
    },
    onError: (error: Error) => {
      setStatusMessage(null);
      setErrorMessage(error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (productId: number) => deleteCartItem(productId),
    onSuccess: (data: CartResponse) => {
      queryClient.setQueryData(['carrito'], data);
      setErrorMessage(null);
    },
    onError: (error: Error) => {
      setStatusMessage(null);
      setErrorMessage(error.message);
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: checkoutCart,
    onSuccess: (data) => {
      queryClient.setQueryData<CartResponse>(['carrito'], (current) =>
        current ? { ...current, reserva_expira_en: data.reserva_expira_en } : current,
      );
      setErrorMessage(null);
      setStatusMessage(`${data.message} Reserva expira en ${formatDate(data.reserva_expira_en)}.`);
      navigate('/login?next=/checkout');
    },
    onError: (error: Error) => {
      setStatusMessage(null);
      setErrorMessage(error.message);
    },
  });

  if (cartQuery.isLoading) {
    return (
      <PageMain className={styles.page}>
        <p role="status" className={styles.status}>
          Cargando carrito...
        </p>
      </PageMain>
    );
  }

  if (cartQuery.isError) {
    return (
      <PageMain className={styles.page}>
        <AlertBanner variant="error">{cartQuery.error.message}</AlertBanner>
      </PageMain>
    );
  }

  const cart = cartQuery.data;
  if (!cart) return null;

  const totalItems = cart.items_oferta.length + cart.items_regulares.length;

  // CTA único respetando PA-06 / DT-07.1:
  // - Autenticado: va directo a /checkout sin invocar POST /api/v1/checkout.
  // - Guest sin reserva: invoca POST /api/v1/checkout y redirige a /login?next=/checkout.
  // - Guest con reserva activa: redirige directo a /login?next=/checkout sin re-invocar POST.
  const handleContinueToPayment = () => {
    setErrorMessage(null);
    if (isAuthenticated) {
      navigate('/checkout');
      return;
    }
    if (cart.reserva_expira_en) {
      navigate('/login?next=/checkout');
      return;
    }
    checkoutMutation.mutate();
  };

  const renderItem = (item: CartItem) => {
    const canDecrement = item.cantidad > 1 && !updateMutation.isPending;
    const canIncrement = item.cantidad < item.stock_disponible && !updateMutation.isPending;

    return (
      <Card key={item.producto_id} as="article" className={styles.itemCard}>
        <div className={styles.imageFrame}>
          <img
            src={item.imagen_url ?? PRODUCT_PLACEHOLDER_URL}
            alt={item.nombre}
            className={styles.image}
          />
        </div>
        <div className={styles.itemContent}>
          <div className={styles.itemTopRow}>
            <Link to={`/catalogo/productos/${item.producto_id}`} className={styles.itemName}>
              {item.nombre}
            </Link>
            {item.descuento_porcentaje > 0 && (
              <Badge variant="oferta">{item.descuento_porcentaje}% DSCTO</Badge>
            )}
          </div>

          <p className={`${styles.priceMeta} tabular-nums`}>
            {item.descuento_porcentaje > 0 && (
              <del className={styles.regularPrice}>S/ {item.precio_regular.toFixed(2)}</del>
            )}
            <span className={styles.unitPrice}>S/ {item.precio_final.toFixed(2)}</span>
            <span>· Stock: {item.stock_disponible}</span>
          </p>

          <div className={styles.controls}>
            <label htmlFor={`cantidad-${item.producto_id}`} className={styles.quantityLabel}>
              Cantidad
            </label>
            <button
              type="button"
              aria-label={`Disminuir cantidad de ${item.nombre}`}
              disabled={!canDecrement}
              onClick={() =>
                updateMutation.mutate({
                  productId: item.producto_id,
                  quantity: item.cantidad - 1,
                })
              }
              className={styles.stepperButton}
            >
              <Minus size={16} strokeWidth={1.75} aria-hidden={true} />
            </button>
            <input
              id={`cantidad-${item.producto_id}`}
              type="number"
              min="1"
              max={item.stock_disponible}
              value={item.cantidad}
              onChange={(event) => {
                const quantity = Number(event.target.value);
                if (Number.isInteger(quantity) && quantity >= 1) {
                  updateMutation.mutate({ productId: item.producto_id, quantity });
                }
              }}
              className={`${styles.quantityInput} tabular-nums`}
            />
            <button
              type="button"
              aria-label={`Aumentar cantidad de ${item.nombre}`}
              disabled={!canIncrement}
              onClick={() =>
                updateMutation.mutate({
                  productId: item.producto_id,
                  quantity: item.cantidad + 1,
                })
              }
              className={styles.stepperButton}
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
            </button>
            <Button
              type="button"
              variant="danger-subtle"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(item.producto_id)}
            >
              <Trash2 size={16} strokeWidth={1.75} aria-hidden={true} />
              Eliminar
            </Button>
          </div>

          <p className={`${styles.subtotal} tabular-nums`}>
            Subtotal: S/ {item.subtotal.toFixed(2)}
          </p>
        </div>
      </Card>
    );
  };

  return (
    <PageMain className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Carrito</h1>
        <Link to="/catalogo" className={styles.continueLink}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
          Seguir comprando
        </Link>
      </header>

      <LeerReceta />

      {errorMessage && <AlertBanner variant="error">{errorMessage}</AlertBanner>}
      {statusMessage && <AlertBanner variant="success">{statusMessage}</AlertBanner>}
      {cart.reserva_expira_en && (
        <AlertBanner variant="warning" role="status">
          Reserva expira en {formatDate(cart.reserva_expira_en)}
        </AlertBanner>
      )}

      <div className={styles.layout}>
        <div className={styles.itemsColumn}>
          {totalItems === 0 && (
            <EmptyState
              icon={<ShoppingCart size={32} strokeWidth={1.75} aria-hidden={true} />}
              title="Tu carrito está vacío"
              description="Agrega medicamentos o productos de cuidado desde el catálogo o sube tu receta médica."
              action={
                <Link to="/catalogo" className={styles.emptyActionLink}>
                  Explorar catálogo
                </Link>
              }
            />
          )}

          {/* Orden prioritario obligatorio RF-03.3: Ofertas siempre primero */}
          <section aria-labelledby="ofertas-title" className={styles.offersSection}>
            <h2 id="ofertas-title" className={styles.sectionTitle}>
              Productos en Oferta
            </h2>
            {cart.items_oferta.length === 0 ? (
              <p className={styles.emptyText}>No hay productos en oferta.</p>
            ) : (
              cart.items_oferta.map(renderItem)
            )}
          </section>

          <section aria-labelledby="regulares-title" className={styles.regularSection}>
            <h2 id="regulares-title" className={styles.sectionTitle}>
              Productos regulares
            </h2>
            {cart.items_regulares.length === 0 ? (
              <p className={styles.emptyText}>No hay productos regulares.</p>
            ) : (
              cart.items_regulares.map(renderItem)
            )}
          </section>
        </div>

        <aside aria-label="Resumen del carrito" className={styles.summaryAside}>
          <Card className={styles.summaryCard}>
            <h2 className={styles.summaryTitle}>Resumen</h2>
            <p className={`${styles.summaryRow} tabular-nums`}>
              <span>Subtotal:</span>
              <strong>S/ {cart.subtotal.toFixed(2)}</strong>
            </p>
            <p className={`${styles.summaryRow} tabular-nums`}>
              <span>Ahorro total:</span>
              <strong className={styles.savingsValue}>S/ {cart.ahorro_total.toFixed(2)}</strong>
            </p>
            <p className={`${styles.summaryTotal} tabular-nums`}>
              <span>Total:</span>
              <strong>S/ {cart.total.toFixed(2)}</strong>
            </p>
            <Button
              type="button"
              disabled={totalItems === 0 || checkoutMutation.isPending}
              onClick={handleContinueToPayment}
              className={styles.checkoutButton}
            >
              Continuar al pago
            </Button>
            {!isAuthenticated && (
              <p className={styles.guestNote}>
                Al continuar como invitado reservaremos tu stock por 24 horas antes de iniciar
                sesión.
              </p>
            )}
          </Card>
        </aside>
      </div>
    </PageMain>
  );
};

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
}

export default Carrito;
