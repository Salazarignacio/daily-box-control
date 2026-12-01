import { createContext, useContext } from 'react';

// El contexto y el hook van aparte del proveedor (AuthContext.jsx) para que
// ese archivo solo exporte componentes y el recargado en caliente funcione.
export const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);
