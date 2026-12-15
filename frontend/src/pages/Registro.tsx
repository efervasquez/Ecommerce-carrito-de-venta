import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { AlertBanner, AuthSplitCard, Button, Input } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError, solicitarRegistro } from '../services/auth';
import styles from './Registro.module.css';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ANTI_ENUM_MESSAGE =
  'Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón.';
const LPDP_CONSENT_LABEL =
  'Autorizo a Botica la Luz a usar y gestionar mi información personal (incluyendo su consulta por personal autorizado) conforme a la LPDP.';
const LPDP_REQUIRED_ERROR =
  'Debes aceptar el uso de tu información personal (LPDP) para continuar con el registro.';

const registroSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'El campo email es requerido.')
    .regex(EMAIL_RE, 'Formato de correo electrónico inválido'),
  acepta_tratamiento_datos: z
    .boolean()
    .refine((value) => value === true, { message: LPDP_REQUIRED_ERROR }),
});

export const Registro: React.FC = () => {
  const [email, setEmail] = useState('');
  const [aceptaDatos, setAceptaDatos] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMensaje(null);
    setFieldError(null);
    setConsentError(null);
    setApiError(null);

    const parsed = registroSchema.safeParse({
      email,
      acepta_tratamiento_datos: aceptaDatos,
    });

    if (!parsed.success) {
      const emailIssue = parsed.error.issues.find((issue) => issue.path[0] === 'email');
      if (emailIssue) {
        setFieldError(emailIssue.message);
        return;
      }
      const consentIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === 'acepta_tratamiento_datos',
      );
      if (consentIssue) {
        setConsentError(consentIssue.message);
        return;
      }
      return;
    }

    setEnviando(true);
    try {
      const response = await solicitarRegistro(
        parsed.data.email,
        parsed.data.acepta_tratamiento_datos,
      );
      setMensaje(response?.message || ANTI_ENUM_MESSAGE);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.detail : 'Error al procesar la solicitud.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PageMain className={styles.page}>
      <AuthSplitCard
        brandTitle="Crea tu cuenta en segundos"
        brandDescription="Solo pedimos tu correo electrónico, protegiendo tu privacidad desde el primer paso."
      >
        <div className={styles.header}>
          <p className={styles.eyebrow}>
            <ShieldCheck size={16} strokeWidth={1.75} aria-hidden={true} />
            Registro rápido
          </p>
          <h1 className={styles.title}>Crear cuenta</h1>
          <p className={styles.subtitle}>
            Ingresa solo tu correo electrónico. Te enviaremos un enlace seguro de un solo uso para
            definir tu contraseña.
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
            error={fieldError ?? undefined}
          />

          <div className={styles.consentBlock}>
            <label htmlFor="acepta_tratamiento_datos" className={styles.consentLabel}>
              <input
                id="acepta_tratamiento_datos"
                name="acepta_tratamiento_datos"
                type="checkbox"
                checked={aceptaDatos}
                onChange={(event) => {
                  setAceptaDatos(event.target.checked);
                  if (event.target.checked) {
                    setConsentError(null);
                  }
                }}
                aria-invalid={consentError ? 'true' : undefined}
                aria-describedby={consentError ? 'acepta_tratamiento_datos-error' : undefined}
                className={[
                  styles.consentCheckbox,
                  consentError ? styles.consentCheckboxError : undefined,
                ]
                  .filter(Boolean)
                  .join(' ')}
              />
              <span>{LPDP_CONSENT_LABEL}</span>
            </label>
            {consentError && (
              <p
                id="acepta_tratamiento_datos-error"
                role="alert"
                className={styles.consentError}
              >
                {consentError}
              </p>
            )}
          </div>

          {apiError && <AlertBanner variant="error">{apiError}</AlertBanner>}
          {mensaje && <AlertBanner variant="success">{mensaje}</AlertBanner>}

          <Button type="submit" disabled={enviando} className={styles.submitButton}>
            Registrarme
          </Button>
        </form>

        {/* Bloque de ayuda permanente neutro anti-enumeración (ADR-0017, Hallazgo #4 Opción A) */}
        <div className={styles.helpBox}>
          <p className={styles.helpText}>
            ¿Ya tienes una cuenta en Botica la Luz o necesitas recuperar el acceso?
          </p>
          <div className={styles.helpLinks}>
            <Link to="/login" className={styles.link}>
              Inicia sesión
            </Link>
            <Link to="/recuperar" className={styles.link}>
              Recuperar contraseña
            </Link>
          </div>
        </div>
      </AuthSplitCard>
    </PageMain>
  );
};

export default Registro;
