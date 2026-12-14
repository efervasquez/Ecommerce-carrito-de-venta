import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, History, MapPin, PackageX, Truck } from 'lucide-react';
import {
  DespachoHistorial,
  getEstadoBadgeVariant,
} from '../components/DespachoHistorial';
import { AlertBanner, Badge, Button, Card, EmptyState } from '../components/ui';
import { isReclamosEnabled } from '../config/features';
import { PageMain } from '../layouts/ShellContext';
import { InspeccionCampo } from '../modules/reclamos/InspeccionCampo';
import {
  autoAsignar,
  cambiarEstado,
  getHistorial,
  getMisPedidos,
  getPendientes,
} from '../services/despacho';
import { getZonas } from '../services/pagos';
import styles from './Despacho.module.css';

export const Despacho: React.FC = () => {
  const queryClient = useQueryClient();
  const [zonaId, setZonaId] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [historialNumero, setHistorialNumero] = useState<string | null>(null);

  const zonasQuery = useQuery({
    queryKey: ['zonas'],
    queryFn: getZonas,
  });
  const zonas = Array.isArray(zonasQuery.data) ? zonasQuery.data : [];

  useEffect(() => {
    if (zonas.length > 0 && !zonas.some((z) => z.id === zonaId)) {
      setZonaId(zonas[0].id);
    }
  }, [zonas, zonaId]);

  const pendientesQuery = useQuery({
    queryKey: ['despacho-pendientes', zonaId],
    queryFn: () => getPendientes(zonaId),
    enabled: zonaId > 0,
  });
  const misPedidosQuery = useQuery({
    queryKey: ['despacho-mios'],
    queryFn: getMisPedidos,
  });
  const historialQuery = useQuery({
    queryKey: ['despacho-historial', historialNumero],
    queryFn: () => getHistorial(historialNumero as string),
    enabled: Boolean(historialNumero),
  });

  const pendientes = Array.isArray(pendientesQuery.data) ? pendientesQuery.data : [];
  const misPedidos = Array.isArray(misPedidosQuery.data) ? misPedidosQuery.data : [];

  const refrescar = () => {
    queryClient.invalidateQueries({ queryKey: ['despacho-pendientes'] });
    queryClient.invalidateQueries({ queryKey: ['despacho-mios'] });
  };

  const asignar = useMutation({
    mutationFn: (numero: string) => autoAsignar(numero),
    onSuccess: (pedido) => {
      setMessageIsError(false);
      setMessage(`Pedido ${pedido.numero} asignado.`);
      refrescar();
    },
    onError: (error: Error) => {
      setMessageIsError(true);
      setMessage(error.message);
    },
  });

  const avanzar = useMutation({
    mutationFn: ({ numero, estado }: { numero: string; estado: 'En camino' | 'Entregado' }) =>
      cambiarEstado(numero, estado),
    onSuccess: (pedido) => {
      setMessageIsError(false);
      setMessage(`Pedido ${pedido.numero} actualizado a ${pedido.estado}.`);
      refrescar();
    },
    onError: (error: Error) => {
      setMessageIsError(true);
      setMessage(error.message);
    },
  });

  return (
    <PageMain className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Despacho de pedidos</h1>
        <div className={styles.zoneFilter}>
          <label htmlFor="zona" className={styles.label}>
            Zona
          </label>
          <select
            id="zona"
            value={zonaId}
            onChange={(event) => setZonaId(Number(event.target.value))}
            className={styles.select}
          >
            {zonas.length === 0 ? (
              <option value={1}>Zona 1</option>
            ) : (
              zonas.map((zona) => (
                <option key={zona.id} value={zona.id}>
                  {zona.nombre} - {zona.distrito}
                </option>
              ))
            )}
          </select>
        </div>
      </header>

      {message && (
        <AlertBanner
          variant={messageIsError ? 'error' : 'success'}
          role={messageIsError ? 'alert' : 'status'}
        >
          {message}
        </AlertBanner>
      )}

      <Card as="section" className={styles.sectionCard} aria-labelledby="pendientes-title">
        <h2 id="pendientes-title" className={styles.sectionTitle}>
          Pendientes (FIFO)
        </h2>
        {pendientesQuery.isLoading && <p role="status">Cargando pendientes...</p>}
        {pendientesQuery.isError && (
          <AlertBanner variant="error">{(pendientesQuery.error as Error).message}</AlertBanner>
        )}
        {!pendientesQuery.isLoading && pendientes.length === 0 && (
          <EmptyState
            icon={<PackageX size={28} strokeWidth={1.75} aria-hidden={true} />}
            title="No hay pedidos pendientes en la zona."
            description="Cuando se confirmen nuevos pedidos en esta zona aparecerán aquí en orden FIFO."
          />
        )}
        <div className={styles.list}>
          {pendientes.map((pedido) => (
            <article key={pedido.numero} className={styles.orderCard}>
              <div className={styles.orderTop}>
                <span className={styles.orderNumber}>{pedido.numero}</span>
                <Badge variant={getEstadoBadgeVariant(pedido.estado)}>{pedido.estado}</Badge>
              </div>
              <p className={`${styles.meta} tabular-nums`}>
                {pedido.metodo_entrega} · {pedido.monto.toFixed(2)} PEN
              </p>
              <p className={styles.meta}>{new Date(pedido.creado_en).toLocaleString()}</p>
              <div className={styles.actions}>
                <Button
                  type="button"
                  onClick={() => asignar.mutate(pedido.numero)}
                  disabled={asignar.isPending}
                  className={styles.actionButton}
                >
                  <MapPin size={16} strokeWidth={1.75} aria-hidden={true} />
                  Auto-asignar
                </Button>
              </div>
            </article>
          ))}
        </div>
      </Card>

      <Card as="section" className={styles.sectionCard} aria-labelledby="mios-title">
        <h2 id="mios-title" className={styles.sectionTitle}>
          Mis pedidos
        </h2>
        {misPedidos.length === 0 && (
          <EmptyState
            icon={<Truck size={28} strokeWidth={1.75} aria-hidden={true} />}
            title="No tienes pedidos asignados."
            description="Auto-asígnate un pedido pendiente para iniciar la entrega."
          />
        )}
        <div className={styles.list}>
          {misPedidos.map((pedido) => (
            <article key={pedido.numero} className={styles.orderCard}>
              <div className={styles.orderTop}>
                <span className={styles.orderNumber}>{pedido.numero}</span>
                <Badge variant={getEstadoBadgeVariant(pedido.estado)}>{pedido.estado}</Badge>
              </div>
              <p className={`${styles.meta} tabular-nums`}>
                {pedido.metodo_entrega} · {pedido.monto.toFixed(2)} PEN
              </p>
              <div className={styles.actions}>
                {pedido.estado === 'Preparando producto' && (
                  <Button
                    type="button"
                    onClick={() => avanzar.mutate({ numero: pedido.numero, estado: 'En camino' })}
                    disabled={avanzar.isPending}
                    className={styles.actionButton}
                  >
                    <Truck size={16} strokeWidth={1.75} aria-hidden={true} />
                    En camino
                  </Button>
                )}
                {pedido.estado === 'En camino' && (
                  <Button
                    type="button"
                    onClick={() => avanzar.mutate({ numero: pedido.numero, estado: 'Entregado' })}
                    disabled={avanzar.isPending}
                    className={styles.actionButton}
                  >
                    <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden={true} />
                    Entregado
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    setHistorialNumero(historialNumero === pedido.numero ? null : pedido.numero)
                  }
                  className={styles.actionButton}
                >
                  <History size={16} strokeWidth={1.75} aria-hidden={true} />
                  Ver historial
                </Button>
              </div>
            </article>
          ))}
        </div>
        {historialNumero && misPedidos.some((p) => p.numero === historialNumero) && (
          <DespachoHistorial
            numero={historialNumero}
            estadoActual={misPedidos.find((p) => p.numero === historialNumero)?.estado}
            items={historialQuery.data}
            loading={historialQuery.isLoading}
          />
        )}
      </Card>

      {isReclamosEnabled() && <InspeccionCampo />}
    </PageMain>
  );
};

export default Despacho;
