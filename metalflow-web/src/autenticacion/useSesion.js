import { useContext } from 'react';
import { ContextoSesion } from './contextoSesion.js';

/**
 * Acceso al estado de la sesión desde cualquier componente: la sesión, sus
 * roles y las operaciones de inicio y cierre.
 */
export default function useSesion() {
    const contexto = useContext(ContextoSesion);
    if (!contexto) {
        throw new Error('useSesion debe emplearse dentro de ProveedorSesion.');
    }
    return contexto;
}