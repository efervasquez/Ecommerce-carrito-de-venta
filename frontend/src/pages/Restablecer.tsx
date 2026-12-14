import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertBanner, Button, Card, Input } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError, restablecerContrasena } from '../services/auth';
import styles from './Restablecer.module.css';

export const Restablecer: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enlaceInvalido, setEnlaceInvalido] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMensaje(null);
    setError(null);

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setEnviando(true);
    try {
      const response = await restablecerContrasena(token, password);
      setMensaje(response.message);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setEnlaceInvalido(true);
        setError('El enlace de recuperación es inválido o ha expirado');
      } else {
        setError(err instanceof ApiError ? err.detail : 'Error al restablecer la contraseña.');
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PageMain className={styles.page}>
      {/* Aislamiento estricto HU-02 CA-3: sin <nav> ni enlaces a la tienda */}
      <Card as="section" className={styles.card}>
        <div className={styles.header}>
          <p className={styles.eyebrow}>
            <KeyRound size={16} strokeWidth={1.75} aria-hidden={true} />
            Restablecimiento seguro
          </p>
          <h1 className={styles.title}>Restablecer contraseña</h1>
        </div>

        {enlaceInvalido ? (
          <div className={styles.stateBox}>
            <AlertBanner variant="error">{error}</AlertBanner>
            <p className={styles.helperText}>
              El formulario ha sido bloqueado porque este enlace ya fue utilizado o venció.
            </p>
            <Link to="/recuperar" className={styles.actionLink}>
              Solicitar nuevo enlace
            </Link>
          </div>
        ) : mensaje ? (
          <div className={styles.stateBox}>
            <AlertBanner variant="success">{mensaje}</AlertBanner>
            <Link to="/login" className={styles.actionLink}>
              Ir a iniciar sesión
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form} noValidate>
            <p className={styles.subtitle}>
              Por seguridad, define tu nueva contraseña para continuar.
            </p>

            <div className={styles.passwordRow}>
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                label="Nueva contraseña"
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

            <Button type="submit" disabled={enviando} className={styles.submitButton}>
              Actualizar contraseña
            </Button>
          </form>
        )}
      </Card>
    </PageMain>
  );
};

export default Restablecer;
