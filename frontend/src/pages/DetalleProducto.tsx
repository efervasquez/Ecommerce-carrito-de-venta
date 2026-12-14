import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Info,
  Minus,
  Plus,
  ShieldAlert,
  ShoppingCart,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  PRODUCT_PLACEHOLDER_URL,
} from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { addCartItem, CartResponse, getCart } from '../services/cart';
import { obtenerProductoDetalle } from '../services/catalog';
import { useToastStore } from '../store/useToastStore';
import styles from './DetalleProducto.module.css';

export const DetalleProducto: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [cantidad, setCantidad] = useState('1');
  const [errorCantidad, setErrorCantidad] = useState<string | null>(null);
  const [cartMessage, setCartMessage] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const addToast = useToastStore((state) => state.addToast);

  const cartQuery = useQuery({ queryKey: ['carrito'], queryFn: getCart });
  const addMutation = useMutation({
    mutationFn: (quantity: number) => addCartItem(Number(id), quantity),
    onSuccess: (data: CartResponse) => {
      queryClient.setQueryData(['carrito'], data);
      setCartMessage('Producto agregado al carrito.');
      addToast({ message: 'Producto agregado al carrito.', variant: 'success' });
    },
    onError: (error: Error) => {
      setCartMessage(error.message);
      addToast({ message: error.message, variant: 'error' });
    },
  });
  const detailQuery = useQuery({
    queryKey: ['catalogo-producto', id],
    queryFn: () => obtenerProductoDetalle(id),
    enabled: Boolean(id),
  });

  if (detailQuery.isLoading) {
    return (
      <PageMain className={styles.page}>
        <p role="status" className={styles.status}>
          Cargando producto...
        </p>
      </PageMain>
    );
  }

  if (detailQuery.isError) {
    return (
      <PageMain className={styles.page}>
        <AlertBanner variant="error">{detailQuery.error.message}</AlertBanner>
        <Link to="/catalogo" className={styles.backLink}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
          Volver al catálogo
        </Link>
      </PageMain>
    );
  }

  if (!detailQuery.data) return null;

  const product = detailQuery.data;
  const hasDiscount = product.descuento_porcentaje > 0;
  const finalPrice = hasDiscount
    ? product.precio_regular * (1 - product.descuento_porcentaje / 100)
    : product.precio_regular;

  const parsedCantidad = Number(cantidad);
  const currentNumeric = Number.isFinite(parsedCantidad) ? parsedCantidad : 1;
  const decrementDisabled = product.stock_disponible < 1 || currentNumeric <= 1;
  const incrementDisabled =
    product.stock_disponible < 1 || currentNumeric >= product.stock_disponible;

  const handleDecrement = () => {
    const next = Math.max(1, Math.floor(currentNumeric) - 1);
    setCantidad(String(next));
    setErrorCantidad(null);
  };

  const handleIncrement = () => {
    const next = Math.min(product.stock_disponible, Math.floor(currentNumeric) + 1);
    setCantidad(String(next));
    setErrorCantidad(null);
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number(cantidad);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setErrorCantidad('La cantidad debe ser un entero mayor o igual a 1.');
      return;
    }
    if (parsed > product.stock_disponible) {
      setErrorCantidad('La cantidad supera el stock disponible.');
      return;
    }
    setErrorCantidad(null);
    addMutation.mutate(parsed);
  };

  const cartTotal = (cartQuery.data?.items_oferta ?? [])
    .concat(cartQuery.data?.items_regulares ?? [])
    .reduce((total, item) => total + item.cantidad, 0);

  return (
    <PageMain className={styles.page}>
      <div className={styles.topBar}>
        <nav aria-label="Ruta de navegación" className={styles.breadcrumb}>
          <Link to="/catalogo" className={styles.breadcrumbLink}>
            Catálogo
          </Link>
          <ChevronRight size={14} strokeWidth={1.75} aria-hidden={true} />
          <span aria-current="page" className={styles.breadcrumbCurrent}>
            {product.nombre}
          </span>
        </nav>

        <Link to="/catalogo" className={styles.backLink}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
          Volver al catálogo
        </Link>
      </div>

      <Card as="article" className={styles.productCard}>
        <div className={styles.mediaColumn}>
          <img
            src={product.imagen_url ?? PRODUCT_PLACEHOLDER_URL}
            alt={product.nombre}
            className={styles.image}
          />
        </div>

        <section className={styles.infoColumn}>
          <div className={styles.badgesRow}>
            <Badge variant={product.requiere_receta ? 'receta' : 'venta-libre'}>
              {product.requiere_receta
                ? 'Necesita receta para la venta'
                : 'Producto de venta libre'}
            </Badge>
            {hasDiscount && (
              <Badge variant="oferta">Oferta -{product.descuento_porcentaje}%</Badge>
            )}
            {product.precios_bajos && <Badge variant="precios-bajos">Precios bajos</Badge>}
            {product.stock_bajo && (
              <Badge
                variant="stock-bajo"
                icon={<AlertTriangle size={14} strokeWidth={1.75} aria-hidden={true} />}
              >
                Últimas unidades disponibles (menos de 6 en stock)
              </Badge>
            )}
          </div>

          <h1 className={styles.title}>{product.nombre}</h1>
          <p className={styles.components}>{product.componentes}</p>

          <div className={styles.priceGroup}>
            {hasDiscount && (
              <del className={`${styles.regularPrice} tabular-nums`}>
                {product.moneda} {product.precio_regular.toFixed(2)}
              </del>
            )}
            <p className={`${styles.price} tabular-nums`}>
              {product.moneda} {finalPrice.toFixed(2)}
            </p>
          </div>

          <div className={styles.metaList}>
            <p className={styles.metaItem}>
              <strong>Stock disponible:</strong>{' '}
              <span className="tabular-nums">{product.stock_disponible}</span>
            </p>
            <p className={styles.metaItem}>
              <strong>Presentación:</strong> {product.presentacion}
            </p>
            <p className={styles.metaItem}>
              <strong>Detalle:</strong> {product.detalle}
            </p>
            <p className={styles.metaItem}>
              <strong>Modalidades de entrega:</strong> {product.metodos_entrega.join(', ')}
            </p>
          </div>

          <form onSubmit={submit} className={styles.purchaseForm} noValidate>
            <label htmlFor="cantidad" className={styles.label}>
              Cantidad
            </label>
            <div className={styles.stepperRow}>
              <button
                type="button"
                aria-label="Disminuir cantidad"
                disabled={decrementDisabled}
                onClick={handleDecrement}
                className={styles.stepperButton}
              >
                <Minus size={16} strokeWidth={1.75} aria-hidden={true} />
              </button>
              <input
                id="cantidad"
                name="cantidad"
                type="number"
                min="1"
                max={product.stock_disponible}
                step="1"
                value={cantidad}
                onChange={(event) => setCantidad(event.target.value)}
                className={`${styles.quantityInput} tabular-nums`}
              />
              <button
                type="button"
                aria-label="Aumentar cantidad"
                disabled={incrementDisabled}
                onClick={handleIncrement}
                className={styles.stepperButton}
              >
                <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
              </button>
            </div>
            <p className={styles.limitHint}>
              Límite de hasta 3 unidades por SKU para compras como invitado.
            </p>

            {errorCantidad && <AlertBanner variant="error">{errorCantidad}</AlertBanner>}

            <Button
              type="submit"
              disabled={product.stock_disponible < 1 || addMutation.isPending}
              className={styles.addButton}
            >
              <ShoppingCart size={18} strokeWidth={1.75} aria-hidden={true} />
              Agregar al carrito
            </Button>

            {cartMessage && (
              <p aria-live="polite" className={styles.localCart}>
                {cartMessage}
              </p>
            )}

            {cartQuery.data && (
              <Link to="/carrito" className={styles.cartLink}>
                Ver carrito ({cartTotal})
              </Link>
            )}
          </form>
        </section>
      </Card>

      {/* Bloques clínicos siempre desplegados sin pestañas (RNF-02) */}
      <Card as="section" className={styles.clinicalCard} aria-label="Información clínica">
        <div className={`${styles.clinicalBlock} ${styles.clinicalDanger}`}>
          <h2 className={styles.sectionTitle}>
            <ShieldAlert size={18} strokeWidth={1.75} aria-hidden={true} />
            Contraindicaciones
          </h2>
          <p className={styles.clinicalText}>{product.contraindicaciones}</p>
        </div>

        <div className={`${styles.clinicalBlock} ${styles.clinicalWarning}`}>
          <h2 className={styles.sectionTitle}>
            <AlertTriangle size={18} strokeWidth={1.75} aria-hidden={true} />
            Precauciones/Advertencias
          </h2>
          <p className={styles.clinicalText}>{product.precauciones_advertencias}</p>
        </div>

        <div className={`${styles.clinicalBlock} ${styles.clinicalInfo}`}>
          <h2 className={styles.sectionTitle}>
            <Info size={18} strokeWidth={1.75} aria-hidden={true} />
            Reacciones adversas
          </h2>
          <p className={styles.clinicalText}>{product.reacciones_adversas}</p>
        </div>
      </Card>
    </PageMain>
  );
};

export default DetalleProducto;
