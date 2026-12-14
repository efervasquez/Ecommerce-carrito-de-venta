import React from 'react';
import { Outlet } from 'react-router-dom';
import { BrandLogo } from '../components/ui';
import { ShellProvider } from './ShellContext';
import styles from './AuthIsolatedLayout.module.css';

export interface AuthIsolatedLayoutProps {
  children?: React.ReactNode;
}

/**
 * Modo Auth Aislado exclusivo para `/restablecer` (HU-02 CA-3, CONTRATO-KAN-19 §4).
 * No renderiza `<nav>` ni enlaces hacia la tienda en la cabecera.
 */
export const AuthIsolatedLayout: React.FC<AuthIsolatedLayoutProps> = ({ children }) => (
  <div className={styles.shell}>
    <a href="#main-content" className="sr-only">
      Saltar al contenido principal
    </a>

    <header className={styles.header}>
      <BrandLogo size="md" />
    </header>

    <main id="main-content" className={styles.main}>
      <ShellProvider>{children ?? <Outlet />}</ShellProvider>
    </main>
  </div>
);

export default AuthIsolatedLayout;
