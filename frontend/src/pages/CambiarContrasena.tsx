import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { AlertBanner, Button, Card, Input } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError, cambiarContrasenaObligatoria } from '../services/auth';
import { useAuthStore } from '../store/useAuthStore';
import { getDefaultRouteForRole } from './Login';
import styles from './CambiarContrasena.module.css';

const DP2_ERROR =
  'La contraseña debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas y números.';

const cambiarContrasenaSchema = z
  .object({
    password: z
      .string()
      .min(8, DP2_ERROR)
      .refine((v) => /[a-z]/.test(v), { message: DP2_ERROR })
      .refine((v) => /[A-Z]/.test(v), { message: DP2_ERROR })
      .refine((v) => /[0-9]/.test(v), { message: DP2_ERROR }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden.',
    path: ['confirmPassword'],
  });

export const CambiarContrasena: React.FC = () => {
  const navigate = useNavigate();
  const accessToken = useAuthStore((state) => state.accessToken);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const handleLogout = () => {
    clearSession();
    navigate('/login', { replace: true });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);

    const parsed = cambiarContrasenaSchema.safeParse({
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? DP2_ERROR);
      return;
    }

    const token = accessToken || localStorage.getItem('access_token');
    if (!token) {
      clearSession();
      navigate('/login', { replace: true });
      return;
    }

    setEnviando(true);
    try {
      const response = await cambiarContrasenaObligatoria(token, parsed.data.password);
      setSession(response.access_token, response.usuario);
      setStatusMessage('Contraseña actualizada correctamente.');
      navigate(getDefaultRouteForRole(response.usuario.rol), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        navigate('/login', { replace: true });
        return;
      }
      setError(
        err instanceof ApiError ? err.detail : 'Error al actualizar la contraseña.',
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PageMain className={styles.page}>
      <Card as="section" className={styles.card}>
        <div className={styles.header}>
          <p className={styles.eyebrow}>
            <KeyRound size={16} strokeWidth={1.75} aria-hidden={true} />
            Seguridad de cuenta
          </p>
          <h1 className={styles.title}>Cambiar contraseña inicial</h1>
          <p className={styles.subtitle}>
            Por seguridad, debes definir una contraseña propia antes de acceder a tus módulos
            operativos.
          </p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <div className={styles.passwordRow}>
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              label="Nueva contraseña"
              helperText="Mínimo 8 caracteres, una mayúscula, una minúscula y un número. Debe ser distinta a la inicial."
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

          <Input
            id="confirm_password"
            name="confirm_password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            label="Confirmar contraseña"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />

          {error && <AlertBanner variant="error">{error}</AlertBanner>}
          {statusMessage && <AlertBanner variant="success">{statusMessage}</AlertBanner>}

          <Button type="submit" disabled={enviando} className={styles.submitButton}>
            Guardar nueva contraseña
          </Button>

          <Button
            type="button"
            variant="ghost"
            onClick={handleLogout}
            className={styles.logoutButton}
          >
            Cerrar sesión
          </Button>
        </form>
      </Card>
    </PageMain>
  );
};

export default CambiarContrasena;
