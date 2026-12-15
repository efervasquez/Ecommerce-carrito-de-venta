import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { AlertBanner, Button, Card, Input } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError } from '../services/auth';
import {
  crearUsuarioStaff,
  ROLE_LABELS,
  STAFF_ROLES,
  StaffRolCodigo,
} from '../services/usuarios';
import styles from './UsuarioForm.module.css';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DP2_ERROR =
  'La contraseña debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas y números.';

const crearStaffSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'El campo email es requerido.')
    .regex(EMAIL_RE, 'Formato de correo electrónico inválido'),
  rol: z.enum(['admin', 'supervisor', 'farmaceutico', 'operador', 'motorizado'], {
    message: 'Selecciona un perfil de staff válido.',
  }),
  password_inicial: z
    .string()
    .min(8, DP2_ERROR)
    .refine((v) => /[a-z]/.test(v), { message: DP2_ERROR })
    .refine((v) => /[A-Z]/.test(v), { message: DP2_ERROR })
    .refine((v) => /[0-9]/.test(v), { message: DP2_ERROR }),
});

export const UsuarioForm: React.FC = () => {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<StaffRolCodigo>('farmaceutico');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [rolError, setRolError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEmailError(null);
    setRolError(null);
    setPasswordError(null);
    setApiError(null);
    setStatusMessage(null);

    const parsed = crearStaffSchema.safeParse({
      email,
      rol,
      password_inicial: password,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'email' && !emailError) setEmailError(issue.message);
        if (key === 'rol' && !rolError) setRolError(issue.message);
        if (key === 'password_inicial' && !passwordError) setPasswordError(issue.message);
      }
      return;
    }

    setEnviando(true);
    try {
      await crearUsuarioStaff(parsed.data);
      const okMsg = 'Usuario de staff creado correctamente.';
      setStatusMessage(okMsg);
      navigate('/backoffice/usuarios', {
        state: { statusMessage: okMsg },
      });
    } catch (err) {
      setApiError(
        err instanceof ApiError ? err.detail : 'No se pudo crear el usuario de staff.',
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PageMain className={styles.page}>
      <Card as="section" className={styles.card}>
        <Link to="/backoffice/usuarios" className={styles.backLink}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
          Volver a Usuarios y Perfiles
        </Link>

        <div className={styles.header}>
          <p className={styles.eyebrow}>
            <UserPlus size={16} strokeWidth={1.75} aria-hidden={true} />
            Alta administrativa
          </p>
          <h1 className={styles.title}>Nuevo usuario de staff</h1>
          <p className={styles.subtitle}>
            Crea una cuenta interna asignando su perfil operativo y una contraseña inicial. El
            usuario deberá cambiarla en su primer inicio de sesión.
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
            error={emailError ?? undefined}
          />

          <div className={styles.field}>
            <label htmlFor="rol" className={styles.label}>
              Perfil
            </label>
            <select
              id="rol"
              name="rol"
              value={rol}
              onChange={(event) => setRol(event.target.value as StaffRolCodigo)}
              aria-invalid={rolError ? 'true' : undefined}
              aria-describedby={rolError ? 'rol-error' : 'rol-helper'}
              className={[styles.select, rolError ? styles.selectError : undefined]
                .filter(Boolean)
                .join(' ')}
            >
              {STAFF_ROLES.map((staffRole) => (
                <option key={staffRole} value={staffRole}>
                  {staffRole} — {ROLE_LABELS[staffRole]}
                </option>
              ))}
            </select>
            <p id="rol-helper" className={styles.helper}>
              Solo perfiles de staff. Los clientes se registran por cuenta propia en /registro.
            </p>
            {rolError && (
              <p id="rol-error" role="alert" className={styles.fieldError}>
                {rolError}
              </p>
            )}
          </div>

          <div className={styles.passwordRow}>
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              label="Contraseña inicial"
              helperText="Mínimo 8 caracteres, una mayúscula, una minúscula y un número (política DP-2)."
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={passwordError ?? undefined}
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

          {apiError && <AlertBanner variant="error">{apiError}</AlertBanner>}
          {statusMessage && <AlertBanner variant="success">{statusMessage}</AlertBanner>}

          <div className={styles.actions}>
            <Link to="/backoffice/usuarios" className={styles.cancelLink}>
              Cancelar
            </Link>
            <Button type="submit" disabled={enviando}>
              Crear usuario de staff
            </Button>
          </div>
        </form>
      </Card>
    </PageMain>
  );
};

export default UsuarioForm;
