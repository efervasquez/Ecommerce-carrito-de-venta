import React from 'react';
import styles from './Badge.module.css';

export type BadgeVariant =
  | 'oferta'
  | 'precios-bajos'
  | 'stock-bajo'
  | 'receta'
  | 'venta-libre'
  | 'reserva'
  | 'registrado'
  | 'preparando'
  | 'en-camino'
  | 'entregado'
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'neutral';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  icon,
  className,
  children,
  ...props
}) => {
  const classes = [styles.badge, styles[variant], className].filter(Boolean).join(' ');
  return (
    <span className={classes} {...props}>
      {icon ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : (
        <span className={styles.dot} aria-hidden="true" />
      )}
      <span>{children}</span>
    </span>
  );
};
