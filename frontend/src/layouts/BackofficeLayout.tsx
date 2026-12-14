import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  MapPin,
  Menu,
  Package,
  Plus,
  ShieldAlert,
  Store,
  Truck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AlertBanner } from '../components/ui';
import { isReclamosEnabled } from '../config/features';
import { useAuthStore } from '../store/useAuthStore';
import { useAuthHydrating } from './AuthHydrationContext';
import { ShellProvider } from './ShellContext';
import styles from './BackofficeLayout.module.css';

export interface BackofficeLayoutProps {
  children?: React.ReactNode;
}

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

const INVENTARIO_EDIT_RE = /^\/backoffice\/inventario\/[^/]+\/editar$/;

function isOperationalRole(rol: string | undefined): rol is 'admin' | 'supervisor' | 'motorizado' {
  return rol === 'admin' || rol === 'supervisor' || rol === 'motorizado';
}

function isRouteAllowedForRole(rol: string | undefined, pathname: string): boolean {
  if (rol === 'admin') {
    return (
      pathname === '/backoffice/despacho' ||
      pathname === '/backoffice/inventario' ||
      pathname === '/backoffice/inventario/nuevo' ||
      INVENTARIO_EDIT_RE.test(pathname) ||
      pathname === '/backoffice/reclamos' ||
      pathname === '/backoffice/reportes' ||
      pathname === '/salud'
    );
  }
  if (rol === 'supervisor') {
    return pathname === '/backoffice/reportes' || pathname === '/salud';
  }
  if (rol === 'motorizado') {
    return pathname === '/despacho';
  }
  return false;
}

function getMenuItems(rol: 'admin' | 'supervisor' | 'motorizado', reclamosEnabled: boolean): NavItem[] {
  if (rol === 'admin') {
    const items: NavItem[] = [
      { to: '/backoffice/despacho', label: 'Despacho', icon: Truck },
      { to: '/backoffice/inventario', label: 'Inventario', icon: Package },
    ];
    if (reclamosEnabled) {
      items.push({ to: '/backoffice/reclamos', label: 'Reclamos', icon: ShieldAlert });
    }
    items.push(
      { to: '/backoffice/reportes', label: 'Reportes', icon: BarChart3 },
      { to: '/salud', label: 'Estado del sistema', icon: Activity },
      { to: '/', label: 'Ver tienda pública', icon: Store },
    );
    return items;
  }

  if (rol === 'supervisor') {
    return [
      { to: '/backoffice/reportes', label: 'Reportes', icon: BarChart3 },
      { to: '/salud', label: 'Estado del sistema', icon: Activity },
      { to: '/', label: 'Ver tienda pública', icon: Store },
    ];
  }

  return [
    { to: '/despacho', label: 'Hoja de ruta', icon: MapPin },
    { to: '/', label: 'Ver tienda pública', icon: Store },
  ];
}

function getModuleTitle(pathname: string): string {
  if (pathname === '/backoffice/despacho') return 'Despacho';
  if (pathname === '/despacho') return 'Hoja de ruta';
  if (pathname.startsWith('/backoffice/inventario')) return 'Inventario';
  if (pathname === '/backoffice/reclamos') return 'Reclamos';
  if (pathname === '/backoffice/reportes') return 'Reportes';
  if (pathname === '/salud') return 'Estado del sistema';
  return 'Backoffice';
}

function getReturnTarget(rol: string | undefined): { to: string; label: string } {
  if (rol === 'admin' || rol === 'supervisor') {
    return { to: '/backoffice/reportes', label: 'Ir a Reportes' };
  }
  if (rol === 'motorizado') {
    return { to: '/despacho', label: 'Ir a Hoja de ruta' };
  }
  if (rol === 'cliente') {
    return { to: '/catalogo', label: 'Volver al catálogo' };
  }
  return { to: '/login', label: 'Iniciar sesión' };
}

export const BackofficeLayout: React.FC<BackofficeLayoutProps> = ({ children }) => {
  const location = useLocation();
  const usuario = useAuthStore((state) => state.usuario);
  const clearSession = useAuthStore((state) => state.clearSession);
  const hydrating = useAuthHydrating();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const rol = usuario?.rol;
  const pathname = location.pathname;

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
  }, [pathname]);

  if (hydrating) {
    return (
      <div className={styles.standaloneMain}>
        <a href="#main-content" className="sr-only">
          Saltar al contenido principal
        </a>
        <main id="main-content">
          <p role="status">Verificando sesión...</p>
        </main>
      </div>
    );
  }

  // DP-4a: `/salud` en modo standalone sin 403 para guest, cliente y motorizado
  if (pathname === '/salud' && rol !== 'admin' && rol !== 'supervisor') {
    return (
      <div className={styles.standaloneMain}>
        <a href="#main-content" className="sr-only">
          Saltar al contenido principal
        </a>
        <main id="main-content">
          <ShellProvider>{children ?? <Outlet />}</ShellProvider>
        </main>
      </div>
    );
  }

  const allowed = isRouteAllowedForRole(rol, pathname);
  const returnTarget = getReturnTarget(rol);

  // Guest o cliente no ven el menú operativo
  if (!isOperationalRole(rol)) {
    return (
      <div className={styles.standaloneMain}>
        <a href="#main-content" className="sr-only">
          Saltar al contenido principal
        </a>
        <main id="main-content">
          <div className={styles.forbiddenBox}>
            <AlertBanner variant="error" title="403 Acceso restringido">
              No cuentas con permisos suficientes para acceder a este módulo operativo.
            </AlertBanner>
            <Link to={returnTarget.to} className={styles.returnLink}>
              {returnTarget.label}
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const menuItems = getMenuItems(rol, isReclamosEnabled());
  const moduleTitle = getModuleTitle(pathname);

  const handleLogout = () => {
    clearSession();
    setDrawerOpen(false);
  };

  const renderMenuLinks = (onItemClick?: () => void) =>
    menuItems.map((item) => {
      const Icon = item.icon;
      const isActive =
        item.to !== '/' &&
        (pathname === item.to ||
          (item.to === '/backoffice/inventario' && pathname.startsWith('/backoffice/inventario')));
      return (
        <Link
          key={item.to}
          to={item.to}
          onClick={onItemClick}
          className={[styles.navLink, isActive ? styles.navLinkActive : undefined]
            .filter(Boolean)
            .join(' ')}
        >
          <Icon size={18} strokeWidth={1.75} aria-hidden={true} />
          <span>{item.label}</span>
        </Link>
      );
    });

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="sr-only">
        Saltar al contenido principal
      </a>

      <aside className={styles.sidebar}>
        <div className={styles.sidebarBrand}>
          <span className={styles.brandRow}>
            <Plus size={18} strokeWidth={2.2} aria-hidden={true} />
            Botica la Luz
          </span>
          <span className={styles.brandSubtitle}>Backoffice</span>
        </div>

        <nav aria-label="Menú operativo" className={styles.navList}>
          {renderMenuLinks()}
        </nav>
      </aside>

      <div className={styles.contentColumn}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              aria-label="Abrir menú operativo"
              aria-expanded={drawerOpen}
              aria-controls="backoffice-mobile-drawer"
              onClick={() => setDrawerOpen((open) => !open)}
              className={styles.menuButton}
            >
              <Menu size={20} strokeWidth={1.75} aria-hidden={true} />
            </button>
            <p className={styles.moduleTitle}>{moduleTitle}</p>
          </div>

          <div className={styles.topbarRight}>
            <span className={styles.roleBadge}>{rol}</span>
            <span className={styles.userEmail}>{usuario?.email}</span>
            <button
              type="button"
              onClick={handleLogout}
              className={styles.logoutButton}
            >
              Cerrar sesión
            </button>
          </div>
        </header>

        {drawerOpen && (
          <div className={styles.drawerBackdrop}>
            <div
              id="backoffice-mobile-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Menú operativo móvil"
              className={styles.drawer}
            >
              <div className={styles.drawerHeader}>
                <span className={styles.brandRow}>Botica la Luz</span>
                <button
                  type="button"
                  aria-label="Cerrar menú operativo"
                  onClick={() => setDrawerOpen(false)}
                  className={styles.menuButton}
                  style={{ display: 'inline-flex' }}
                >
                  <X size={20} strokeWidth={1.75} aria-hidden={true} />
                </button>
              </div>

              <nav aria-label="Navegación operativa móvil" className={styles.navList}>
                {renderMenuLinks(() => setDrawerOpen(false))}
              </nav>
            </div>
          </div>
        )}

        <main id="main-content" className={styles.main}>
          {allowed ? (
            <ShellProvider>{children ?? <Outlet />}</ShellProvider>
          ) : (
            <div className={styles.forbiddenBox}>
              <AlertBanner variant="error" title="403 Acceso restringido">
                No cuentas con permisos suficientes para acceder a esta vista operativa.
              </AlertBanner>
              <Link to={returnTarget.to} className={styles.returnLink}>
                {returnTarget.label}
              </Link>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default BackofficeLayout;
