import React from 'react';
import { LogIn, LogOut, ShieldCheck, ShoppingBag, ShoppingCart, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { useAuthStore } from '../store/useAuthStore';
import styles from './Home.module.css';

export const Home: React.FC = () => {
  const usuario = useAuthStore((state) => state.usuario);
  const clearSession = useAuthStore((state) => state.clearSession);

  return (
    <PageMain className={styles.page}>
      <Card as="section" className={styles.heroCard}>
        <div className={styles.header}>
          <p className={styles.eyebrow}>
            <ShieldCheck size={16} strokeWidth={1.75} aria-hidden={true} />
            Farmacia digital 24/7
          </p>
          <h1 className={styles.title}>Botica la Luz</h1>
          <p className={styles.subtitle}>
            Atención farmacéutica segura con entrega a domicilio y retiro en botica.
          </p>
        </div>

        {usuario ? (
          <div className={styles.sessionBox}>
            <p className={styles.sessionText}>Sesión iniciada como {usuario.email}</p>
            <Button variant="danger-subtle" onClick={clearSession}>
              <LogOut size={16} strokeWidth={1.75} aria-hidden={true} />
              Cerrar sesión
            </Button>
          </div>
        ) : (
          <div className={styles.authActions}>
            <Link to="/login" className={styles.primaryLink}>
              <LogIn size={18} strokeWidth={1.75} aria-hidden={true} />
              Iniciar sesión
            </Link>
            <Link to="/registro" className={styles.secondaryLink}>
              <UserPlus size={18} strokeWidth={1.75} aria-hidden={true} />
              Registrarme
            </Link>
          </div>
        )}

        <div className={styles.quickLinks}>
          <Link to="/catalogo" className={styles.quickLink}>
            <ShoppingBag size={16} strokeWidth={1.75} aria-hidden={true} />
            Explorar catálogo
          </Link>
          <Link to="/carrito" className={styles.quickLink}>
            <ShoppingCart size={16} strokeWidth={1.75} aria-hidden={true} />
            Ver carrito
          </Link>
        </div>
      </Card>
    </PageMain>
  );
};

export default Home;
