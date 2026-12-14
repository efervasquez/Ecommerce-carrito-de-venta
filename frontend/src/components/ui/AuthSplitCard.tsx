import React from 'react';
import { Clock, Lock, ShieldCheck, Truck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import styles from './AuthSplitCard.module.css';

export interface AuthSplitCardProps {
  children: React.ReactNode;
  brandTitle?: string;
  brandDescription?: string;
  className?: string;
}

const DEFAULT_BENEFITS = [
  {
    id: 'delivery',
    icon: Truck,
    text: 'Entrega por zona y retiro en botica',
  },
  {
    id: 'reserve',
    icon: Clock,
    text: 'Reserva de stock garantizada por 24 horas',
  },
  {
    id: 'lpdp',
    icon: ShieldCheck,
    text: 'Protección de datos personales conforme a LPDP',
  },
  {
    id: 'stripe',
    icon: Lock,
    text: 'Pagos cifrados y verificados con Stripe',
  },
];

export const AuthSplitCard: React.FC<AuthSplitCardProps> = ({
  children,
  brandTitle = 'Tu farmacia digital de confianza',
  brandDescription = 'Gestiona tus compras, recetas médicas y pedidos con seguridad clínica las 24 horas.',
  className,
}) => {
  const wrapperClasses = [styles.splitCard, className].filter(Boolean).join(' ');

  return (
    <div className={wrapperClasses}>
      <aside
        data-testid="auth-brand-panel"
        aria-label="Beneficios de Botica la Luz"
        className={styles.brandPanel}
      >
        <div className={styles.brandTop}>
          <BrandLogo variant="inverse" size="md" />
          <p className={styles.brandTitle}>{brandTitle}</p>
          <p className={styles.brandDescription}>{brandDescription}</p>
        </div>

        <ul className={styles.benefitsList}>
          {DEFAULT_BENEFITS.map(({ id, icon: Icon, text }) => (
            <li key={id} className={styles.benefitItem}>
              <span className={styles.benefitIcon}>
                <Icon size={18} strokeWidth={1.75} aria-hidden={true} />
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ul>

        <p className={styles.brandFootnote}>Atención digital 24/7 · Política de privacidad (LPDP)</p>
      </aside>

      <section className={styles.formPanel}>{children}</section>
    </div>
  );
};
