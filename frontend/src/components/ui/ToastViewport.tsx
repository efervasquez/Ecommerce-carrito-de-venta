import React from 'react';
import { AlertCircle, CheckCircle2, Info, type LucideIcon, X } from 'lucide-react';
import { ToastVariant, useToastStore } from '../../store/useToastStore';
import styles from './ToastViewport.module.css';

const VARIANT_ICONS: Record<ToastVariant, LucideIcon> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

export const ToastViewport: React.FC = () => {
  const toasts = useToastStore((state) => state.toasts);
  const removeToast = useToastStore((state) => state.removeToast);

  return (
    <div data-testid="toast-viewport" className={styles.viewport}>
      {toasts.map((toast) => {
        const Icon = VARIANT_ICONS[toast.variant];
        return (
          <div
            key={toast.id}
            role={toast.variant === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`${styles.toast} ${styles[toast.variant]}`}
          >
            <span className={styles.iconWrap}>
              <Icon size={18} strokeWidth={1.75} aria-hidden={true} />
            </span>
            <span className={styles.message}>{toast.message}</span>
            <button
              type="button"
              aria-label="Cerrar notificación"
              onClick={() => removeToast(toast.id)}
              className={styles.closeButton}
            >
              <X size={16} strokeWidth={1.75} aria-hidden={true} />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default ToastViewport;
