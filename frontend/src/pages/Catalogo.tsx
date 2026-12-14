import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertTriangle, PackageX, Search, ShoppingCart, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  PRODUCT_PLACEHOLDER_URL,
} from '../components/ui';
import { PageMain, useInsideShell } from '../layouts/ShellContext';
import { addCartItem, CartResponse, getCart } from '../services/cart';
import { buscarCatalogo, ProductoCatalogo } from '../services/catalog';
import { useToastStore } from '../store/useToastStore';
import styles from './Catalogo.module.css';

const PAGE_SIZE = 8;

type CatalogFilter = 'todos' | 'oferta' | 'precios_bajos' | 'venta_libre' | 'receta';
type CatalogSort = 'relevancia' | 'precio_asc' | 'descuento_desc';

interface FilterChipConfig {
  id: CatalogFilter;
  label: string;
  ariaLabel?: string;
}

const FILTER_CHIPS: FilterChipConfig[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'oferta', label: 'En oferta' },
  {
    id: 'precios_bajos',
    label: 'Solo precios bajos',
    ariaLabel: 'Filtrar por Precios bajos',
  },
  { id: 'venta_libre', label: 'Venta libre' },
  {
    id: 'receta',
    label: 'Con prescripción (Rx)',
    ariaLabel: 'Filtrar por Requiere receta',
  },
];

function formatPrice(moneda: string, amount: number): string {
  return `${moneda} ${amount.toFixed(2)}`;
}

function getDiscountedPrice(precioRegular: number, descuentoPorcentaje: number): number {
  return precioRegular * (1 - descuentoPorcentaje / 100);
}

function getColumnsForWidth(width: number): number {
  if (width >= 1360) return 4;
  if (width >= 1024) return 3;
  if (width >= 640) return 2;
  return 1;
}

export const Catalogo: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = (searchParams.get('q') ?? '').trim();

  const [searchInput, setSearchInput] = useState(urlQ);
  const [query, setQuery] = useState(urlQ);
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>('todos');
  const [sortBy, setSortBy] = useState<CatalogSort>('relevancia');
  const [columns, setColumns] = useState<number>(() =>
    typeof window !== 'undefined' ? getColumnsForWidth(window.innerWidth) : 1,
  );
  const [cartMessage, setCartMessage] = useState<string | null>(null);
  const [cartMessageIsError, setCartMessageIsError] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const insideShell = useInsideShell();
  const addToast = useToastStore((state) => state.addToast);

  useEffect(() => {
    setSearchInput(urlQ);
    setQuery(urlQ);
  }, [urlQ]);

  useEffect(() => {
    const handleResize = () => {
      setColumns(getColumnsForWidth(window.innerWidth));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const cartQuery = useQuery({ queryKey: ['carrito'], queryFn: getCart });
  const addMutation = useMutation({
    mutationFn: ({ productId, quantity }: { productId: number; quantity: number }) =>
      addCartItem(productId, quantity),
    onSuccess: (data: CartResponse) => {
      queryClient.setQueryData(['carrito'], data);
      setCartMessageIsError(false);
      setCartMessage('Producto agregado al carrito.');
      addToast({ message: 'Producto agregado al carrito.', variant: 'success' });
    },
    onError: (error: Error) => {
      setCartMessageIsError(true);
      setCartMessage(error.message);
      addToast({ message: error.message, variant: 'error' });
    },
  });

  const catalogQuery = useInfiniteQuery({
    queryKey: ['catalogo', query],
    queryFn: ({ pageParam }) => buscarCatalogo(query, pageParam, PAGE_SIZE),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => (lastPage?.has_next ? lastPage.next_cursor : undefined),
  });

  const products = useMemo(
    () =>
      (catalogQuery.data?.pages ?? [])
        .flatMap((page) => (Array.isArray(page?.items) ? page.items : []))
        .filter(
          (product): product is ProductoCatalogo => Boolean(product && typeof product === 'object'),
        ),
    [catalogQuery.data],
  );

  const visibleProducts = useMemo(() => {
    const filtered = products.filter((product) => {
      switch (activeFilter) {
        case 'oferta':
          return product.descuento_porcentaje > 0;
        case 'precios_bajos':
          return product.precios_bajos === true;
        case 'venta_libre':
          return !product.requiere_receta;
        case 'receta':
          return product.requiere_receta === true;
        case 'todos':
        default:
          return true;
      }
    });

    if (sortBy === 'precio_asc') {
      return [...filtered].sort(
        (a, b) =>
          getDiscountedPrice(a.precio_regular, a.descuento_porcentaje) -
          getDiscountedPrice(b.precio_regular, b.descuento_porcentaje),
      );
    }

    if (sortBy === 'descuento_desc') {
      return [...filtered].sort((a, b) => b.descuento_porcentaje - a.descuento_porcentaje);
    }

    return filtered;
  }, [products, activeFilter, sortBy]);

  const rows = useMemo<ProductoCatalogo[][]>(() => {
    const chunked: ProductoCatalogo[][] = [];
    for (let i = 0; i < visibleProducts.length; i += columns) {
      chunked.push(visibleProducts.slice(i, i + columns));
    }
    return chunked;
  }, [visibleProducts, columns]);

  // Virtualización dinámica por filas con measureElement (ADR-0021 §5, KAN-31);
  // sin altura fija para respetar tarjetas con badges apilados.
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 400,
    overscan: 2,
    getItemKey: (index) =>
      rows[index]?.map((product, idx) => product?.id ?? idx).join('-') ?? index,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const lastVisibleIndex = virtualItems[virtualItems.length - 1]?.index;
  const scrollOffset = virtualizer.scrollOffset ?? scrollRef.current?.scrollTop ?? 0;

  useEffect(() => {
    const thresholdIndex = Math.max(0, rows.length - 2);
    if (
      scrollOffset > 0 &&
      lastVisibleIndex !== undefined &&
      lastVisibleIndex >= thresholdIndex &&
      catalogQuery.hasNextPage &&
      !catalogQuery.isFetchingNextPage
    ) {
      void catalogQuery.fetchNextPage();
    }
  }, [
    scrollOffset,
    lastVisibleIndex,
    rows.length,
    catalogQuery.hasNextPage,
    catalogQuery.isFetchingNextPage,
    catalogQuery.fetchNextPage,
  ]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || !catalogQuery.hasNextPage || catalogQuery.isFetchingNextPage) return;
    if (el.scrollTop <= 0) return;

    const items = virtualizer.getVirtualItems();
    const lastIdx = items[items.length - 1]?.index;
    const thresholdIndex = Math.max(0, rows.length - 2);
    const nearEndByVirtual = lastIdx !== undefined && lastIdx >= thresholdIndex;
    const nearEndByScroll =
      el.clientHeight > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 240;

    if (nearEndByVirtual || nearEndByScroll) {
      void catalogQuery.fetchNextPage();
    }
  };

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
    const trimmed = searchInput.trim();
    setQuery(trimmed);
    if (trimmed) {
      setSearchParams({ q: trimmed });
    } else {
      setSearchParams({});
    }
  };

  const clearSearch = () => {
    setSearchInput('');
    setQuery('');
    setActiveFilter('todos');
    setSearchParams({});
  };

  const hasSearchTerm = searchInput.length > 0 || query.length > 0;
  const colsClass =
    columns === 4
      ? styles.cols4
      : columns === 3
        ? styles.cols3
        : columns === 2
          ? styles.cols2
          : styles.cols1;

  return (
    <PageMain className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Botica la Luz</p>
          <h1 className={styles.title}>Catálogo</h1>
        </div>
        {!insideShell && (
          <Link to="/carrito" aria-live="polite" className={`${styles.cartCounter} tabular-nums`}>
            <ShoppingCart size={18} strokeWidth={1.75} aria-hidden={true} />
            <span>Carrito: {cartCount}</span>
          </Link>
        )}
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

      <div className={styles.toolbar}>
        <div role="group" aria-label="Filtros rápidos" className={styles.filterGroup}>
          {FILTER_CHIPS.map((chip) => {
            const isActive = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                data-filter={chip.id}
                aria-pressed={isActive}
                aria-label={chip.ariaLabel}
                onClick={() => setActiveFilter(chip.id)}
                className={[styles.filterChip, isActive ? styles.filterChipActive : undefined]
                  .filter(Boolean)
                  .join(' ')}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className={styles.sortControl}>
          <label htmlFor="catalog-sort" className={styles.sortLabel}>
            Ordenar por
          </label>
          <select
            id="catalog-sort"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as CatalogSort)}
            className={styles.sortSelect}
          >
            <option value="relevancia">Relevancia</option>
            <option value="precio_asc">Menor precio</option>
            <option value="descuento_desc">Mayor descuento</option>
          </select>
        </div>
      </div>

      {cartMessage && (
        <AlertBanner variant={cartMessageIsError ? 'error' : 'success'} role="status">
          {cartMessage}
        </AlertBanner>
      )}

      {catalogQuery.isLoading && (
        <>
          <p role="status" className={styles.status}>
            Cargando catálogo...
          </p>
          <div className={`${styles.skeletonGrid} ${colsClass}`} aria-hidden="true">
            {[0, 1, 2, 3].map((item) => (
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

      {!catalogQuery.isLoading && !catalogQuery.isError && visibleProducts.length === 0 && (
        <EmptyState
          role="status"
          icon={<PackageX size={32} strokeWidth={1.75} aria-hidden={true} />}
          title="No se encontraron productos."
          description={
            activeFilter !== 'todos'
              ? 'No hay coincidencias con el filtro rápido seleccionado. Puedes restablecer los filtros.'
              : 'Intenta con otro término o revisa el catálogo completo.'
          }
          action={
            <Button type="button" variant="secondary" onClick={clearSearch}>
              Ver todo el catálogo
            </Button>
          }
        />
      )}

      {visibleProducts.length > 0 && (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={styles.scrollArea}
          aria-label="Productos del catálogo"
        >
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualItems.map((virtualItem) => {
              const rowProducts = rows[virtualItem.index] ?? [];
              return (
                <div
                  key={virtualItem.key}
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
                  <div data-cols={columns} className={`${styles.gridRow} ${colsClass}`}>
                    {rowProducts.map((product) => {
                      const hasDiscount = product.descuento_porcentaje > 0;
                      const finalPrice = hasDiscount
                        ? getDiscountedPrice(product.precio_regular, product.descuento_porcentaje)
                        : product.precio_regular;

                      return (
                        <Card key={product.id} as="article" className={styles.card}>
                          <div className={styles.imageFrame}>
                            <img
                              src={product.imagen_url || PRODUCT_PLACEHOLDER_URL}
                              alt={product.nombre}
                              onError={(event) => {
                                event.currentTarget.src = PRODUCT_PLACEHOLDER_URL;
                              }}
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
                                    <AlertTriangle
                                      size={14}
                                      strokeWidth={1.75}
                                      aria-hidden={true}
                                    />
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
                      );
                    })}
                  </div>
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
