import React from 'react';
import { AlertTriangle, Check, Circle } from 'lucide-react';
import { Badge, type BadgeVariant } from './ui';
import { HistorialEstado } from '../services/despacho';
import styles from './DespachoHistorial.module.css';

export const ESTADOS_LOGISTICOS = [
  'Registrado',
  'Preparando producto',
  'En camino',
  'Entregado',
] as const;

export function getEstadoBadgeVariant(estado: string): BadgeVariant {
  switch (estado) {
    case 'Registrado':
      return 'registrado';
    case 'Preparando producto':
      return 'preparando';
    case 'En camino':
      return 'en-camino';
    case 'Entregado':
      return 'entregado';
    case 'incidencia_stock':
      return 'warning';
    default:
      return 'neutral';
  }
}

export interface DespachoHistorialProps {
  numero: string;
  estadoActual?: string;
  items: HistorialEstado[] | undefined;
  loading: boolean;
}

export const DespachoHistorial: React.FC<DespachoHistorialProps> = ({
  numero,
  estadoActual,
  items,
  loading,
}) => {
  if (loading) {
    return (
      <div className={styles.container} aria-label={`Historial de ${numero}`}>
        <p role="status" className={styles.empty}>
          Cargando historial...
        </p>
      </div>
    );
  }

  const filas = Array.isArray(items) ? items : [];
  const estadoResuelto =
    estadoActual ?? (filas.length > 0 ? filas[filas.length - 1].estado_nuevo : '');
  const esIncidencia = estadoResuelto === 'incidencia_stock';
  const currentStepIndex = ESTADOS_LOGISTICOS.indexOf(
    estadoResuelto as (typeof ESTADOS_LOGISTICOS)[number],
  );

  return (
    <div className={styles.container} aria-label={`Historial de ${numero}`}>
      <h3 className={styles.title}>Historial de {numero}</h3>

      {esIncidencia ? (
        <div className={styles.exceptionRow}>
          <Badge
            variant="warning"
            icon={<AlertTriangle size={14} strokeWidth={1.75} aria-hidden={true} />}
          >
            Excepción técnica (Incidencia de stock)
          </Badge>
        </div>
      ) : (
        <div role="group" aria-label="Progreso del pedido" className={styles.stepper}>
          {ESTADOS_LOGISTICOS.map((paso, index) => {
            const isCompleted = currentStepIndex > index || (currentStepIndex === index && index === 3);
            const isCurrent = currentStepIndex === index && index < 3;
            const status = isCompleted ? 'completed' : isCurrent ? 'current' : 'pending';
            return (
              <div
                key={paso}
                data-step-status={status}
                className={[
                  styles.step,
                  isCompleted ? styles.stepCompleted : undefined,
                  isCurrent ? styles.stepCurrent : undefined,
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {isCompleted ? (
                  <Check size={14} strokeWidth={2} aria-hidden={true} />
                ) : (
                  <Circle size={14} strokeWidth={1.75} aria-hidden={true} />
                )}
                <span>{paso}</span>
              </div>
            );
          })}
        </div>
      )}

      {filas.length === 0 ? (
        <p className={styles.empty}>Sin transiciones registradas.</p>
      ) : (
        <ol className={styles.list}>
          {filas.map((fila, index) => {
            const responsable = fila.usuario_email
              ? fila.usuario_rol
                ? `${fila.usuario_email} (${fila.usuario_rol})`
                : fila.usuario_email
              : 'Sistema';
            return (
              <li key={`${fila.estado_nuevo}-${index}`} className={styles.listItem}>
                <span>
                  {fila.estado_anterior ?? '—'} → {fila.estado_nuevo}
                </span>{' '}
                · <span className={styles.actor}>{responsable}</span> ·{' '}
                <span className={styles.timestamp}>
                  {new Date(fila.timestamp).toLocaleString()}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};
