import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertBanner, AuthSplitCard, Button, Input } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError, login } from '../services/auth';
import { useAuthStore } from '../store/useAuthStore';
import styles from './Login.module.css';

export function getDefaultRouteForRole(rol: string): string {
  switch (rol) {
    case 'admin':
      return '/backoffice/despacho';
    case 'supervisor':
      return '/backoffice/reportes';
    case 'farmaceutico':
      return '/backoffice/despacho';
    case 'operador':
      return '/backoffice/inventario';
    case 'motorizado':
      return '/despacho';
    case 'cliente':
    default:
      return '/catalogo';
  }
}

function getSafeNextPath(nextParam: string | null): string | null {
  if (!nextParam) return null;
  const trimmed = nextParam.trim();
  // Anti Open Redirect: solo rutas internas relativas que inician con un único '/'
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return null;
  }
  if (/[\r\n]/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setSession = useAuthStore((state) => state.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    setEnviando(true);
    try {
      const response = await login(email.trim(), password);
      setSession(response.access_token, response.usuario);
      if (response.usuario.debe_cambiar_password) {
        navigate('/cambiar-contrasena');
        return;
      }
      const safeNext = getSafeNextPath(searchParams.get('next'));
      navigate(safeNext ?? getDefaultRouteForRole(response.usuario.rol));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Error al iniciar sesión.');
      setEnviando(false);
    }
  };

  return (
    <PageMain className={styles.page}>
      <AuthSplitCard
        brandTitle="Bienvenido de vuelta a Botica la Luz"
        brandDescription="Accede de forma segura para continuar tu compra, consultar tu carrito o gestionar tus pedidos."
      >
        <div className={styles.header}>
          <p className={styles.eyebrow}>
            <Lock size={16} strokeWidth={1.75} aria-hidden={true} />
            Acceso seguro
          </p>
          <h1 className={styles.title}>Iniciar sesión</h1>
          <p className={styles.subtitle}>
            Ingresa con tu correo electrónico y contraseña de Botica la Luz.
          </p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            label="Correo electrónico"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />

          <div className={styles.passwordRow}>
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              label="Contraseña"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              wrapperClassName={styles.passwordField}
            />
            <button
              type="button"
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              onClick={() => setShowPassword((prev) => !prev)}
              className={styles.toggleButton}
            >
              {showPassword ? (
                <EyeOff size={18} strokeWidth={1.75} aria-hidden={true} />
              ) : (
                <Eye size={18} strokeWidth={1.75} aria-hidden={true} />
              )}
            </button>
          </div>

          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          <Button type="submit" disabled={enviando} className={styles.submitButton}>
            Iniciar sesión
          </Button>
        </form>

        <div className={styles.links}>
          <Link to="/recuperar" className={styles.link}>
            ¿Olvidaste tu contraseña?
          </Link>

          <p className={styles.registerText}>
            ¿No tienes cuenta?{' '}
            <Link to="/registro" className={styles.link}>
              Regístrate
            </Link>
          </p>
        </div>
      </AuthSplitCard>
    </PageMain>
  );
};

export default Login;
