import React, { createContext, useContext } from 'react';

const InsideShellContext = createContext(false);

export const ShellProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <InsideShellContext.Provider value={true}>{children}</InsideShellContext.Provider>
);

export function useInsideShell(): boolean {
  return useContext(InsideShellContext);
}

export interface PageMainProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
}

/**
 * Conserva el landmark `<main>` cuando una página se monta aislada (p. ej. pruebas
 * unitarias sin App Shell) y usa `<div>` cuando ya reside dentro del `<main id="main-content">`
 * del Shell padre (evita `<main>` anidados — WCAG 2.1 AA, CONTRATO-KAN-19 §7).
 */
export const PageMain: React.FC<PageMainProps> = ({ children, ...props }) => {
  const insideShell = useInsideShell();
  if (insideShell) {
    return <div {...props}>{children}</div>;
  }
  return <main {...props}>{children}</main>;
};
