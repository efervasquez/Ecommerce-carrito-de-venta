import React, { Suspense, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ToastViewport } from './components/ui';
import { AuthHydratingProvider } from './layouts/AuthHydrationContext';
import { AuthIsolatedLayout } from './layouts/AuthIsolatedLayout';
import { BackofficeLayout } from './layouts/BackofficeLayout';
import { StorefrontLayout } from './layouts/StorefrontLayout';
import { Activar } from './pages/Activar';
import { CambiarContrasena } from './pages/CambiarContrasena';
import { Carrito } from './pages/Carrito';
import { Catalogo } from './pages/Catalogo';
import { Checkout } from './pages/Checkout';
import { Confirmacion } from './pages/Confirmacion';
import { DetalleProducto } from './pages/DetalleProducto';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { OcrReceta } from './pages/OcrReceta';
import { ReclamoNuevo } from './pages/ReclamoNuevo';
import { Reclamos } from './pages/Reclamos';
import { Recuperar } from './pages/Recuperar';
import { Registro } from './pages/Registro';
import { Restablecer } from './pages/Restablecer';
import { useAuthStore } from './store/useAuthStore';

// Code-splitting Storefront vs Backoffice/Operación (ADR-0021 §5, RNF-01)
const BackofficeDespacho = React.lazy(() =>
  import('./pages/BackofficeDespacho').then((m) => ({ default: m.BackofficeDespacho })),
);
const BackofficeInventario = React.lazy(() =>
  import('./pages/BackofficeInventario').then((m) => ({ default: m.BackofficeInventario })),
);
const ProductoForm = React.lazy(() =>
  import('./pages/ProductoForm').then((m) => ({ default: m.ProductoForm })),
);
const BackofficeReclamos = React.lazy(() =>
  import('./pages/BackofficeReclamos').then((m) => ({ default: m.BackofficeReclamos })),
);
const BackofficeReportes = React.lazy(() =>
  import('./pages/BackofficeReportes').then((m) => ({ default: m.BackofficeReportes })),
);
const BackofficeUsuarios = React.lazy(() =>
  import('./pages/BackofficeUsuarios').then((m) => ({ default: m.BackofficeUsuarios })),
);
const UsuarioForm = React.lazy(() =>
  import('./pages/UsuarioForm').then((m) => ({ default: m.UsuarioForm })),
);
const UsuarioEditar = React.lazy(() =>
  import('./pages/UsuarioEditar').then((m) => ({ default: m.UsuarioEditar })),
);
const Despacho = React.lazy(() =>
  import('./pages/Despacho').then((m) => ({ default: m.Despacho })),
);
const HealthStatus = React.lazy(() =>
  import('./components/HealthStatus').then((m) => ({ default: m.HealthStatus })),
);

const LazyFallback: React.FC = () => <p role="status">Cargando...</p>;

const withSuspense = (node: React.ReactNode): React.ReactElement => (
  <Suspense fallback={<LazyFallback />}>{node}</Suspense>
);

function needsInitialHydration(): boolean {
  return Boolean(localStorage.getItem('access_token')) && useAuthStore.getState().usuario === null;
}

const PasswordChangeGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const usuario = useAuthStore((state) => state.usuario);

  if (
    usuario?.debe_cambiar_password === true &&
    location.pathname !== '/cambiar-contrasena'
  ) {
    return <Navigate to="/cambiar-contrasena" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const [initialHydrating, setInitialHydrating] = useState<boolean>(needsInitialHydration);
  const storeHydrating = useAuthStore((state) => state.isHydrating);
  const hydrateSession = useAuthStore((state) => state.hydrateSession);

  useEffect(() => {
    if (!needsInitialHydration()) {
      setInitialHydrating(false);
      return;
    }

    let active = true;
    void hydrateSession().finally(() => {
      if (active) {
        setInitialHydrating(false);
      }
    });

    return () => {
      active = false;
    };
  }, [hydrateSession]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthHydratingProvider hydrating={initialHydrating || storeHydrating}>
        <BrowserRouter>
          <PasswordChangeGuard>
            <Routes>
              {/* Storefront estándar + Auth Focus */}
              <Route element={<StorefrontLayout />}>
                <Route path="/" element={<Home />} />
                <Route path="/catalogo" element={<Catalogo />} />
                <Route path="/catalogo/productos/:id" element={<DetalleProducto />} />
                <Route path="/carrito" element={<Carrito />} />
                <Route path="/receta" element={<OcrReceta />} />
                <Route path="/pedidos/:numero" element={<Confirmacion />} />
                <Route path="/reclamos" element={<Reclamos />} />
                <Route path="/reclamos/nuevo" element={<ReclamoNuevo />} />
                <Route path="/registro" element={<Registro />} />
                <Route path="/activar" element={<Activar />} />
                <Route path="/login" element={<Login />} />
                <Route path="/recuperar" element={<Recuperar />} />
              </Route>

              {/* Storefront modo enfocado (/checkout) */}
              <Route element={<StorefrontLayout mode="focused" />}>
                <Route path="/checkout" element={<Checkout />} />
              </Route>

              {/* Auth Aislado estricto (/restablecer y /cambiar-contrasena, sin nav/enlaces tienda) */}
              <Route element={<AuthIsolatedLayout />}>
                <Route path="/restablecer" element={<Restablecer />} />
                <Route path="/cambiar-contrasena" element={<CambiarContrasena />} />
              </Route>

              {/* Backoffice y Operación (RBAC estricto + React.lazy + DA-01 B en /salud) */}
              <Route element={<BackofficeLayout />}>
                <Route path="/backoffice/despacho" element={withSuspense(<BackofficeDespacho />)} />
                <Route path="/despacho" element={withSuspense(<Despacho />)} />
                <Route
                  path="/backoffice/inventario"
                  element={withSuspense(<BackofficeInventario />)}
                />
                <Route
                  path="/backoffice/inventario/nuevo"
                  element={withSuspense(<ProductoForm />)}
                />
                <Route
                  path="/backoffice/inventario/:id/editar"
                  element={withSuspense(<ProductoForm />)}
                />
                <Route
                  path="/backoffice/reclamos"
                  element={withSuspense(<BackofficeReclamos />)}
                />
                <Route
                  path="/backoffice/reportes"
                  element={withSuspense(<BackofficeReportes />)}
                />
                <Route
                  path="/backoffice/usuarios"
                  element={withSuspense(<BackofficeUsuarios />)}
                />
                <Route
                  path="/backoffice/usuarios/nuevo"
                  element={withSuspense(<UsuarioForm />)}
                />
                <Route
                  path="/backoffice/usuarios/:id/editar"
                  element={withSuspense(<UsuarioEditar />)}
                />
                <Route path="/salud" element={withSuspense(<HealthStatus />)} />
              </Route>
            </Routes>
          </PasswordChangeGuard>
          <ToastViewport />
        </BrowserRouter>
      </AuthHydratingProvider>
    </QueryClientProvider>
  );
};

export default App;
