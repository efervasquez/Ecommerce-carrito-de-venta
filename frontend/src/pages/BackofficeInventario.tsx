import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertBanner, Badge, Button, Card, DataTable } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import styles from './BackofficeInventario.module.css';

export interface ProductoListado {
  id: number;
  nombre: string;
  componentes: string;
  precio_regular: number;
  descuento_porcentaje: number;
  stock_disponible: number;
  stock_reservado: number;
  precios_bajos: boolean;
  requiere_receta: boolean;
}

export interface ProductoListadoResponse {
  items: ProductoListado[];
  total: number;
}

export interface ProductoDetalle extends ProductoListado {
  moneda: string;
  presentacion: string;
  detalle: string;
  imagen_url: string | null;
  metodos_entrega: string[];
  contraindicaciones: string | null;
  precauciones_advertencias: string | null;
  reacciones_adversas: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface ProductoPayload {
  nombre: string;
  componentes: string;
  precio_regular: number;
  moneda: string;
  descuento_porcentaje: number;
  precios_bajos: boolean;
  requiere_receta: boolean;
  presentacion: string;
  detalle: string;
  imagen_url?: string | null;
  metodos_entrega: string[];
  contraindicaciones?: string;
  precauciones_advertencias?: string;
  reacciones_adversas?: string;
  stock_disponible?: number;
}

export interface StockAjusteResponse {
  id: number;
  producto_id: number;
  disponible: number;
  reservado: number;
  actualizado_en: string;
}

export const METODOS_ENTREGA = ['delivery', 'retiro'] as const;

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

import { csrfHeaders } from '../services/http';

function authHeaders(method?: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    ...csrfHeaders(method),
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: { ...authHeaders(init?.method), ...(init?.headers ?? {}) },
  });
  const texto = await response.text();
  let body: unknown = null;
  if (texto) {
    try {
      body = JSON.parse(texto);
    } catch {
      body = null;
    }
  }
  if (!response.ok) {
    const detalle =
      body && typeof body === 'object' && 'detail' in body
        ? String((body as { detail: unknown }).detail)
        : 'No se pudo completar la solicitud.';
    throw new Error(detalle);
  }
  return body as T;
}

export function getProductos(params?: {
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<ProductoListadoResponse> {
  const search = new URLSearchParams();
  if (params?.q) search.set('q', params.q);
  if (params?.limit !== undefined) search.set('limit', String(params.limit));
  if (params?.offset !== undefined) search.set('offset', String(params.offset));
  const query = search.toString();
  return request<ProductoListadoResponse>(
    `/backoffice/productos${query ? `?${query}` : ''}`,
  );
}

export function getProducto(id: number): Promise<ProductoDetalle> {
  return request<ProductoDetalle>(`/backoffice/productos/${id}`);
}

export function crearProducto(payload: ProductoPayload): Promise<ProductoDetalle> {
  return request<ProductoDetalle>('/backoffice/productos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function actualizarProducto(
  id: number,
  payload: ProductoPayload,
): Promise<ProductoDetalle> {
  return request<ProductoDetalle>(`/backoffice/productos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function ajustarStock(
  id: number,
  stockDisponible: number,
  motivo?: string,
): Promise<StockAjusteResponse> {
  return request<StockAjusteResponse>(`/backoffice/productos/${id}/stock`, {
    method: 'PATCH',
    body: JSON.stringify({
      stock_disponible: stockDisponible,
      ...(motivo ? { motivo } : {}),
    }),
  });
}

export const BackofficeInventario: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [q, setQ] = useState(initialQuery);
  const [qAplicado, setQAplicado] = useState(initialQuery.trim());
  const [soloStockBajo, setSoloStockBajo] = useState(false);
  const [ediciones, setEdiciones] = useState<Record<number, string>>({});
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const listaQuery = useQuery({
    queryKey: ['inventario-productos', qAplicado],
    queryFn: () => getProductos({ q: qAplicado || undefined, limit: 100 }),
  });

  const stockMutation = useMutation({
    mutationFn: ({ id, value }: { id: number; value: string }) =>
      ajustarStock(id, Number(value), 'Ajuste manual de contingencia'),
    onSuccess: (data) => {
      setMensaje(
        `Stock actualizado: disponible ${data.disponible}, reservado ${data.reservado}.`,
      );
      setError(null);
      setEdiciones((actual) => {
        const copia = { ...actual };
        delete copia[data.producto_id];
        return copia;
      });
      queryClient.invalidateQueries({ queryKey: ['inventario-productos'] });
    },
    onError: (err: Error) => {
      setError(err.message);
      setMensaje(null);
    },
  });

  const items: ProductoListado[] = listaQuery.data?.items ?? [];
  const visibleItems = useMemo(
    () => (soloStockBajo ? items.filter((item) => item.stock_disponible < 6) : items),
    [items, soloStockBajo],
  );

  const aplicarBusqueda = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQAplicado(q.trim());
  };

  return (
    <PageMain className={styles.page}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Inventario</h1>
        </div>
        <Link to="/backoffice/inventario/nuevo" className={styles.newProductLink}>
          <Plus size={18} strokeWidth={1.75} aria-hidden={true} />
          Registrar nuevo producto
        </Link>
      </header>

      <p className={styles.contingencyBanner}>
        Modo contingencia local: los cambios se escriben directo en MySQL y se reflejan de
        inmediato en catálogo y carrito.
      </p>

      <Card as="section" className={styles.filtersCard}>
        <form onSubmit={aplicarBusqueda} className={styles.filtersForm}>
          <div className={styles.searchField}>
            <label htmlFor="buscar-inventario" className={styles.label}>
              Buscar por nombre o componente
            </label>
            <input
              id="buscar-inventario"
              name="q"
              type="text"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Nombre o componente"
              className={styles.input}
            />
          </div>

          <Button type="submit">
            <Search size={16} strokeWidth={1.75} aria-hidden={true} />
            Buscar
          </Button>

          <label htmlFor="solo-stock-bajo" className={styles.checkboxLabel}>
            <input
              id="solo-stock-bajo"
              type="checkbox"
              checked={soloStockBajo}
              onChange={(event) => setSoloStockBajo(event.target.checked)}
            />
            Solo stock bajo (&lt; 6)
          </label>
        </form>
      </Card>

      {mensaje && <AlertBanner variant="success">{mensaje}</AlertBanner>}
      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {listaQuery.isLoading && <p role="status">Cargando inventario...</p>}
      {listaQuery.isError && (
        <AlertBanner variant="error">{(listaQuery.error as Error).message}</AlertBanner>
      )}
      {!listaQuery.isLoading && !listaQuery.isError && visibleItems.length === 0 && (
        <Card as="section">
          <p className={styles.emptyText}>No hay productos para el filtro seleccionado.</p>
        </Card>
      )}

      {visibleItems.length > 0 && (
        <Card as="section" className={styles.tableCard}>
          <p className={`${styles.total} tabular-nums`}>
            Total de productos: {soloStockBajo ? visibleItems.length : (listaQuery.data?.total ?? visibleItems.length)}
          </p>
          <DataTable>
            <thead>
              <tr>
                <th scope="col">Producto</th>
                <th scope="col">Componentes</th>
                <th scope="col">Precio</th>
                <th scope="col">Descuento</th>
                <th scope="col">Disponible</th>
                <th scope="col">Reservado</th>
                <th scope="col">Precios bajos</th>
                <th scope="col">Receta</th>
                <th scope="col">Ajuste de stock</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((item) => {
                const valor = ediciones[item.id] ?? String(item.stock_disponible);
                const stockBajo = item.stock_disponible < 6;
                return (
                  <tr key={item.id}>
                    <td>{item.nombre}</td>
                    <td>{item.componentes}</td>
                    <td className="tabular-nums">{item.precio_regular.toFixed(2)} PEN</td>
                    <td className="tabular-nums">{item.descuento_porcentaje.toFixed(2)}%</td>
                    <td className="tabular-nums">
                      {stockBajo ? (
                        <Badge
                          variant="stock-bajo"
                          icon={<AlertTriangle size={12} strokeWidth={1.75} aria-hidden={true} />}
                        >
                          {item.stock_disponible}
                        </Badge>
                      ) : (
                        item.stock_disponible
                      )}
                    </td>
                    <td className="tabular-nums">{item.stock_reservado}</td>
                    <td>
                      {item.precios_bajos ? (
                        <Badge variant="precios-bajos">Sí</Badge>
                      ) : (
                        'No'
                      )}
                    </td>
                    <td>
                      {item.requiere_receta ? <Badge variant="receta">Sí</Badge> : 'No'}
                    </td>
                    <td>
                      <div className={styles.stockAdjust}>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          aria-label={`Stock disponible de ${item.nombre}`}
                          name={`stock-${item.id}`}
                          value={valor}
                          onChange={(event) =>
                            setEdiciones((actual) => ({
                              ...actual,
                              [item.id]: event.target.value,
                            }))
                          }
                          className={`${styles.stockInput} tabular-nums`}
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          aria-label={`Guardar stock de ${item.nombre}`}
                          onClick={() =>
                            stockMutation.mutate({ id: item.id, value: valor })
                          }
                          disabled={stockMutation.isPending}
                        >
                          Guardar
                        </Button>
                      </div>
                    </td>
                    <td>
                      <Link
                        to={`/backoffice/inventario/${item.id}/editar`}
                        className={styles.editLink}
                      >
                        Editar
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        </Card>
      )}
    </PageMain>
  );
};

export default BackofficeInventario;
