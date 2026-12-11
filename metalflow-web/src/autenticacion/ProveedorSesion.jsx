import { useCallback, useEffect, useMemo, useState } from 'react';
import { registrarAlCaducarSesion } from '../api/cliente.js';
import { borrarSesion, guardarSesion, leerSesion } from './almacenSesion.js';
import { ContextoSesion } from './contextoSesion.js';

/** Plazo máximo admitido por setTimeout (unos 24,8 días). */
const ESPERA_MAXIMA_MS = 2 ** 31 - 1;

/**
 * Estado de la sesión del usuario, compartido por toda la aplicación.
 *
 * La sesión se compone a partir de la respuesta de autenticación de la API
 * (CU-02): el token, su expiración, los roles y los datos de la cuenta. La
 * interfaz no decodifica el token: emplea los datos que la propia respuesta
 * incorpora, y la autorización efectiva la sigue resolviendo la API.
 *
 * La sesión se cierra por tres vías: a petición del usuario, al alcanzarse la
 * expiración del token y cuando la API rechaza una petición por token no
 * válido. En los dos últimos casos se anota el motivo para que la pantalla de
 * acceso lo comunique (CU-02, excepción E3).
 *
 * El contexto y el hook que lo consume se definen en archivos propios, de
 * modo que este exporte únicamente el componente, como exige la recarga en
 * caliente de Vite durante el desarrollo.
 */
export default function ProveedorSesion({ children }) {
    const [sesion, setSesion] = useState(() => leerSesion());
    const [motivoCierre, setMotivoCierre] = useState(null);

    const cerrarSesion = useCallback((motivo = null) => {
        borrarSesion();
        setSesion(null);
        setMotivoCierre(motivo);
    }, []);

    const iniciarSesion = useCallback((respuesta) => {
        const nueva = {
            token: respuesta.token,
            expiracion: respuesta.expiracion,
            nombre: respuesta.nombre,
            razonSocialEmpresa: respuesta.razonSocialEmpresa ?? null,
            empresaVerificada: Boolean(respuesta.empresaVerificada),
            roles: Array.isArray(respuesta.roles) ? respuesta.roles : []
        };
        guardarSesion(nueva);
        setSesion(nueva);
        setMotivoCierre(null);
    }, []);

    // Actualiza datos de presentación de la sesión, como el nombre de la
    // persona responsable tras modificarlo en el perfil (CU-12). El token y los
    // roles no cambian.
    const actualizarSesion = useCallback((cambios) => {
        setSesion((actual) => {
            if (!actual) return actual;
            const nueva = { ...actual, ...cambios };
            guardarSesion(nueva);
            return nueva;
        });
    }, []);

    // La API avisa a través del cliente HTTP cuando rechaza el token.
    useEffect(() => {
        registrarAlCaducarSesion(() => cerrarSesion('caducada'));
        return () => registrarAlCaducarSesion(null);
    }, [cerrarSesion]);

    // Cierre automático al alcanzarse la expiración del token.
    useEffect(() => {
        if (!sesion) return undefined;

        // Una sesión ya vencida se cierra en el siguiente ciclo (plazo 0), y no
        // dentro del propio efecto, para no encadenar renderizados.
        const restante = new Date(sesion.expiracion).getTime() - Date.now();
        const temporizador = setTimeout(
            () => cerrarSesion('caducada'),
            Math.min(Math.max(restante, 0), ESPERA_MAXIMA_MS)
        );
        return () => clearTimeout(temporizador);
    }, [sesion, cerrarSesion]);

    const valor = useMemo(() => ({
        sesion,
        autenticado: sesion !== null,
        motivoCierre,
        tieneRol: (rol) => Boolean(sesion?.roles?.includes(rol)),
        iniciarSesion,
        actualizarSesion,
        cerrarSesion,
        descartarMotivoCierre: () => setMotivoCierre(null)
    }), [sesion, motivoCierre, iniciarSesion, actualizarSesion, cerrarSesion]);

    return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}