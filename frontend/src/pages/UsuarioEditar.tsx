import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Mail, ShieldAlert, UserCog } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { AlertBanner, Badge, Button, Card } from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError } from '../services/auth';
import {
  actualizarUsuario,
  enviarRecuperacionContrasena,
  EstadoUsuario,
  getUsuario,
  reenviarActivacion,
  ROLE_LABELS,
  STAFF_ROLES,
  StaffRolCodigo,
  STATE_LABELS,
  UsuarioAdminItem,
} from '../services/usuarios';
import { useAuthStore } from '../store/useAuthStore';
import styles from './UsuarioEditar.module.css';

const staffRolSchema = z.enum(
  ['admin', 'supervisor', 'farmaceutico', 'operador', 'motorizado'],
  { message: 'Selecciona un perfil de staff válido.' },
);

function getStateBadgeVariant(estado: EstadoUsuario): BadgeVariant {
  switch (estado) {
    case 'activo':
      return 'success';
    case 'pendiente_activacion':
      return 'warning';
    case 'suspendido':
      return 'error';
    default:
      return 'neutral';
  }
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export const UsuarioEditar: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const usuarioId = Number(id);
  const currentUser = useAuthStore((state) => state.usuario);

  const [usuario, setUsuario] = useState<UsuarioAdminItem | null>(null);
  const [selectedRol, setSelectedRol] = useState<StaffRolCodigo>('farmaceutico');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [savingRole, setSavingRole] = useState(false);
  const [savingEstado, setSavingEstado] = useState(false);
  const [sendingActivation, setSendingActivation] = useState(false);
  const [sendingRecovery, setSendingRecovery] = useState(false);

  const cargarUsuario = useCallback(async () => {
    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      setLoadError('Usuario no encontrado.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getUsuario(usuarioId);
      setUsuario(data);
      if (data.rol !== 'cliente') {
        setSelectedRol(data.rol);
      }
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.detail : 'No se pudo cargar el usuario.');
    } finally {
      setLoading(false);
    }
  }, [usuarioId]);

  useEffect(() => {
    void cargarUsuario();
  }, [cargarUsuario]);

  const isCliente = usuario?.rol === 'cliente';
  const isSelfAdmin =
    usuario !== null && currentUser?.id === usuario.id && usuario.rol === 'admin';

  const handleGuardarPerfil = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!usuario || isCliente || isSelfAdmin) return;

    setStatusMessage(null);
    setErrorMessage(null);

    const parsed = staffRolSchema.safeParse(selectedRol);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Perfil inválido.');
      return;
    }

    setSavingRole(true);
    try {
      const updated = await actualizarUsuario(usuario.id, { rol: parsed.data });
      setUsuario(updated);
      if (updated.rol !== 'cliente') {
        setSelectedRol(updated.rol);
      }
      setStatusMessage(
        'Perfil actualizado correctamente. Las sesiones previas del usuario fueron revocadas.',
      );
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.detail : 'No se pudo actualizar el perfil.',
      );
    } finally {
      setSavingRole(false);
    }
  };

  const handleCambiarEstado = async (nuevoEstado: 'activo' | 'suspendido') => {
    if (!usuario) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setSavingEstado(true);
    try {
      const updated = await actualizarUsuario(usuario.id, { estado: nuevoEstado });
      setUsuario(updated);
      setStatusMessage(
        nuevoEstado === 'suspendido'
          ? 'Cuenta suspendida correctamente. Sus sesiones activas fueron revocadas.'
          : 'Cuenta reactivada correctamente.',
      );
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.detail : 'No se pudo actualizar el estado de la cuenta.',
      );
    } finally {
      setSavingEstado(false);
    }
  };

  const handleReenviarActivacion = async () => {
    if (!usuario) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setSendingActivation(true);
    try {
      const resp = await reenviarActivacion(usuario.id);
      setStatusMessage(resp.message);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.detail
          : 'No se pudo reenviar el enlace de activación.',
      );
    } finally {
      setSendingActivation(false);
    }
  };

  const handleEnviarRecuperacion = async () => {
    if (!usuario) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setSendingRecovery(true);
    try {
      const resp = await enviarRecuperacionContrasena(usuario.id);
      setStatusMessage(resp.message);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.detail
          : 'No se pudo enviar la recuperación de contraseña.',
      );
    } finally {
      setSendingRecovery(false);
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
            <UserCog size={16} strokeWidth={1.75} aria-hidden={true} />
            Mantenimiento de cuenta
          </p>
          <h1 className={styles.title}>Gestionar usuario</h1>
        </div>

        {loading && <p role="status">Cargando información del usuario...</p>}

        {!loading && loadError && <AlertBanner variant="error">{loadError}</AlertBanner>}

        {!loading && usuario && (
          <>
            <div className={styles.metaGrid}>
              <div>
                <p className={styles.metaLabel}>Correo electrónico</p>
                <p className={styles.metaValue}>{usuario.email}</p>
              </div>
              <div>
                <p className={styles.metaLabel}>Estado actual</p>
                <Badge variant={getStateBadgeVariant(usuario.estado)}>
                  {STATE_LABELS[usuario.estado] ?? usuario.estado}
                </Badge>
              </div>
              <div>
                <p className={styles.metaLabel}>Fecha de creación</p>
                <p className={`${styles.metaValue} tabular-nums`}>
                  {formatDate(usuario.creado_en)}
                </p>
              </div>
            </div>

            {isSelfAdmin && (
              <AlertBanner
                variant="warning"
                role="note"
                title="Protección anti-lockout activa"
              >
                No puedes suspender ni cambiar el rol de tu propia cuenta de administrador.
              </AlertBanner>
            )}

            {statusMessage && <AlertBanner variant="success">{statusMessage}</AlertBanner>}
            {errorMessage && <AlertBanner variant="error">{errorMessage}</AlertBanner>}

            <section className={styles.section} aria-labelledby="perfil-section-title">
              <h2 id="perfil-section-title" className={styles.sectionTitle}>
                Perfil asignado
              </h2>

              {isCliente ? (
                <div className={styles.field}>
                  <label htmlFor="rol" className={styles.label}>
                    Perfil
                  </label>
                  <select id="rol" name="rol" value="cliente" disabled className={styles.select}>
                    <option value="cliente">cliente — Cliente (Externo)</option>
                  </select>
                  <AlertBanner variant="info" role="note">
                    El rol de las cuentas cliente es inmutable y no puede modificarse.
                  </AlertBanner>
                </div>
              ) : (
                <form onSubmit={handleGuardarPerfil} className={styles.inlineForm} noValidate>
                  <div className={styles.field}>
                    <label htmlFor="rol" className={styles.label}>
                      Perfil
                    </label>
                    <select
                      id="rol"
                      name="rol"
                      value={selectedRol}
                      disabled={isSelfAdmin || savingRole}
                      onChange={(event) => setSelectedRol(event.target.value as StaffRolCodigo)}
                      className={styles.select}
                    >
                      {STAFF_ROLES.map((staffRole) => (
                        <option key={staffRole} value={staffRole}>
                          {staffRole} — {ROLE_LABELS[staffRole]}
                        </option>
                      ))}
                    </select>
                    <p className={styles.helper}>
                      Solo perfiles de staff. Cambiar el rol revoca de inmediato las sesiones
                      vigentes.
                    </p>
                  </div>

                  <Button type="submit" disabled={isSelfAdmin || savingRole}>
                    Guardar perfil
                  </Button>
                </form>
              )}
            </section>

            <section className={styles.section} aria-labelledby="estado-section-title">
              <h2 id="estado-section-title" className={styles.sectionTitle}>
                <ShieldAlert size={18} strokeWidth={1.75} aria-hidden={true} />
                Estado de la cuenta (baja lógica)
              </h2>
              <p className={styles.helper}>
                La baja lógica revoca de inmediato el acceso preservando el historial de pedidos,
                despachos y reclamos.
              </p>

              <div className={styles.actionRow}>
                {usuario.estado === 'suspendido' ? (
                  <Button
                    type="button"
                    onClick={() => void handleCambiarEstado('activo')}
                    disabled={savingEstado}
                  >
                    Reactivar cuenta
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="danger-subtle"
                    onClick={() => void handleCambiarEstado('suspendido')}
                    disabled={isSelfAdmin || savingEstado}
                  >
                    Suspender cuenta
                  </Button>
                )}
              </div>
            </section>

            <section className={styles.section} aria-labelledby="soporte-section-title">
              <h2 id="soporte-section-title" className={styles.sectionTitle}>
                <Mail size={18} strokeWidth={1.75} aria-hidden={true} />
                Soporte de credenciales
              </h2>
              <p className={styles.helper}>
                Límite operativo: 15 minutos de espera entre envíos y máximo 3 envíos por cada 24
                horas.
              </p>

              <div className={styles.actionRow}>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={usuario.estado !== 'pendiente_activacion' || sendingActivation}
                  onClick={() => void handleReenviarActivacion()}
                >
                  Reenviar enlace de activación
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={usuario.estado !== 'activo' || sendingRecovery}
                  onClick={() => void handleEnviarRecuperacion()}
                >
                  Enviar recuperación de contraseña
                </Button>
              </div>
            </section>
          </>
        )}
      </Card>
    </PageMain>
  );
};

export default UsuarioEditar;
