import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Database, MessageSquare, RefreshCw } from 'lucide-react';
import { AlertBanner, Badge, Button, Card } from './ui';
import { PageMain } from '../layouts/ShellContext';
import { fetchHealthStatus, HealthStatusResponse } from '../services/api';
import styles from './HealthStatus.module.css';

export const HealthStatus: React.FC = () => {
  const { data, error, isLoading, isError, refetch } = useQuery<HealthStatusResponse, Error>({
    queryKey: ['system-health'],
    queryFn: fetchHealthStatus,
    refetchInterval: 10000,
  });

  return (
    <PageMain className={styles.page}>
      <Card data-testid="health-status-container" className={styles.card}>
        <div className={styles.header}>
          <Activity size={22} strokeWidth={1.75} aria-hidden={true} />
          <h2 className={styles.title}>Botica la Luz — Estado del Sistema</h2>
        </div>

        {isLoading && (
          <p data-testid="health-loading" role="status" className={styles.loading}>
            Consultando estado de servicios...
          </p>
        )}

        {isError && !data && (
          <AlertBanner variant="error" data-testid="health-error">
            Error al conectar con el backend: {error?.message}
          </AlertBanner>
        )}

        {data && (
          <div data-testid="health-data" className={styles.dataBlock}>
            <div className={styles.globalRow}>
              <span className={styles.globalLabel}>Estado Global:</span>
              <Badge
                data-testid="global-status"
                variant={data.status === 'ok' ? 'success' : 'warning'}
              >
                {data.status === 'ok' ? 'Operativo' : 'Degradado'}
              </Badge>
            </div>

            <div className={styles.services}>
              <p className={styles.serviceRow}>
                <span className={styles.serviceName}>
                  <Database size={16} strokeWidth={1.75} aria-hidden={true} />
                  <strong>MySQL:</strong>
                </span>
                <span
                  data-testid="mysql-status"
                  data-status={data.mysql}
                  className={
                    data.mysql === 'connected' ? styles.statusOk : styles.statusFail
                  }
                >
                  {data.mysql === 'connected' ? 'Disponible' : 'No disponible'}
                </span>
              </p>
              <p className={styles.serviceRow}>
                <span className={styles.serviceName}>
                  <MessageSquare size={16} strokeWidth={1.75} aria-hidden={true} />
                  <strong>RabbitMQ:</strong>
                </span>
                <span
                  data-testid="rabbitmq-status"
                  data-status={data.rabbitmq}
                  className={
                    data.rabbitmq === 'connected' ? styles.statusOk : styles.statusFail
                  }
                >
                  {data.rabbitmq === 'connected' ? 'Disponible' : 'No disponible'}
                </span>
              </p>
            </div>
          </div>
        )}

        <Button
          type="button"
          data-testid="health-refresh"
          onClick={() => refetch()}
          className={styles.refreshButton}
        >
          <RefreshCw size={16} strokeWidth={1.75} aria-hidden={true} />
          Actualizar Estado
        </Button>
      </Card>
    </PageMain>
  );
};

export default HealthStatus;
