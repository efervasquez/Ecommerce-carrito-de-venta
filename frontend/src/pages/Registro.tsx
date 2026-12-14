import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertBanner, AuthSplitCard, Button, Input } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError, solicitarRegistro } from '../services/auth';
import styles from './Registro.module.css';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ANTI_ENUM_MESSAGE =
  'Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón.';

export const Registro: React.FC = () => {
  const [email, setEmail] = useState('');
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMensaje(null);
    setFieldError(null);
    setApiError(null);

    const emailNormalizado = email.trim();
    if (!emailNormalizado) {
      setFieldError('El campo email es requerido.');
      return;
    }
    if (!EMAIL_RE.test(emailNormalizado)) {
      setFieldError('Formato de correo electrónico inválido');
      return;
    }

    setEnviando(true);
    try {
      const response = await solicitarRegistro(emailNormalizado);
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
