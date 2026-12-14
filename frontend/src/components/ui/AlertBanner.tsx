import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, type LucideIcon } from 'lucide-react';
import styles from './AlertBanner.module.css';

export type AlertBannerVariant = 'success' | 'error' | 'warning' | 'info';

export interface AlertBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  variant: AlertBannerVariant;
  title?: string;
  children: React.ReactNode;
}

const ICONS: Record<AlertBannerVariant, LucideIcon> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

export const AlertBanner: React.FC<AlertBannerProps> = ({
  variant,
  title,
  role,
  className,
  children,
  ...props
}) => {
  const Icon = ICONS[variant];
  const resolvedRole = role ?? (variant === 'error' ? 'alert' : 'status');
  const classes = [styles.banner, styles[variant], className].filter(Boolean).join(' ');

  return (
    <div role={resolvedRole} className={classes} {...props}>
      <Icon size={18} strokeWidth={1.75} aria-hidden={true} className={styles.icon} />
      <div className={styles.content}>
        {title && <p className={styles.title}>{title}</p>}
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
};
