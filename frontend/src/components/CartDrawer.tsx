import React, { useEffect } from 'react';
import { ArrowRight, ShoppingBag, ShoppingCart, Tag, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CartItem, CartResponse } from '../services/cart';
import { Badge, PRODUCT_PLACEHOLDER_URL } from './ui';
import styles from './CartDrawer.module.css';

export interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartResponse | undefined;
  isLoading?: boolean;
}

function formatPen(amount: number): string {
  return `S/ ${amount.toFixed(2)}`;
}

const DrawerItemRow: React.FC<{ item: CartItem }> = ({ item }) => (
  <li className={styles.itemRow}>
    <img
      src={item.imagen_url || PRODUCT_PLACEHOLDER_URL}
      alt={item.nombre}
      onError={(event) => {
        event.currentTarget.src = PRODUCT_PLACEHOLDER_URL;
      }}
      className={styles.itemImage}
    />
    <div className={styles.itemInfo}>
      <p className={styles.itemName}>{item.nombre}</p>
      <div className={styles.itemMeta}>
        <span className={`${styles.itemQty} tabular-nums`}>Cant.: {item.cantidad}</span>
        {item.descuento_porcentaje > 0 && (
          <Badge variant="oferta" icon={<Tag size={12} strokeWidth={2} aria-hidden={true} />}>
            -{item.descuento_porcentaje}%
          </Badge>
        )}
      </div>
    </div>
    <span className={`${styles.itemPrice} tabular-nums`}>{formatPen(item.subtotal)}</span>
  </li>
);

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  isLoading = false,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const itemsOferta = cart?.items_oferta ?? [];
  const itemsRegulares = cart?.items_regulares ?? [];
  const hasItems = itemsOferta.length > 0 || itemsRegulares.length > 0;
  const totalCount = [...itemsOferta, ...itemsRegulares].reduce(
    (sum, item) => sum + item.cantidad,
    0,
  );

  const handleBackdropClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div className={styles.backdrop} onClick={handleBackdropClick}>
      <div
        id="storefront-cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Mini-carrito"
        className={styles.drawer}
      >
        <div className={styles.header}>
          <div className={styles.headerTitle}>
            <ShoppingBag size={20} strokeWidth={1.75} aria-hidden={true} />
            <h2 className={styles.title}>
              Mini-carrito <span className="tabular-nums">({totalCount})</span>
            </h2>
          </div>
          <button
            type="button"
            aria-label="Cerrar mini-carrito"
            onClick={onClose}
            className={styles.closeButton}
          >
            <X size={20} strokeWidth={1.75} aria-hidden={true} />
          </button>
        </div>

        <div className={styles.body}>
          {isLoading && !cart ? (
            <p className={styles.emptyText}>Cargando carrito...</p>
          ) : !hasItems ? (
            <div className={styles.emptyState}>
              <ShoppingCart
                size={36}
                strokeWidth={1.5}
                aria-hidden={true}
                className={styles.emptyIcon}
              />
              <p className={styles.emptyTitle}>Tu carrito está vacío</p>
              <p className={styles.emptyText}>
                Agrega medicamentos o productos de cuidado personal para comenzar tu compra.
              </p>
              <Link to="/catalogo" onClick={onClose} className={styles.emptyCatalogLink}>
                Ir al catálogo
              </Link>
            </div>
          ) : (
            <div className={styles.groups}>
              {itemsOferta.length > 0 && (
                <section aria-label="Ofertas en tu carrito" className={styles.group}>
                  <h3 className={styles.groupTitle}>Ofertas</h3>
                  <ul className={styles.itemList}>
                    {itemsOferta.map((item) => (
                      <DrawerItemRow key={`oferta-${item.producto_id}`} item={item} />
                    ))}
                  </ul>
                </section>
              )}

              {itemsRegulares.length > 0 && (
                <section aria-label="Productos regulares en tu carrito" className={styles.group}>
                  <h3 className={styles.groupTitle}>Regulares</h3>
                  <ul className={styles.itemList}>
                    {itemsRegulares.map((item) => (
                      <DrawerItemRow key={`regular-${item.producto_id}`} item={item} />
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>

        <div className={styles.footer}>
          {hasItems && (
            <dl className={styles.summary}>
              <div className={styles.summaryRow}>
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatPen(cart?.subtotal ?? 0)}</dd>
              </div>
              {(cart?.ahorro_total ?? 0) > 0 && (
                <div className={`${styles.summaryRow} ${styles.savingsRow}`}>
                  <dt>Ahorro</dt>
                  <dd className="tabular-nums">-{formatPen(cart?.ahorro_total ?? 0)}</dd>
                </div>
              )}
              <div className={`${styles.summaryRow} ${styles.totalRow}`}>
                <dt>Total</dt>
                <dd className="tabular-nums">{formatPen(cart?.total ?? 0)}</dd>
              </div>
            </dl>
          )}

          <div className={styles.actions}>
            <Link to="/carrito" onClick={onClose} className={styles.secondaryAction}>
              Ver carrito completo
            </Link>
            {hasItems && (
              <Link to="/checkout" onClick={onClose} className={styles.primaryAction}>
                Ir a pagar
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden={true} />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CartDrawer;
