import React, { useState } from 'react';
import { Check, Circle, Eye, EyeOff, KeyRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertBanner, AuthSplitCard, Button, Input } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { activarCuenta, ApiError } from '../services/auth';
import styles from './Activar.module.css';

interface PasswordRequirement {
  id: string;
  label: string;
  met: boolean;
}

export const Activar: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tokenInvalido, setTokenInvalido] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const requirements: PasswordRequirement[] = [
    { id: 'min-length', label: 'Al menos 8 caracteres', met: password.length >= 8 },
    { id: 'uppercase', label: 'Al menos una letra mayúscula', met: /[A-Z]/.test(password) },
    { id: 'lowercase', label: 'Al menos una letra minúscula', met: /[a-z]/.test(password) },
    { id: 'number', label: 'Al menos un número', met: /\d/.test(password) },
    {
      id: 'match',
      label: 'Coincidencia con la confirmación',
      met: password.length > 0 && password === confirmPassword,
    },
  ];

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMensaje(null);
    setError(null);
    setTokenInvalido(false);

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setEnviando(true);
    try {
      await activarCuenta(token, password);
      setMensaje('Cuenta activada exitosamente');
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setTokenInvalido(true);
        setError('El enlace de activación es inválido o ha expirado');
      } else if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError('Error al activar la cuenta.');
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PageMain className={styles.page}>
      <AuthSplitCard
        brandTitle="Activa tu cuenta segura"
        brandDescription="Configura una contraseña robusta para proteger tus compras y reservas en Botica la Luz."
      >
        <div className={styles.header}>
          <p className={styles.eyebrow}>
            <KeyRound size={16} strokeWidth={1.75} aria-hidden={true} />
            Seguridad de cuenta
          </p>
          <h1 className={styles.title}>Activar cuenta</h1>
          <p className={styles.subtitle}>
            Define tu contraseña privada para completar el registro en Botica la Luz.
          </p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <div className={styles.passwordRow}>
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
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

          <Input
            id="confirm_password"
            name="confirm_password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            label="Confirmar contraseña"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />

          <ul className={styles.requirements} aria-label="Requisitos de contraseña">
            {requirements.map((req) => (
              <li
                key={req.id}
                data-met={req.met ? 'true' : 'false'}
                className={[styles.requirementItem, req.met ? styles.requirementMet : undefined]
                  .filter(Boolean)
                  .join(' ')}
              >
                {req.met ? (
                  <Check size={16} strokeWidth={2} aria-hidden={true} />
                ) : (
                  <Circle size={16} strokeWidth={1.75} aria-hidden={true} />
                )}
                <span>{req.label}</span>
              </li>
            ))}
          </ul>

          {error && <AlertBanner variant="error">{error}</AlertBanner>}
          {mensaje && <AlertBanner variant="success">{mensaje}</AlertBanner>}

          <Button type="submit" disabled={enviando} className={styles.submitButton}>
            Activar cuenta
          </Button>

          {mensaje && (
            <p className={styles.linkRow}>
              <Link to="/login" className={styles.link}>
                Ir a iniciar sesión
              </Link>
            </p>
          )}

          {tokenInvalido && (
            <p className={styles.linkRow}>
              <Link to="/registro" className={styles.link}>
                Solicitar registro nuevamente
              </Link>
            </p>
          )}
        </form>
      </AuthSplitCard>
    </PageMain>
  );
};

export default Activar;
