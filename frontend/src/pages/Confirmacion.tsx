import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, CheckCircle2, Copy, ShoppingBag } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AlertBanner, Badge, Button, Card } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { getPedido } from '../services/pagos';
import { useToastStore } from '../store/useToastStore';
import styles from './Confirmacion.module.css';

export const Confirmacion: React.FC = () => {
  const { numero = '' } = useParams<{ numero: string }>();
  const [copiado, setCopiado] = useState(false);
  const addToast = useToastStore((state) => state.addToast);

  const pedidoQuery = useQuery({
    queryKey: ['pedido', numero],
    queryFn: () => getPedido(numero),
    enabled: Boolean(numero),
  });

  if (pedidoQuery.isLoading) {
    return (
      <PageMain className={styles.page}>
        <p role="status" className={styles.status}>
          Cargando pedido...
        </p>
      </PageMain>
    );
  }

  if (pedidoQuery.isError) {
    return (
      <PageMain className={styles.page}>
        <AlertBanner variant="error">{pedidoQuery.error.message}</AlertBanner>
      </PageMain>
    );
  }

  const pedido = pedidoQuery.data;
  if (!pedido) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(`#${pedido.numero}`);
      setCopiado(true);
      addToast({ message: 'Número de pedido copiado', variant: 'success' });
    } catch {
      setCopiado(false);
    }
  };

  return (
    <PageMain className={styles.page}>
      <Card as="section" className={styles.card}>
        <div className={styles.header}>
          <div className={styles.titleRow}>
            <CheckCircle2 size={24} strokeWidth={1.75} aria-hidden={true} />
            <h1 className={styles.title}>¡Pago confirmado!</h1>
          </div>
          <div className={styles.orderRow}>
            <p className={styles.orderCode}>{`#${pedido.numero}`}</p>
            <Badge variant="registrado">Estado: {pedido.estado}</Badge>
            <Button type="button" variant="secondary" onClick={handleCopy}>
              {copiado ? (
                <Check size={16} strokeWidth={1.75} aria-hidden={true} />
              ) : (
                <Copy size={16} strokeWidth={1.75} aria-hidden={true} />
              )}
              Copiar #pedido
            </Button>
          </div>
        </div>

        {copiado && (
          <AlertBanner variant="success" role="status">
            Número de pedido copiado
          </AlertBanner>
        )}

        <p className={`${styles.amount} tabular-nums`}>{`S/ ${pedido.monto.toFixed(2)}`}</p>
        <p className={styles.meta}>
          Entrega: {pedido.entrega} ({pedido.metodo_entrega})
        </p>

        <ul className={styles.itemsList}>
          {pedido.items.map((item) => (
            <li key={item.producto_id} className="tabular-nums">
              {item.nombre} x {item.cantidad} — S/ {item.subtotal.toFixed(2)}
            </li>
          ))}
        </ul>

        <p className={styles.policyNote}>
          Compras confirmadas en Botica la Luz no contemplan devolución de dinero; en caso de
          producto en mal estado aplica reposición física.
        </p>

        <Link to="/catalogo" className={styles.continueLink}>
          <ShoppingBag size={18} strokeWidth={1.75} aria-hidden={true} />
          Seguir comprando
        </Link>
      </Card>
    </PageMain>
  );
};

export default Confirmacion;
