import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertTriangle, PackageX, Search, ShoppingCart, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  PRODUCT_PLACEHOLDER_URL,
} from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { addCartItem, CartResponse, getCart } from '../services/cart';
import { buscarCatalogo, ProductoCatalogo } from '../services/catalog';
import styles from './Catalogo.module.css';

const PAGE_SIZE = 8;

function formatPrice(moneda: string, amount: number): string {
  return `${moneda} ${amount.toFixed(2)}`;
}

function getDiscountedPrice(precioRegular: number, descuentoPorcentaje: number): number {
  return precioRegular * (1 - descuentoPorcentaje / 100);
}

export const Catalogo: React.FC = () => {
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [cartMessage, setCartMessage] = useState<string | null>(null);
  const [cartMessageIsError, setCartMessageIsError] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const cartQuery = useQuery({ queryKey: ['carrito'], queryFn: getCart });
  const addMutation = useMutation({
    mutationFn: ({ productId, quantity }: { productId: number; quantity: number }) =>
      addCartItem(productId, quantity),
    onSuccess: (data: CartResponse) => {
      queryClient.setQueryData(['carrito'], data);
      setCartMessageIsError(false);
      setCartMessage('Producto agregado al carrito.');
    },
    onError: (error: Error) => {
      setCartMessageIsError(true);
      setCartMessage(error.message);
    },
  });

  const catalogQuery = useInfiniteQuery({
    queryKey: ['catalogo', query],
    queryFn: ({ pageParam }) => buscarCatalogo(query, pageParam, PAGE_SIZE),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => (lastPage.has_next ? lastPage.next_cursor : undefined),
  });

  const products = useMemo(
    () => catalogQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [catalogQuery.data],
  );

  // Virtualización dinámica con measureElement (ADR-0021 §5); estimado inicial 300px evita
  // disparar fetchNextPage prematuramente a scrollTop=0 antes de medir en jsdom/móvil.
  const virtualizer = useVirtualizer({
    count: products.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 300,
    overscan: 3,
    getItemKey: (index) => products[index]?.id ?? index,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const lastVisibleIndex = virtualItems[virtualItems.length - 1]?.index;

  useEffect(() => {
    if (
      lastVisibleIndex !== undefined &&
      lastVisibleIndex >= products.length - 3 &&
      catalogQuery.hasNextPage &&
      !catalogQuery.isFetchingNextPage
    ) {
      void catalogQuery.fetchNextPage();
    }
  }, [
    lastVisibleIndex,
    products.length,
    catalogQuery.hasNextPage,
    catalogQuery.isFetchingNextPage,
    catalogQuery.fetchNextPage,
  ]);

  const cartCount = [
    ...(cartQuery.data?.items_oferta ?? []),
    ...(cartQuery.data?.items_regulares ?? []),
  ].reduce((total, item) => total + item.cantidad, 0);

  const addToCart = (product: ProductoCatalogo) => {
    if (product.stock_disponible < 1) return;
    addMutation.mutate({ productId: product.id, quantity: 1 });
  };

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(searchInput.trim());
  };

  const clearSearch = () => {
    setSearchInput('');
    setQuery('');
  };

  const hasSearchTerm = searchInput.length > 0 || query.length > 0;

  return (
    <PageMain className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Botica la Luz</p>
          <h1 className={styles.title}>Catálogo</h1>
        </div>
        <Link to="/carrito" aria-live="polite" className={`${styles.cartCounter} tabular-nums`}>
          <ShoppingCart size={18} strokeWidth={1.75} aria-hidden={true} />
          <span>Carrito: {cartCount}</span>
        </Link>
      </header>

      <form onSubmit={submitSearch} className={styles.searchForm} role="search">
        <label htmlFor="catalog-search" className="sr-only">
          Buscar productos
        </label>
        <div className={styles.searchInputWrap}>
          <Search size={18} strokeWidth={1.75} aria-hidden={true} className={styles.searchIcon} />
          <input
            id="catalog-search"
            name="q"
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Buscar por producto o componente"
            className={styles.searchInput}
          />
          {hasSearchTerm && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={clearSearch}
              className={styles.clearButton}
            >
              <X size={18} strokeWidth={1.75} aria-hidden={true} />
            </button>
          )}
        </div>
        <Button type="submit">Buscar</Button>
      </form>

      {cartMessage && (
        <AlertBanner
          variant={cartMessageIsError ? 'error' : 'success'}
          role="status"
        >
          {cartMessage}
        </AlertBanner>
      )}

      {catalogQuery.isLoading && (
        <>
          <p role="status" className={styles.status}>
            Cargando catálogo...
          </p>
          <div className={styles.skeletonList} aria-hidden="true">
            {[0, 1, 2].map((item) => (
              <div key={item} className={styles.skeletonCard}>
                <div className={styles.skeletonMedia} />
                <div className={styles.skeletonLines}>
                  <div className={styles.skeletonLine} />
                  <div className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {catalogQuery.isError && (
        <AlertBanner variant="error">
          Error al cargar el catálogo: {catalogQuery.error.message}
        </AlertBanner>
      )}

      {!catalogQuery.isLoading && !catalogQuery.isError && products.length === 0 && (
        <Card as="section" className={styles.emptyCard}>
          <PackageX size={32} strokeWidth={1.75} aria-hidden={true} className={styles.emptyIcon} />
          <p role="status" className={styles.status}>
            No se encontraron productos.
          </p>
          <Button variant="secondary" onClick={clearSearch}>
            Ver todo el catálogo
          </Button>
        </Card>
      )}

      {products.length > 0 && (
        <div ref={scrollRef} className={styles.scrollArea} aria-label="Productos del catálogo">
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualItems.map((virtualItem) => {
              const product = products[virtualItem.index];
              const hasDiscount = product.descuento_porcentaje > 0;
              const finalPrice = hasDiscount
                ? getDiscountedPrice(product.precio_regular, product.descuento_porcentaje)
                : product.precio_regular;

              return (
                <div
                  key={product.id}
                  data-index={virtualItem.index}
                  ref={virtualizer.measureElement}
                  className={styles.virtualRow}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                >
                  <Card as="article" className={styles.card}>
                    <div className={styles.imageFrame}>
                      <img
                        src={product.imagen_url ?? PRODUCT_PLACEHOLDER_URL}
                        alt={product.nombre}
                        className={styles.image}
                      />
                    </div>

                    <div className={styles.cardBody}>
                      {(hasDiscount || product.precios_bajos || product.requiere_receta) && (
                        <div className={styles.badgesRow}>
                          {hasDiscount && (
                            <Badge variant="oferta">
                              Oferta -{product.descuento_porcentaje}%
                            </Badge>
                          )}
                          {product.precios_bajos && (
                            <Badge variant="precios-bajos">Precios bajos</Badge>
                          )}
                          {product.requiere_receta && (
                            <Badge variant="receta">Requiere receta</Badge>
                          )}
                        </div>
                      )}

                      <h2 className={styles.productName}>
                        <Link
                          to={`/catalogo/productos/${product.id}`}
                          className={styles.productLink}
                        >
                          {product.nombre}
                        </Link>
                      </h2>

                      <p className={styles.components}>{product.componentes}</p>

                      {product.stock_bajo && (
                        <div className={styles.stockAlertWrap}>
                          <Badge
                            variant="stock-bajo"
                            icon={
                              <AlertTriangle size={14} strokeWidth={1.75} aria-hidden={true} />
                            }
                          >
                            Últimas unidades disponibles (menos de 6 en stock)
                          </Badge>
                        </div>
                      )}
                    </div>

                    <div className={styles.purchaseCol}>
                      <div className={styles.priceGroup}>
                        {hasDiscount && (
                          <del className={`${styles.regularPrice} tabular-nums`}>
                            {formatPrice(product.moneda, product.precio_regular)}
                          </del>
                        )}
                        <p className={`${styles.finalPrice} tabular-nums`}>
                          {formatPrice(product.moneda, finalPrice)}
                        </p>
                      </div>

                      <Button
                        type="button"
                        disabled={product.stock_disponible < 1 || addMutation.isPending}
                        onClick={() => addToCart(product)}
                        aria-label={`Agregar ${product.nombre} al carrito`}
                        className={styles.addButton}
                      >
                        Agregar al carrito
                      </Button>
                    </div>
                  </Card>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {catalogQuery.isFetchingNextPage && (
        <p role="status" className={styles.status}>
          Cargando más productos...
        </p>
      )}
    </PageMain>
  );
};

export default Catalogo;
