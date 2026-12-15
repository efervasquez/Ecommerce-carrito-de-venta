import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RotateCcw, Search, Shield } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { AlertBanner, Badge, Button, Card, DataTable } from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { ApiError } from '../services/auth';
import {
  ALL_ROLES,
  EstadoUsuario,
  getPerfiles,
  getUsuarios,
  PerfilPredefinidoItem,
  ROLE_LABELS,
  STATE_LABELS,
  USER_STATES,
  UsuarioAdminItem,
} from '../services/usuarios';
import { useAuthStore } from '../store/useAuthStore';
import styles from './BackofficeUsuarios.module.css';

const PAGE_SIZE = 20;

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
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export const BackofficeUsuarios: React.FC = () => {
  const location = useLocation();
  const currentUser = useAuthStore((state) => state.usuario);
  const initialStatus =
    (location.state as { statusMessage?: string } | null)?.statusMessage ?? null;

  const [perfiles, setPerfiles] = useState<PerfilPredefinidoItem[]>([]);
  const [perfilesError, setPerfilesError] = useState<string | null>(null);

  const [usuarios, setUsuarios] = useState<UsuarioAdminItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(initialStatus);

  const [qInput, setQInput] = useState('');
  const [rolInput, setRolInput] = useState('');
  const [estadoInput, setEstadoInput] = useState('');

  const [appliedFilters, setAppliedFilters] = useState({
    q: '',
    rol: '',
    estado: '',
  });

  const cargarPerfiles = useCallback(async () => {
    try {
      const resp = await getPerfiles();
      setPerfiles(resp.items);
      setPerfilesError(null);
    } catch (err) {
      setPerfilesError(
        err instanceof ApiError ? err.detail : 'No se pudieron cargar los perfiles predefinidos.',
      );
    }
  }, []);

  const cargarUsuarios = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await getUsuarios({
        q: appliedFilters.q || undefined,
        rol: appliedFilters.rol || undefined,
        estado: appliedFilters.estado || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      setUsuarios(resp.items);
      setTotal(resp.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'No se pudieron cargar los usuarios.');
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, offset]);

  useEffect(() => {
    void cargarPerfiles();
  }, [cargarPerfiles]);

  useEffect(() => {
    void cargarUsuarios();
  }, [cargarUsuarios]);

  const handleBuscar = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusMessage(null);
    setOffset(0);
    setAppliedFilters({
      q: qInput.trim(),
      rol: rolInput,
      estado: estadoInput,
    });
  };

  const handleLimpiar = () => {
    setStatusMessage(null);
    setQInput('');
    setRolInput('');
    setEstadoInput('');
    setOffset(0);
    setAppliedFilters({ q: '', rol: '', estado: '' });
  };

  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + usuarios.length, total);

  return (
    <PageMain className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Usuarios y Perfiles</h1>
          <p className={styles.subtitle}>
            Administra cuentas del staff interno y consulta clientes registrados.
          </p>
        </div>
        <Link to="/backoffice/usuarios/nuevo" className={styles.primaryLink}>
          <Plus size={18} strokeWidth={1.75} aria-hidden={true} />
          <span>Nuevo usuario de staff</span>
        </Link>
      </header>

      <Card as="section" aria-labelledby="perfiles-heading" className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 id="perfiles-heading" className={styles.sectionTitle}>
            <Shield size={18} strokeWidth={1.75} aria-hidden={true} />
            Perfiles predefinidos
          </h2>
          <Badge variant="info">Solo lectura · 6 perfiles</Badge>
        </div>
        <p className={styles.sectionNote}>
          Los perfiles del sistema son predefinidos y no admiten creación ni edición dinámica. El
          perfil cliente se crea únicamente por autoregistro (/registro) y es inmutable.
        </p>

        {perfilesError && <AlertBanner variant="error">{perfilesError}</AlertBanner>}

        {perfiles.length > 0 && (
          <div className={styles.perfilesGrid}>
            {perfiles.map((perfil) => (
              <div key={perfil.codigo} className={styles.perfilCard}>
                <div className={styles.perfilHeader}>
                  <span className={styles.perfilName}>{perfil.nombre}</span>
                  <Badge variant={perfil.categoria === 'staff' ? 'info' : 'neutral'}>
                    {perfil.codigo} · {perfil.categoria === 'staff' ? 'Staff' : 'Externo'}
                  </Badge>
                </div>
                <p className={styles.perfilDescription}>{perfil.descripcion}</p>
                <p className={styles.perfilModules}>
                  <strong>Módulos:</strong> {perfil.modulos_habilitados.join(', ')}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card as="section" aria-labelledby="usuarios-heading" className={styles.sectionCard}>
        <h2 id="usuarios-heading" className={styles.sectionTitle}>
          Directorio de usuarios
        </h2>

        <form onSubmit={handleBuscar} className={styles.filtersForm}>
          <div className={styles.filterField}>
            <label htmlFor="usuarios-q" className={styles.label}>
              Buscar por correo electrónico
            </label>
            <input
              id="usuarios-q"
              name="q"
              type="search"
              placeholder="ejemplo@boticalaluz.pe"
              value={qInput}
              onChange={(event) => setQInput(event.target.value)}
              className={styles.input}
            />
          </div>

          <div className={styles.filterField}>
            <label htmlFor="usuarios-rol" className={styles.label}>
              Perfil
            </label>
            <select
              id="usuarios-rol"
              name="rol"
              value={rolInput}
              onChange={(event) => setRolInput(event.target.value)}
              className={styles.select}
            >
              <option value="">Todos los perfiles</option>
              {ALL_ROLES.map((rol) => (
                <option key={rol} value={rol}>
                  {rol} — {ROLE_LABELS[rol]}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.filterField}>
            <label htmlFor="usuarios-estado" className={styles.label}>
              Estado
            </label>
            <select
              id="usuarios-estado"
              name="estado"
              value={estadoInput}
              onChange={(event) => setEstadoInput(event.target.value)}
              className={styles.select}
            >
              <option value="">Todos los estados</option>
              {USER_STATES.map((estado) => (
                <option key={estado} value={estado}>
                  {STATE_LABELS[estado]}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.filterActions}>
            <Button type="submit">
              <Search size={16} strokeWidth={1.75} aria-hidden={true} />
              Buscar
            </Button>
            <Button type="button" variant="secondary" onClick={handleLimpiar}>
              <RotateCcw size={16} strokeWidth={1.75} aria-hidden={true} />
              Limpiar
            </Button>
          </div>
        </form>

        {statusMessage && <AlertBanner variant="success">{statusMessage}</AlertBanner>}

        {error && (
          <div className={styles.errorBox}>
            <AlertBanner variant="error">{error}</AlertBanner>
            <Button type="button" variant="secondary" onClick={() => void cargarUsuarios()}>
              Reintentar
            </Button>
          </div>
        )}

        {loading && <p role="status">Cargando usuarios...</p>}

        {!loading && !error && usuarios.length === 0 && (
          <div className={styles.emptyBox}>
            <p className={styles.emptyText}>
              No se encontraron usuarios con los criterios seleccionados.
            </p>
            <Button type="button" variant="secondary" onClick={handleLimpiar}>
              Limpiar filtros
            </Button>
          </div>
        )}

        {!loading && !error && usuarios.length > 0 && (
          <>
            <p className={`${styles.summaryText} tabular-nums`}>
              Mostrando {rangeStart}–{rangeEnd} de {total} usuarios
            </p>

            <DataTable>
              <thead>
                <tr>
                  <th scope="col">Correo electrónico</th>
                  <th scope="col">Perfil</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Fecha de creación</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className={styles.emailCell}>
                        <span>{item.email}</span>
                        {currentUser?.id === item.id && (
                          <Badge variant="info">Tu cuenta</Badge>
                        )}
                      </div>
                    </td>
                    <td>{item.rol}</td>
                    <td>
                      <Badge variant={getStateBadgeVariant(item.estado)}>
                        {STATE_LABELS[item.estado] ?? item.estado}
                      </Badge>
                    </td>
                    <td className="tabular-nums">{formatDate(item.creado_en)}</td>
                    <td>
                      <Link
                        to={`/backoffice/usuarios/${item.id}/editar`}
                        className={styles.manageLink}
                      >
                        Gestionar
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>

            <div className={styles.pagination}>
              <Button
                type="button"
                variant="secondary"
                disabled={offset === 0}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
              >
                Anterior
              </Button>
              <span className={`${styles.pageInfo} tabular-nums`}>
                Página {currentPage} de {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
              >
                Siguiente
              </Button>
            </div>
          </>
        )}
      </Card>
    </PageMain>
  );
};

export default BackofficeUsuarios;
