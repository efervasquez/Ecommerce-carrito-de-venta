import React from 'react';
import { LeerReceta } from '../components/LeerReceta';
import { PageMain } from '../layouts/ShellContext';
import styles from './OcrReceta.module.css';

export const OcrReceta: React.FC = () => (
  <PageMain className={styles.page}>
    <LeerReceta />
  </PageMain>
);

export default OcrReceta;
