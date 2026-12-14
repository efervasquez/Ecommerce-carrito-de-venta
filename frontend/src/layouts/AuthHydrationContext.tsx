import React, { createContext, useContext } from 'react';

const AuthHydratingContext = createContext(false);

export const AuthHydratingProvider: React.FC<{
  hydrating: boolean;
  children: React.ReactNode;
}> = ({ hydrating, children }) => (
  <AuthHydratingContext.Provider value={hydrating}>
    {children}
  </AuthHydratingContext.Provider>
);

export function useAuthHydrating(): boolean {
  return useContext(AuthHydratingContext);
}
