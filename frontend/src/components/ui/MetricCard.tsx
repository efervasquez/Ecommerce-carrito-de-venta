import React from 'react';
import styles from './MetricCard.module.css';

export interface MetricCardProps extends React.HTMLAttributes<HTMLElement> {
  label: string;
  value: React.ReactNode;
  descriptor?: React.ReactNode;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  descriptor,
  className,
  ...props
}) => {
  const classes = [styles.card, className].filter(Boolean).join(' ');
  return (
    <article className={classes} {...props}>
      <p className={styles.label}>{label}</p>
      <p className={`${styles.value} tabular-nums`}>{value}</p>
      {descriptor !== undefined && descriptor !== null && (
        <p className={styles.descriptor}>{descriptor}</p>
      )}
    </article>
  );
};
