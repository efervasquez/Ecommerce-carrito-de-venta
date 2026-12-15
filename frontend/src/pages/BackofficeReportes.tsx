import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, ExternalLink, Lock } from 'lucide-react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  DataTable,
  MetricCard,
} from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { useAuthStore } from '../store/useAuthStore';
import styles from './BackofficeReportes.module.css';

export interface VentasReporte {
  fecha_inicio: string;
  fecha_fin: string;
  total_ordenes: number;
  unidades_vendidas: number;
  monto_total_facturado: number;
  moneda: string;
}

export interface PedidoBalance {
  balance: Record<string, number>;
  total_pedidos: number;
}

export interface ProductoStockCritico {
  producto_id: number;
  nombre: string;
  stock_disponible: number;
}

export interface ProductoRotacion {
  producto_id: number;
  nombre: string;
  unidades_vendidas: number;
}

export interface InventarioCritico {
  stock_bajo: ProductoStockCritico[];
  quiebres: ProductoStockCritico[];
  mayor_rotacion: ProductoRotacion[];
}

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';
const ESTADOS = ['Registrado', 'Preparando producto', 'En camino', 'Entregado'] as const;

const ESTADO_META: Record<
  (typeof ESTADOS)[number],
  { color: string; cardClass: string }
> = {
  Registrado: {
    color: 'var(--color-order-registrado-border)',
    cardClass: styles.estadoRegistrado,
  },
  'Preparando producto': {
    color: 'var(--color-order-preparando-border)',
    cardClass: styles.estadoPreparando,
  },
  'En camino': {
    color: 'var(--color-order-en-camino-border)',
    cardClass: styles.estadoEnCamino,
  },
  Entregado: {
    color: 'var(--color-order-entregado-border)',
    cardClass: styles.estadoEntregado,
  },
};

function authHeaders(): HeadersInit {
  const token = localStorage.getItem('access_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: authHeaders(),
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

export function getVentas(
  fechaInicio: string,
  fechaFin: string,
): Promise<VentasReporte> {
  const search = new URLSearchParams({
    fecha_inicio: fechaInicio,
    fecha_fin: fechaFin,
  });
  return request<VentasReporte>(`/backoffice/reportes/ventas?${search.toString()}`);
}

export function getPedidosBalance(): Promise<PedidoBalance> {
  return request<PedidoBalance>('/backoffice/reportes/pedidos-balance');
}

export function getInventarioCritico(): Promise<InventarioCritico> {
  return request<InventarioCritico>('/backoffice/reportes/inventario-critico');
}

function fechaIso(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

export const BackofficeReportes: React.FC = () => {
  const usuario = useAuthStore((state) => state.usuario);
  const canViewInventory = usuario?.rol === 'admin' || usuario?.rol === 'operador';
  const inRouter = useInRouterContext();

  const hoy = new Date();
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const [fechaInicio, setFechaInicio] = useState(fechaIso(inicioMes));
  const [fechaFin, setFechaFin] = useState(fechaIso(hoy));
  const [rango, setRango] = useState({
    inicio: fechaIso(inicioMes),
    fin: fechaIso(hoy),
  });

  const ventasQuery = useQuery({
    queryKey: ['reportes-ventas', rango],
    queryFn: () => getVentas(rango.inicio, rango.fin),
  });
  const balanceQuery = useQuery({
    queryKey: ['reportes-balance'],
    queryFn: getPedidosBalance,
  });
  const inventarioQuery = useQuery({
    queryKey: ['reportes-inventario'],
    queryFn: getInventarioCritico,
  });

  const consultar = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRango({ inicio: fechaInicio, fin: fechaFin });
  };

  const aplicarAtajo = (tipo: 'hoy' | '7d' | 'mes') => {
    const ahora = new Date();
    const fin = fechaIso(ahora);
    let inicio = fin;
    if (tipo === '7d') {
      const hace6 = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 6);
      inicio = fechaIso(hace6);
    } else if (tipo === 'mes') {
      const primero = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
      inicio = fechaIso(primero);
    }
    setFechaInicio(inicio);
    setFechaFin(fin);
    setRango({ inicio, fin });
  };

  const ventas = ventasQuery.data;
  const balance = balanceQuery.data;
  const inventario = inventarioQuery.data;

  const balanceSegments = (() => {
    if (!balance || balance.total_pedidos <= 0) return [];
    let offset = 0;
    return ESTADOS.map((estado) => {
      const count = balance.balance[estado] ?? 0;
      const width = (count / balance.total_pedidos) * 100;
      const segment = {
        estado,
        x: offset,
        width,
        color: ESTADO_META[estado].color,
      };
      offset += width;
      return segment;
    }).filter((segment) => segment.width > 0);
  })();

  return (
    <PageMain className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Reportes del Backoffice</h1>
        <Badge
          variant="info"
          icon={<Lock size={14} strokeWidth={1.75} aria-hidden={true} />}
        >
          Solo lectura · CQRS
        </Badge>
      </header>

      <Card as="section" className={styles.sectionCard}>
        <h2 className={styles.sectionTitle}>Ventas y facturación</h2>

        <div className={styles.filtersRow}>
          <form onSubmit={consultar} className={styles.filtersForm}>
            <div className={styles.dateField}>
              <label htmlFor="fecha_inicio" className={styles.label}>
                Fecha de inicio
              </label>
              <input
                id="fecha_inicio"
                name="fecha_inicio"
                type="date"
                value={fechaInicio}
                onChange={(event) => setFechaInicio(event.target.value)}
                className={styles.input}
              />
            </div>

            <div className={styles.dateField}>
              <label htmlFor="fecha_fin" className={styles.label}>
                Fecha de fin
              </label>
              <input
                id="fecha_fin"
                name="fecha_fin"
                type="date"
                value={fechaFin}
                onChange={(event) => setFechaFin(event.target.value)}
                className={styles.input}
              />
            </div>

            <Button type="submit" className={styles.submitButton}>
              <Calendar size={16} strokeWidth={1.75} aria-hidden={true} />
              Consultar
            </Button>
          </form>

          <div className={styles.shortcuts} aria-label="Atajos de rango de fechas">
            <Button type="button" variant="secondary" onClick={() => aplicarAtajo('hoy')}>
              Hoy
            </Button>
            <Button type="button" variant="secondary" onClick={() => aplicarAtajo('7d')}>
              Últimos 7 días
            </Button>
            <Button type="button" variant="secondary" onClick={() => aplicarAtajo('mes')}>
              Mes actual
            </Button>
          </div>
        </div>

        {ventasQuery.isLoading && <p role="status">Cargando ventas...</p>}
        {ventasQuery.isError && (
          <AlertBanner variant="error">{(ventasQuery.error as Error).message}</AlertBanner>
        )}
        {ventas && (
          <>
            <div className={styles.metricsGrid}>
              <MetricCard label="Total de órdenes" value={ventas.total_ordenes} />
              <MetricCard label="Unidades vendidas" value={ventas.unidades_vendidas} />
              <MetricCard
                label="Monto total facturado"
                value={`${ventas.monto_total_facturado.toFixed(2)} ${ventas.moneda}`}
              />
            </div>
            <p className={styles.rango}>
              Periodo: {ventas.fecha_inicio} al {ventas.fecha_fin}
            </p>
          </>
        )}
      </Card>

      <Card as="section" className={styles.sectionCard}>
        <h2 className={styles.sectionTitle}>Balance de pedidos</h2>
        {balanceQuery.isLoading && <p role="status">Cargando balance...</p>}
        {balanceQuery.isError && (
          <AlertBanner variant="error">{(balanceQuery.error as Error).message}</AlertBanner>
        )}
        {balance && (
          <>
            <div className={styles.metricsGrid}>
              {ESTADOS.map((estado) => (
                <MetricCard
                  key={estado}
                  label={estado}
                  value={balance.balance[estado] ?? 0}
                  className={ESTADO_META[estado].cardClass}
                />
              ))}
              <MetricCard label="Total de pedidos" value={balance.total_pedidos} />
            </div>

            {/* Barra proporcional SVG pura sobre tokens §2.4 (ADR-0020 / ADR-0021 §3) */}
            <div className={styles.balanceChartWrap} aria-hidden="true">
              <svg
                viewBox="0 0 100 10"
                preserveAspectRatio="none"
                aria-hidden="true"
                className={styles.balanceChart}
              >
                {balanceSegments.map((segment) => (
                  <rect
                    key={segment.estado}
                    x={segment.x}
                    y={0}
                    width={segment.width}
                    height={10}
                    fill={segment.color}
                  />
                ))}
              </svg>
            </div>
          </>
        )}
      </Card>

      <Card as="section" className={styles.sectionCard}>
        <h2 className={styles.sectionTitle}>Inventario crítico</h2>
        {inventarioQuery.isLoading && <p role="status">Cargando inventario...</p>}
        {inventarioQuery.isError && (
          <AlertBanner variant="error">{(inventarioQuery.error as Error).message}</AlertBanner>
        )}
        {inventario && (
          <div className={styles.inventarioGrid}>
            <div className={styles.panel}>
              <h3 className={styles.subTitle}>Stock bajo (&lt; 6 unidades)</h3>
              <TablaStock items={inventario.stock_bajo} isAdmin={canViewInventory} inRouter={inRouter} />
            </div>
            <div className={styles.panel}>
              <h3 className={styles.subTitle}>Quiebres de stock</h3>
              <TablaStock items={inventario.quiebres} isAdmin={canViewInventory} inRouter={inRouter} />
            </div>
            <div className={styles.panel}>
              <h3 className={styles.subTitle}>Mayor rotación</h3>
              <TablaRotacion items={inventario.mayor_rotacion} />
            </div>
          </div>
        )}
      </Card>
    </PageMain>
  );
};

function TablaStock({
  items,
  isAdmin,
  inRouter,
}: {
  items: ProductoStockCritico[];
  isAdmin: boolean;
  inRouter: boolean;
}) {
  if (items.length === 0) {
    return <p className={styles.emptyText}>Sin productos.</p>;
  }
  return (
    <DataTable>
      <thead>
        <tr>
          <th scope="col">Producto</th>
          <th scope="col">Stock disponible</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const inventarioUrl = `/backoffice/inventario?q=${encodeURIComponent(item.nombre)}`;
          return (
            <tr key={item.producto_id}>
              <td>
                <div className={styles.productCell}>
                  <span>{item.nombre}</span>
                  {isAdmin &&
                    (inRouter ? (
                      <Link to={inventarioUrl} className={styles.inventoryLink}>
                        <ExternalLink size={12} strokeWidth={1.75} aria-hidden={true} />
                        Ver en inventario
                      </Link>
                    ) : (
                      <a href={inventarioUrl} className={styles.inventoryLink}>
                        <ExternalLink size={12} strokeWidth={1.75} aria-hidden={true} />
                        Ver en inventario
                      </a>
                    ))}
                </div>
              </td>
              <td className="tabular-nums">
                <Badge variant="stock-bajo">{item.stock_disponible}</Badge>
              </td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

function TablaRotacion({ items }: { items: ProductoRotacion[] }) {
  if (items.length === 0) {
    return <p className={styles.emptyText}>Sin ventas registradas.</p>;
  }
  const maxUnits = Math.max(...items.map((item) => item.unidades_vendidas), 0);

  return (
    <DataTable>
      <thead>
        <tr>
          <th scope="col">Producto</th>
          <th scope="col">Unidades vendidas</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const pct = maxUnits > 0 ? Math.max(4, (item.unidades_vendidas / maxUnits) * 100) : 0;
          return (
            <tr key={item.producto_id}>
              <td>{item.nombre}</td>
              <td className="tabular-nums">
                <div className={styles.rotationCell}>
                  <span>{item.unidades_vendidas}</span>
                  <svg
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className={styles.rotationBar}
                  >
                    <rect x={0} y={0} width={100} height={8} rx={4} fill="var(--color-bg-subtle)" />
                    <rect
                      x={0}
                      y={0}
                      width={pct}
                      height={8}
                      rx={4}
                      fill="var(--color-brand-primary)"
                    />
                  </svg>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

export default BackofficeReportes;
