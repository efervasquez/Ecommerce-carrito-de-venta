import React, { useContext, useMemo, useState } from 'react';
import {
  QueryClient,
  QueryClientContext,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Clock,
  FileText,
  LogIn,
  LogOut,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Truck,
  UserPlus,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, PRODUCT_PLACEHOLDER_URL } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { addCartItem } from '../services/cart';
import { buscarCatalogo, ProductoCatalogo } from '../services/catalog';
import { logout } from '../services/auth';
import { useAuthStore } from '../store/useAuthStore';
import { useToastStore } from '../store/useToastStore';
import styles from './Home.module.css';

function formatPen(amount: number): string {
  return `S/ ${amount.toFixed(2)}`;
}

function getDiscountedPrice(precioRegular: number, descuentoPorcentaje: number): number {
  if (descuentoPorcentaje <= 0) return precioRegular;
  return precioRegular * (1 - descuentoPorcentaje / 100);
}

const TRUST_PILLARS = [
  {
    id: 'zona',
    icon: Truck,
    title: 'Entrega por zona',
    description: 'Despacho coordinado con seguimiento en tiempo real.',
  },
  {
    id: 'reserva',
    icon: Clock,
    title: 'Reserva de stock 24h',
    description: 'Tus medicamentos quedan separados al iniciar el pago.',
  },
  {
    id: 'retiro',
    icon: Store,
    title: 'Retiro en botica',
    description: 'Recoge tu pedido listo en tienda sin hacer colas.',
  },
  {
    id: 'stripe',
    icon: ShieldCheck,
    title: 'Pago seguro Stripe',
    description: 'Transacciones cifradas con protección bancaria.',
  },
];

const HomeOffersShowcaseInner: React.FC = () => {
  const queryClient = useQueryClient();
  const addToast = useToastStore((state) => state.addToast);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const ofertasQuery = useQuery({
    queryKey: ['home-ofertas'],
    queryFn: () => buscarCatalogo('', null, 8),
    retry: false,
  });

  const addMutation = useMutation({
    mutationFn: (productoId: number) => addCartItem(productoId, 1),
    onMutate: (productoId) => {
      setAddingId(productoId);
      setStatusMessage(null);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['carrito'] });
      setStatusMessage('Producto agregado al carrito.');
      addToast({ message: 'Producto agregado al carrito.', variant: 'success' });
    },
    onError: () => {
      setStatusMessage('No se pudo agregar el producto al carrito.');
      addToast({ message: 'No se pudo agregar el producto al carrito.', variant: 'error' });
    },
    onSettled: () => {
      setAddingId(null);
    },
  });

  const productosMostrar = useMemo<ProductoCatalogo[]>(() => {
    const rawItems = Array.isArray(ofertasQuery.data?.items) ? ofertasQuery.data.items : [];
    const destacados = rawItems.filter(
      (producto) => producto.descuento_porcentaje > 0 || producto.precios_bajos,
    );
    return destacados.length > 0 ? destacados : rawItems;
  }, [ofertasQuery.data]);

  return (
    <section aria-labelledby="home-ofertas-heading" className={styles.showcaseSection}>
      <div className={styles.showcaseHeader}>
        <div>
          <h2 id="home-ofertas-heading" className={styles.sectionTitle}>
            Ofertas y Precios Bajos
          </h2>
          <p className={styles.sectionSubtitle}>
            Medicamentos destacados con descuento vigente y precios accesibles todos los días.
          </p>
        </div>
        {statusMessage && (
          <p role="status" className={styles.statusNotice}>
            {statusMessage}
          </p>
        )}
      </div>

      {ofertasQuery.isLoading ? (
        <div className={styles.productGrid} aria-busy="true">
          {[0, 1, 2, 3].map((slot) => (
            <div key={slot} className={styles.skeletonCard} aria-hidden={true} />
          ))}
        </div>
      ) : productosMostrar.length > 0 ? (
        <div className={styles.productGrid}>
          {productosMostrar.map((producto) => {
            const hasDiscount = producto.descuento_porcentaje > 0;
            const precioFinal = getDiscountedPrice(
              producto.precio_regular,
              producto.descuento_porcentaje,
            );

            return (
              <Card key={producto.id} as="article" className={styles.productCard}>
                <div className={styles.productMedia}>
                  <img
                    src={producto.imagen_url || PRODUCT_PLACEHOLDER_URL}
                    alt={producto.nombre}
                    onError={(event) => {
                      event.currentTarget.src = PRODUCT_PLACEHOLDER_URL;
                    }}
                    className={styles.productImage}
                  />
                  {(hasDiscount || producto.precios_bajos) && (
                    <div className={styles.badgeRow}>
                      {hasDiscount && (
                        <Badge
                          variant="oferta"
                          icon={<Tag size={12} strokeWidth={2} aria-hidden={true} />}
                        >
                          -{producto.descuento_porcentaje}%
                        </Badge>
                      )}
                      {producto.precios_bajos && (
                        <Badge variant="precios-bajos">Precios bajos</Badge>
                      )}
                    </div>
                  )}
                </div>

                <div className={styles.productBody}>
                  <h3 className={styles.productTitle}>
                    <Link
                      to={`/catalogo/productos/${producto.id}`}
                      className={styles.productTitleLink}
                    >
                      {producto.nombre}
                    </Link>
                  </h3>
                  <p className={styles.productComponents}>{producto.componentes}</p>

                  <div className={styles.priceRow}>
                    {hasDiscount && (
                      <span className={`${styles.regularPrice} tabular-nums`}>
                        {formatPen(producto.precio_regular)}
                      </span>
                    )}
                    <span className={`${styles.finalPrice} tabular-nums`}>
                      {formatPen(precioFinal)}
                    </span>
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    aria-label={`Agregar ${producto.nombre} al carrito`}
                    disabled={addingId === producto.id || producto.stock_disponible <= 0}
                    onClick={() => addMutation.mutate(producto.id)}
                    className={styles.addButton}
                  >
                    <ShoppingCart size={16} strokeWidth={1.75} aria-hidden={true} />
                    Agregar al carrito
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <p className={styles.fallbackText}>
          Consulta nuestro catálogo para revisar stock actualizado y promociones disponibles.
        </p>
      )}
    </section>
  );
};

const HomeOffersShowcase: React.FC = () => {
  const existingClient = useContext(QueryClientContext);
  const [fallbackClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false },
        },
      }),
  );

  if (existingClient) {
    return <HomeOffersShowcaseInner />;
  }

  return (
    <QueryClientProvider client={fallbackClient}>
      <HomeOffersShowcaseInner />
    </QueryClientProvider>
  );
};

export const Home: React.FC = () => {
  const navigate = useNavigate();
  const usuario = useAuthStore((state) => state.usuario);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [searchTerm, setSearchTerm] = useState('');

  const handleLogout = () => {
    void logout().catch(() => {});
    clearSession();
  };

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchTerm.trim();
    navigate(trimmed ? `/catalogo?q=${encodeURIComponent(trimmed)}` : '/catalogo');
  };

  return (
    <PageMain className={styles.page}>
      <section className={styles.heroBanner} aria-labelledby="home-hero-title">
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>
            <ShieldCheck size={16} strokeWidth={1.75} aria-hidden={true} />
            Farmacia digital 24/7
          </p>

          <h1 id="home-hero-title" className={styles.title}>
            Botica la Luz
          </h1>

          <p className={styles.subtitle}>
            Atención farmacéutica segura con búsqueda inteligente, validación de recetas y entrega
            a domicilio o retiro en botica.
          </p>

          <form
            role="search"
            aria-label="Buscar medicamentos en portada"
            onSubmit={handleSearchSubmit}
            className={styles.searchForm}
          >
            <input
              type="search"
              aria-label="Buscar medicamentos en portada"
              placeholder="Busca medicamentos o principio activo..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className={styles.searchInput}
            />
            <Button type="submit" className={styles.searchSubmit}>
              <Search size={18} strokeWidth={1.75} aria-hidden={true} />
              Buscar
            </Button>
          </form>

          <div className={styles.primaryCtas}>
            <Link to="/receta" className={styles.ocrLink}>
              <FileText size={18} strokeWidth={1.75} aria-hidden={true} />
              Leer receta médica (OCR)
            </Link>

            <Link to="/catalogo" className={styles.quickLink}>
              <ShoppingBag size={16} strokeWidth={1.75} aria-hidden={true} />
              Explorar catálogo
            </Link>

            <Link to="/carrito" className={styles.quickLink}>
              <ShoppingCart size={16} strokeWidth={1.75} aria-hidden={true} />
              Ver carrito
            </Link>
          </div>

          {usuario ? (
            <div className={styles.sessionBox}>
              <p className={styles.sessionText}>Sesión iniciada como {usuario.email}</p>
              <Button variant="danger-subtle" onClick={handleLogout}>
                <LogOut size={16} strokeWidth={1.75} aria-hidden={true} />
                Cerrar sesión
              </Button>
            </div>
          ) : (
            <div className={styles.authActions}>
              <Link to="/login" className={styles.primaryLink}>
                <LogIn size={18} strokeWidth={1.75} aria-hidden={true} />
                Iniciar sesión
              </Link>
              <Link to="/registro" className={styles.secondaryLink}>
                <UserPlus size={18} strokeWidth={1.75} aria-hidden={true} />
                Registrarme
              </Link>
            </div>
          )}
        </div>

        <div className={styles.heroMedia}>
          <img
            src="/images/hero-botica.png"
            alt="Botica la Luz — Atención farmacéutica moderna"
            className={styles.heroImage}
          />
        </div>
      </section>

      <section aria-label="Beneficios de compra" className={styles.trustStrip}>
        {TRUST_PILLARS.map(({ id, icon: Icon, title, description }) => (
          <div key={id} className={styles.trustCard}>
            <span className={styles.trustIcon}>
              <Icon size={20} strokeWidth={1.75} aria-hidden={true} />
            </span>
            <div className={styles.trustBody}>
              <p className={styles.trustTitle}>{title}</p>
              <p className={styles.trustDesc}>{description}</p>
            </div>
          </div>
        ))}
      </section>

      <HomeOffersShowcase />
    </PageMain>
  );
};

export default Home;
