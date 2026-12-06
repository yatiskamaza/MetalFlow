import { createContext } from 'react';

/**
 * Contexto que comparte el estado de la sesión. Lo provee ProveedorSesion y
 * lo consumen las páginas mediante el hook useSesion.
 */
export const ContextoSesion = createContext(null);