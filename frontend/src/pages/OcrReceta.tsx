import React from 'react';
import { LeerReceta } from '../components/LeerReceta';
import { PageMain } from '../layouts/ShellContext';

export const OcrReceta: React.FC = () => (
  <PageMain style={{ minHeight: '100vh', background: '#f8fafc', padding: '1rem' }}>
    <LeerReceta />
  </PageMain>
);

export default OcrReceta;
