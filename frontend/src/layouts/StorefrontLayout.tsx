import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Clock,
  Lock,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  X,
} from 'lucide-react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CartDrawer } from '../components/CartDrawer';
import { BrandLogo } from '../components/ui';
import { isReclamosEnabled } from '../config/features';
import { logout } from '../services/auth';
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
  if (rol === 'farmaceutico') return '/backoffice/despacho';
  if (rol === 'operador') return '/backoffice/inventario';
  if (rol === 'motorizado') return '/despacho';
  return null;
}

export const StorefrontLayout: React.FC<StorefrontLayoutProps> = ({
  mode,
  focused = false,
  children,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const usuario = useAuthStore((state) => state.usuario);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState('');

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
    setCartDrawerOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    void logout().catch(() => {});
    clearSession();
    setDrawerOpen(false);
  };

  const handleHeaderSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = headerQuery.trim();
    navigate(trimmed ? `/catalogo?q=${encodeURIComponent(trimmed)}` : '/catalogo');
  };

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="sr-only">
        Saltar al contenido principal
      </a>

      <header className={styles.header}>
        {isFocusedCheckout ? (
          <div className={styles.headerInner}>
            <BrandLogo size="md" />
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
                onClick={() => {
                  setCartDrawerOpen(false);
                  setDrawerOpen((open) => !open);
                }}
                className={styles.menuButton}
              >
                <Menu size={20} strokeWidth={1.75} aria-hidden={true} />
              </button>

              <Link to="/" className={styles.brand}>
                <BrandLogo size="md" />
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

            <form
              role="search"
              aria-label="Buscar en catálogo"
              onSubmit={handleHeaderSearch}
              className={styles.searchForm}
            >
              <input
                type="search"
                aria-label="Buscar en el catálogo"
                placeholder="Buscar medicamentos..."
                value={headerQuery}
                onChange={(event) => setHeaderQuery(event.target.value)}
                className={styles.searchInput}
              />
              <button type="submit" aria-label="Buscar" className={styles.searchButton}>
                <Search size={18} strokeWidth={1.75} aria-hidden={true} />
              </button>
            </form>

            <div className={styles.actions}>
              <Link to="/carrito" aria-live="polite" className={`${styles.cartLink} tabular-nums`}>
                <ShoppingCart size={18} strokeWidth={1.75} aria-hidden={true} />
                <span>Carrito: {cartCount}</span>
              </Link>

              <button
                type="button"
                aria-label="Abrir mini-carrito"
                aria-controls="storefront-cart-drawer"
                aria-expanded={cartDrawerOpen}
                onClick={() => {
                  setDrawerOpen(false);
                  setCartDrawerOpen((open) => !open);
                }}
                className={styles.miniCartButton}
              >
                <ShoppingBag size={18} strokeWidth={1.75} aria-hidden={true} />
              </button>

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
              <BrandLogo size="sm" />
              <button
                type="button"
                aria-label="Cerrar menú"
                onClick={() => setDrawerOpen(false)}
                className={styles.drawerCloseButton}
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

      {!isFocusedCheckout && (
        <CartDrawer
          isOpen={cartDrawerOpen}
          onClose={() => setCartDrawerOpen(false)}
          cart={cartQuery.data}
          isLoading={cartQuery.isLoading}
        />
      )}

      <main id="main-content" className={styles.main}>
        <ShellProvider>{children ?? <Outlet />}</ShellProvider>
      </main>

      <footer className={styles.footer}>
        {isFocusedCheckout ? (
          'Botica la Luz · Atención digital 24/7 · Política de privacidad (LPDP) · Solo reposición física'
        ) : (
          <div className={styles.footerInner}>
            <div className={styles.footerBrandCol}>
              <BrandLogo size="sm" />
              <p className={styles.footerLead}>
                Farmacia digital con despacho por zona, retiro en botica y validación segura de
                recetas médicas.
              </p>
            </div>

            <div className={styles.footerCol}>
              <p className={styles.footerHeading}>Horarios y cobertura</p>
              <ul className={styles.footerList}>
                <li className={styles.footerItem}>
                  <Clock size={15} strokeWidth={1.75} aria-hidden={true} />
                  <span>Atención digital 24/7</span>
                </li>
                <li className={styles.footerItem}>
                  <MapPin size={15} strokeWidth={1.75} aria-hidden={true} />
                  <span>Cobertura por zonas</span>
                </li>
              </ul>
            </div>

            <div className={styles.footerCol}>
              <p className={styles.footerHeading}>Enlaces rápidos</p>
              <ul className={styles.footerList}>
                <li>
                  <Link to="/catalogo" className={styles.footerLink}>
                    Catálogo
                  </Link>
                </li>
                <li>
                  <Link to="/receta" className={styles.footerLink}>
                    Leer receta
                  </Link>
                </li>
                <li>
                  <Link to="/carrito" className={styles.footerLink}>
                    Mi carrito
                  </Link>
                </li>
              </ul>
            </div>

            <div className={styles.footerCol}>
              <p className={styles.footerHeading}>Legal y seguridad</p>
              <ul className={styles.footerList}>
                <li className={styles.footerItem}>
                  <ShieldCheck size={15} strokeWidth={1.75} aria-hidden={true} />
                  <span>Política de privacidad (LPDP)</span>
                </li>
                <li className={styles.footerItem}>
                  <span>Solo reposición física</span>
                </li>
                <li className={styles.footerItem}>
                  <span className={styles.footerStripeBadge}>
                    <Lock size={14} strokeWidth={1.75} aria-hidden={true} />
                    Pago seguro Stripe
                  </span>
                </li>
              </ul>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
};

export default StorefrontLayout;
