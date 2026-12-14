import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Lock, Menu, Plus, ShoppingCart, X } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { isReclamosEnabled } from '../config/features';
import { getCart } from '../services/cart';
import { useAuthStore } from '../store/useAuthStore';
import { ShellProvider } from './ShellContext';
import styles from './StorefrontLayout.module.css';

export interface StorefrontLayoutProps {
  mode?: 'standard' | 'focused';
  focused?: boolean;
  children?: React.ReactNode;
}

function getPanelOperativoPath(rol: string): string | null {
  if (rol === 'admin' || rol === 'supervisor') return '/backoffice/reportes';
  if (rol === 'motorizado') return '/despacho';
  return null;
}

export const StorefrontLayout: React.FC<StorefrontLayoutProps> = ({
  mode,
  focused = false,
  children,
}) => {
  const location = useLocation();
  const usuario = useAuthStore((state) => state.usuario);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isFocusedCheckout =
    mode === 'focused' || focused || location.pathname === '/checkout';

  const cartQuery = useQuery({
    queryKey: ['carrito'],
    queryFn: getCart,
    retry: false,
    enabled: !isFocusedCheckout,
  });

  const cartCount = useMemo(() => {
    if (!cartQuery.data) return 0;
    const items = [
      ...(cartQuery.data.items_oferta ?? []),
      ...(cartQuery.data.items_regulares ?? []),
    ];
    return items.reduce((total, item) => total + item.cantidad, 0);
  }, [cartQuery.data]);

  const showReclamos = usuario?.rol === 'cliente' && isReclamosEnabled();
  const panelOperativoPath = usuario ? getPanelOperativoPath(usuario.rol) : null;

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    clearSession();
    setDrawerOpen(false);
  };

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="sr-only">
        Saltar al contenido principal
      </a>

      <header className={styles.header}>
        {isFocusedCheckout ? (
          <div className={styles.headerInner}>
            <span className={styles.brand}>
              <span className={styles.brandMark} aria-hidden="true">
                <Plus size={16} strokeWidth={2.2} aria-hidden={true} />
              </span>
              Botica la Luz
            </span>
            <Link to="/carrito" className={styles.backLink}>
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
              Volver al carrito
            </Link>
            <span className={styles.secureBadge}>
              <Lock size={14} strokeWidth={1.75} aria-hidden={true} />
              Pago seguro Stripe
            </span>
          </div>
        ) : (
          <div className={styles.headerInner}>
            <div className={styles.leftGroup}>
              <button
                type="button"
                aria-label="Abrir menú de navegación"
                aria-expanded={drawerOpen}
                aria-controls="storefront-mobile-drawer"
                onClick={() => setDrawerOpen((open) => !open)}
                className={styles.menuButton}
              >
                <Menu size={20} strokeWidth={1.75} aria-hidden={true} />
              </button>

              <Link to="/" className={styles.brand}>
                <span className={styles.brandMark} aria-hidden="true">
                  <Plus size={16} strokeWidth={2.2} aria-hidden={true} />
                </span>
                Botica la Luz
              </Link>

              <nav aria-label="Navegación principal" className={styles.nav}>
                <Link to="/catalogo" className={styles.navLink}>
                  Catálogo
                </Link>
                <Link to="/receta" className={styles.navLink}>
                  Leer receta
                </Link>
                {showReclamos && (
                  <Link to="/reclamos" className={styles.navLink}>
                    Mis reclamos
                  </Link>
                )}
              </nav>
            </div>

            <div className={styles.actions}>
              <Link to="/carrito" aria-live="polite" className={`${styles.cartLink} tabular-nums`}>
                <ShoppingCart size={18} strokeWidth={1.75} aria-hidden={true} />
                <span>Carrito: {cartCount}</span>
              </Link>

              <div className={styles.accountDesktop}>
                {usuario ? (
                  <>
                    {panelOperativoPath && (
                      <Link to={panelOperativoPath} className={styles.panelLink}>
                        Panel operativo
                      </Link>
                    )}
                    <span className={styles.userEmail}>{usuario.email}</span>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className={styles.logoutButton}
                    >
                      Cerrar sesión
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/login" className={styles.authLink}>
                      Iniciar sesión
                    </Link>
                    <Link to="/registro" className={styles.registerLink}>
                      Registrarme
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {!isFocusedCheckout && drawerOpen && (
        <div className={styles.drawerBackdrop}>
          <div
            id="storefront-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menú de navegación"
            className={styles.drawer}
          >
            <div className={styles.drawerHeader}>
              <span className={styles.brand}>Botica la Luz</span>
              <button
                type="button"
                aria-label="Cerrar menú"
                onClick={() => setDrawerOpen(false)}
                className={styles.menuButton}
                style={{ display: 'inline-flex' }}
              >
                <X size={20} strokeWidth={1.75} aria-hidden={true} />
              </button>
            </div>

            <nav aria-label="Navegación móvil" className={styles.drawerNav}>
              <Link to="/" className={styles.drawerLink} onClick={() => setDrawerOpen(false)}>
                Inicio
              </Link>
              <Link
                to="/catalogo"
                className={styles.drawerLink}
                onClick={() => setDrawerOpen(false)}
              >
                Catálogo
              </Link>
              <Link
                to="/receta"
                className={styles.drawerLink}
                onClick={() => setDrawerOpen(false)}
              >
                Leer receta
              </Link>
              <Link
                to="/carrito"
                className={styles.drawerLink}
                onClick={() => setDrawerOpen(false)}
              >
                Carrito ({cartCount})
              </Link>
              {showReclamos && (
                <Link
                  to="/reclamos"
                  className={styles.drawerLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  Mis reclamos
                </Link>
              )}
            </nav>

            <div className={styles.drawerAccount}>
              {usuario ? (
                <>
                  <span className={styles.userEmail}>{usuario.email}</span>
                  {panelOperativoPath && (
                    <Link
                      to={panelOperativoPath}
                      className={styles.drawerLink}
                      onClick={() => setDrawerOpen(false)}
                    >
                      Panel operativo
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className={styles.logoutButton}
                  >
                    Cerrar sesión
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className={styles.drawerLink}
                    onClick={() => setDrawerOpen(false)}
                  >
                    Iniciar sesión
                  </Link>
                  <Link
                    to="/registro"
                    className={styles.registerLink}
                    onClick={() => setDrawerOpen(false)}
                  >
                    Registrarme
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main id="main-content" className={styles.main}>
        <ShellProvider>{children ?? <Outlet />}</ShellProvider>
      </main>

      <footer className={styles.footer}>
        Botica la Luz · Atención digital 24/7 · Política de privacidad (LPDP) · Solo reposición física
      </footer>
    </div>
  );
};

export default StorefrontLayout;
