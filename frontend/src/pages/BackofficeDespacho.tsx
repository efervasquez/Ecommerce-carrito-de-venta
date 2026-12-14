import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, History, PackageX, Truck } from 'lucide-react';
import {
  DespachoHistorial,
  ESTADOS_LOGISTICOS,
  getEstadoBadgeVariant,
} from '../components/DespachoHistorial';
import { AlertBanner, Badge, Button, Card, DataTable, EmptyState } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import {
  PedidoDespacho,
  asignarLote,
  getHistorial,
  getMotorizados,
  getPedidos,
  getZonasDespacho,
} from '../services/despacho';
import styles from './BackofficeDespacho.module.css';

export const BackofficeDespacho: React.FC = () => {
  const queryClient = useQueryClient();
  const [vistaActiva, setVistaActiva] = useState<'buzon' | 'excepciones'>('buzon');
  const [estado, setEstado] = useState('');
  const [motorizadoId, setMotorizadoId] = useState('');
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [historialNumero, setHistorialNumero] = useState<string | null>(null);

  const pedidosQuery = useQuery({
    queryKey: ['despacho-pedidos', estado],
    queryFn: () => getPedidos(estado ? { estado } : undefined),
  });
  const incidenciasQuery = useQuery({
    queryKey: ['despacho-pedidos', 'incidencia_stock'],
    queryFn: () => getPedidos({ estado: 'incidencia_stock' }),
  });
  const zonasQuery = useQuery({ queryKey: ['despacho-zonas'], queryFn: getZonasDespacho });
  const motorizadosQuery = useQuery({
    queryKey: ['despacho-motorizados'],
    queryFn: getMotorizados,
  });
  const historialQuery = useQuery({
    queryKey: ['despacho-historial', historialNumero],
    queryFn: () => getHistorial(historialNumero as string),
    enabled: Boolean(historialNumero),
  });

  const pedidos = Array.isArray(pedidosQuery.data) ? pedidosQuery.data : [];
  const incidencias = Array.isArray(incidenciasQuery.data) ? incidenciasQuery.data : [];
  const zonas = Array.isArray(zonasQuery.data) ? zonasQuery.data : [];
  const motorizados = Array.isArray(motorizadosQuery.data) ? motorizadosQuery.data : [];

  // Hallazgo #2 Opción A: excluir incidencia_stock de la vista logística de 4 estados
  const pedidosBuzon = useMemo(
    () => pedidos.filter((pedido) => pedido.estado !== 'incidencia_stock'),
    [pedidos],
  );

  const porZona = useMemo(() => {
    const grupos = new Map<number, PedidoDespacho[]>();
    for (const pedido of pedidosBuzon) {
      const lista = grupos.get(pedido.zona_id) ?? [];
      lista.push(pedido);
      grupos.set(pedido.zona_id, lista);
    }
    return Array.from(grupos.entries()).sort((a, b) => a[0] - b[0]);
  }, [pedidosBuzon]);

  const asignacion = useMutation({
    mutationFn: () => {
      const primero = pedidosBuzon.find((p) => p.numero === seleccion[0]);
      return asignarLote({
        zona_id: primero ? primero.zona_id : zonas[0]?.zona_id ?? 0,
        pedido_numeros: seleccion,
        motorizado_id: Number(motorizadoId),
      });
    },
    onSuccess: (data) => {
      setMessageIsError(false);
      setMessage(`Pedidos asignados: ${data.asignados.join(', ')}`);
      setSeleccion([]);
      queryClient.invalidateQueries({ queryKey: ['despacho-pedidos'] });
      queryClient.invalidateQueries({ queryKey: ['despacho-zonas'] });
    },
    onError: (error: Error) => {
      setMessageIsError(true);
      setMessage(error.message);
    },
  });

  const toggle = (numero: string) => {
    setSeleccion((actual) =>
      actual.includes(numero) ? actual.filter((n) => n !== numero) : [...actual, numero],
    );
  };

  const puedeAsignar =
    seleccion.length > 0 && Number.isInteger(Number(motorizadoId)) && Number(motorizadoId) > 0;

  if (pedidosQuery.isLoading) {
    return (
      <PageMain className={styles.page}>
        <p role="status" className={styles.status}>
          Cargando despacho...
        </p>
      </PageMain>
    );
  }

  if (pedidosQuery.isError) {
    return (
      <PageMain className={styles.page}>
        <AlertBanner variant="error">{(pedidosQuery.error as Error).message}</AlertBanner>
      </PageMain>
    );
  }

  return (
    <PageMain className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Buzón de despacho</h1>
      </header>

      <Card as="section" aria-labelledby="zonas-title" className={styles.sectionCard}>
        <h2 id="zonas-title" className={styles.sectionTitle}>
          Resumen por zona
        </h2>
        {zonas.length === 0 ? (
          <p className={styles.emptyText}>No hay zonas registradas.</p>
        ) : (
          <DataTable
            columns={[
              { key: 'nombre', header: 'Zona' },
              { key: 'distrito', header: 'Distrito' },
              { key: 'pedidos_registrados', header: 'Registrados', numeric: true },
              { key: 'pedidos_preparando', header: 'Preparando producto', numeric: true },
              { key: 'pedidos_en_camino', header: 'En camino', numeric: true },
              { key: 'pedidos_entregados', header: 'Entregados', numeric: true },
            ]}
            rows={zonas}
            rowKey={(zona) => zona.zona_id}
          />
        )}
      </Card>

      <Card as="section" className={styles.sectionCard}>
        <div role="tablist" aria-label="Vistas de despacho" className={styles.tabList}>
          <button
            type="button"
            role="tab"
            aria-selected={vistaActiva === 'buzon'}
            onClick={() => setVistaActiva('buzon')}
            className={[styles.tab, vistaActiva === 'buzon' ? styles.tabActive : undefined]
              .filter(Boolean)
              .join(' ')}
          >
            <Truck size={16} strokeWidth={1.75} aria-hidden={true} />
            Buzón logístico
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={vistaActiva === 'excepciones'}
            onClick={() => setVistaActiva('excepciones')}
            className={[styles.tab, vistaActiva === 'excepciones' ? styles.tabActive : undefined]
              .filter(Boolean)
              .join(' ')}
          >
            <AlertTriangle size={16} strokeWidth={1.75} aria-hidden={true} />
            <span>Excepciones técnicas (Incidencia de stock)</span>
            <span className={`${styles.tabCounter} tabular-nums`}>{incidencias.length}</span>
          </button>
        </div>

        {vistaActiva === 'buzon' && (
          <>
            <div className={styles.filters}>
              <div className={styles.filterGroup}>
                <label htmlFor="estado" className={styles.label}>
                  Estado
                </label>
                <select
                  id="estado"
                  value={estado}
                  onChange={(event) => setEstado(event.target.value)}
                  className={styles.select}
                >
                  <option value="">Todos</option>
                  {ESTADOS_LOGISTICOS.map((valor) => (
                    <option key={valor} value={valor}>
                      {valor}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.filterGroup}>
                <label htmlFor="motorizado" className={styles.label}>
                  Motorizado
                </label>
                <select
                  id="motorizado"
                  value={motorizadoId}
                  onChange={(event) => setMotorizadoId(event.target.value)}
                  className={styles.select}
                >
                  <option value="">Seleccione un motorizado</option>
                  {motorizados.map((motorizado) => (
                    <option key={motorizado.id} value={String(motorizado.id)}>
                      {motorizado.email} (#{motorizado.id})
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="button"
                onClick={() => asignacion.mutate()}
                disabled={!puedeAsignar || asignacion.isPending}
              >
                Asignar lote
              </Button>
            </div>

            {message && (
              <AlertBanner
                variant={messageIsError ? 'error' : 'success'}
                role={messageIsError ? 'alert' : 'status'}
              >
                {message}
              </AlertBanner>
            )}
          </>
        )}
      </Card>

      {vistaActiva === 'buzon' ? (
        porZona.length === 0 ? (
          <Card as="section">
            <EmptyState
              icon={<PackageX size={28} strokeWidth={1.75} aria-hidden={true} />}
              title="No hay pedidos para el filtro seleccionado."
              description="Prueba seleccionando otro estado o espera nuevos pedidos confirmados."
            />
          </Card>
        ) : (
          porZona.map(([zonaId, lista]) => (
            <Card
              key={zonaId}
              as="section"
              aria-label={`Zona ${zonaId}`}
              className={styles.sectionCard}
            >
              <h2 className={styles.sectionTitle}>
                Zona {zonaId} · {lista[0]?.distrito}
              </h2>
              <div className={styles.orderList}>
                {lista.map((pedido) => (
                  <article key={pedido.numero} className={styles.orderRow}>
                    <div className={styles.orderInfo}>
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${pedido.numero}`}
                        checked={seleccion.includes(pedido.numero)}
                        onChange={() => toggle(pedido.numero)}
                        className={styles.checkbox}
                      />
                      <span className={styles.orderNumber}>{pedido.numero}</span>
                      <Badge variant={getEstadoBadgeVariant(pedido.estado)}>{pedido.estado}</Badge>
                      <span className={`${styles.meta} tabular-nums`}>
                        {pedido.metodo_entrega} · {pedido.monto.toFixed(2)} PEN
                      </span>
                      <span className={styles.meta}>
                        Motorizado: {pedido.motorizado_id ?? 'sin asignar'}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        setHistorialNumero(
                          historialNumero === pedido.numero ? null : pedido.numero,
                        )
                      }
                    >
                      <History size={16} strokeWidth={1.75} aria-hidden={true} />
                      Ver historial
                    </Button>
                  </article>
                ))}
              </div>
              {historialNumero && lista.some((p) => p.numero === historialNumero) && (
                <DespachoHistorial
                  numero={historialNumero}
                  estadoActual={lista.find((p) => p.numero === historialNumero)?.estado}
                  items={historialQuery.data}
                  loading={historialQuery.isLoading}
                />
              )}
            </Card>
          ))
        )
      ) : (
        <Card
          as="section"
          aria-label="Excepciones técnicas (Incidencia de stock)"
          className={styles.sectionCard}
        >
          <h2 className={styles.sectionTitle}>Excepciones técnicas (Incidencia de stock)</h2>
          <AlertBanner variant="warning" role="status">
            Estos pedidos cobrados requieren atención de contingencia de inventario antes de
            ingresar al flujo logístico de 4 estados.
          </AlertBanner>
          {incidencias.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 size={28} strokeWidth={1.75} aria-hidden={true} />}
              title="No hay pedidos con incidencia de stock."
              description="Todas las órdenes confirmadas cuentan con inventario disponible."
            />
          ) : (
            <div className={styles.orderList}>
              {incidencias.map((pedido) => (
                <article key={pedido.numero} className={styles.orderRow}>
                  <div className={styles.orderInfo}>
                    <span className={styles.orderNumber}>{pedido.numero}</span>
                    <Badge
                      variant="warning"
                      icon={<AlertTriangle size={14} strokeWidth={1.75} aria-hidden={true} />}
                    >
                      {pedido.estado}
                    </Badge>
                    <span className={styles.meta}>
                      Zona {pedido.zona_id} · {pedido.distrito}
                    </span>
                    <span className={`${styles.meta} tabular-nums`}>
                      {pedido.metodo_entrega} · {pedido.monto.toFixed(2)} PEN
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setHistorialNumero(historialNumero === pedido.numero ? null : pedido.numero)
                    }
                  >
                    <History size={16} strokeWidth={1.75} aria-hidden={true} />
                    Ver historial
                  </Button>
                </article>
              ))}
            </div>
          )}
          {historialNumero && incidencias.some((p) => p.numero === historialNumero) && (
            <DespachoHistorial
              numero={historialNumero}
              estadoActual="incidencia_stock"
              items={historialQuery.data}
              loading={historialQuery.isLoading}
            />
          )}
        </Card>
      )}
    </PageMain>
  );
};

export default BackofficeDespacho;
