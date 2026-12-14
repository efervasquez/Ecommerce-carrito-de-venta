import React, { useState } from 'react';
import { ArrowLeft, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertBanner, Button, Card, Input } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError, solicitarRecuperacion } from '../services/auth';
import styles from './Recuperar.module.css';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const Recuperar: React.FC = () => {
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
      const response = await solicitarRecuperacion(emailNormalizado);
      setMensaje(response.message);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.detail : 'Error al procesar la solicitud.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PageMain className={styles.page}>
      <Card as="section" className={styles.card}>
        <div className={styles.header}>
          <p className={styles.eyebrow}>
            <Mail size={16} strokeWidth={1.75} aria-hidden={true} />
            Recuperación segura
          </p>
          <h1 className={styles.title}>Recuperar contraseña</h1>
          <p className={styles.subtitle}>
            Ingresa tu correo registrado y te enviaremos un enlace único para definir una nueva
            contraseña.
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
            Enviar enlace
          </Button>
        </form>

        <div className={styles.footer}>
          <Link to="/login" className={styles.backLink}>
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
            Volver a iniciar sesión
          </Link>
        </div>
      </Card>
    </PageMain>
  );
};

export default Recuperar;
