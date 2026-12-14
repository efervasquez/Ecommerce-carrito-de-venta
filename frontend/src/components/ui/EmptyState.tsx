import React from 'react';
import { PackageOpen } from 'lucide-react';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  role?: 'status';
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  role,
  className,
}) => {
  const classes = [styles.emptyState, className].filter(Boolean).join(' ');

  return (
    <section data-testid="empty-state" role={role} className={classes}>
      <div className={styles.iconCircle} aria-hidden={true}>
        {icon ?? <PackageOpen size={32} strokeWidth={1.75} aria-hidden={true} />}
      </div>
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </section>
  );
};

export default EmptyState;
