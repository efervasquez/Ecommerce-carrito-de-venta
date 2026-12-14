import React from 'react';
import { LeerReceta } from '../components/LeerReceta';
import { PageMain } from '../layouts/ShellContext';
import styles from './OcrReceta.module.css';

export const OcrReceta: React.FC = () => (
  <PageMain className={styles.page}>
    <header className={styles.header}>
      <p className={styles.eyebrow}>Botica la Luz</p>
      <h1 className={styles.title}>Lectura de receta médica (OCR)</h1>
      <p className={styles.subtitle}>
        Sube tu prescripción en imagen o PDF para detectar los medicamentos disponibles y agregarlos
        a tu carrito.
      </p>
    </header>
    <LeerReceta />
  </PageMain>
);

export default OcrReceta;
