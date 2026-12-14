import React from 'react';
import styles from './BrandLogo.module.css';

export type BrandLogoSize = 'sm' | 'md' | 'lg';
export type BrandLogoVariant = 'default' | 'inverse';

export interface BrandLogoProps {
  size?: BrandLogoSize;
  showWordmark?: boolean;
  variant?: BrandLogoVariant;
  subtitle?: string;
  className?: string;
}

/**
 * Isotipo SVG propio de Botica la Luz: cruz clínica + destello de luz (KAN-29, DP-2).
 * Con `showWordmark={true}` el `<svg>` es decorativo (`aria-hidden="true"`);
 * con `showWordmark={false}` expone `role="img"` y `aria-label="Botica la Luz"`.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showWordmark = true,
  variant = 'default',
  subtitle,
  className,
}) => {
  const rootClasses = [styles.brand, styles[size], styles[variant], className]
    .filter(Boolean)
    .join(' ');

  const svgAccessibilityProps = showWordmark
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': 'Botica la Luz' };

  return (
    <span className={rootClasses}>
      <svg
        viewBox="0 0 36 36"
        xmlns="http://www.w3.org/2000/svg"
        focusable="false"
        className={styles.icon}
        {...svgAccessibilityProps}
      >
        <rect x="2" y="2" width="32" height="32" rx="9" className={styles.badgeBg} />
        <path
          d="M15 9.5C15 8.67 15.67 8 16.5 8H19.5C20.33 8 21 8.67 21 9.5V15H26.5C27.33 15 28 15.67 28 16.5V19.5C28 20.33 27.33 21 26.5 21H21V26.5C21 27.33 20.33 28 19.5 28H16.5C15.67 28 15 27.33 15 26.5V21H9.5C8.67 21 8 20.33 8 19.5V16.5C8 15.67 8.67 15 9.5 15H15V9.5Z"
          className={styles.crossMark}
        />
        <path
          d="M27.5 6.5L28.7 9.3L31.5 10.5L28.7 11.7L27.5 14.5L26.3 11.7L23.5 10.5L26.3 9.3L27.5 6.5Z"
          className={styles.lightRay}
        />
      </svg>

      {showWordmark && (
        <span className={styles.wordmarkGroup}>
          <span className={styles.wordmark}>Botica la Luz</span>
          {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
        </span>
      )}
    </span>
  );
};
