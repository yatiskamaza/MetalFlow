import axios from 'axios';
import { leerSesion } from '../autenticacion/almacenSesion.js';

/**
 * Cliente HTTP único de la aplicación.
 *
 * Concentra en un solo punto tres responsabilidades transversales, de modo
 * que ninguna pantalla tenga que resolverlas por su cuenta:
 *
 * 1. Adjuntar el token de la sesión en la cabecera de autorización de cada
 *    petición (CU-02, paso 5).
 * 2. Detectar la caducidad o invalidez del token (respuesta 401 en una
 *    petición autenticada) y cerrar la sesión (CU-02, excepción E3).
 * 3. Traducir las respuestas de error de la API, que siguen el formato de
 *    detalles de problema (apartado 5.2.5), a una estructura homogénea que
 *    las pantallas presentan sin conocer su origen.
 *
 * La ruta base es relativa: en desarrollo la atiende el proxy de Vite y en el
 * despliegue contenedorizado, el proxy inverso de Nginx.
 */
const cliente = axios.create({
    baseURL: '/api/v1',
    headers: { 'Content-Type': 'application/json' },
    timeout: 30000
});

/** Función que el contexto de sesión registra para ser avisado de la caducidad. */
let alCaducarSesion = null;

export function registrarAlCaducarSesion(manejador) {
    alCaducarSesion = manejador;
}

cliente.interceptors.request.use((configuracion) => {
    const sesion = leerSesion();
    if (sesion?.token) {
        configuracion.headers.Authorization = `Bearer ${sesion.token}`;
    }
    return configuracion;
});

cliente.interceptors.response.use(
    (respuesta) => respuesta,
    (error) => {
        // Un 401 en los extremos de autenticación significa credenciales
        // incorrectas y lo trata la pantalla de acceso. En cualquier otro extremo
        // significa que el token ha caducado o no es válido.
        const ruta = error.config?.url ?? '';
        const esAutenticacion = ruta.startsWith('/auth/');

        if (error.response?.status === 401 && !esAutenticacion && alCaducarSesion) {
            alCaducarSesion();
        }

        return Promise.reject(error);
    }
);

export default cliente;

// ---------------------------------------------------------------------------
// Traducción de errores
// ---------------------------------------------------------------------------

const MENSAJES_POR_ESTADO = {
    0: 'No se ha podido conectar con el servidor. Compruebe su conexión e inténtelo de nuevo.',
    401: 'Su sesión ha caducado o no es válida. Inicie sesión de nuevo.',
    403: 'Su cuenta no dispone de permiso para realizar esta operación.',
    404: 'El recurso solicitado no existe.',
    409: 'La operación entra en conflicto con el estado actual de los datos.',
    413: 'El archivo enviado supera el tamaño máximo admitido.',
    500: 'Se ha producido un error al procesar la solicitud.'
};

/**
 * Convierte el nombre de un campo tal como lo devuelve la validación de la
 * API («Nif», «RazonSocial» o «$.nif») en el empleado por los formularios
 * («nif», «razonSocial»).
 */
function normalizarCampo(clave) {
    const ultimo = clave.replace(/^\$\./, '').split('.').pop() ?? clave;
    return ultimo.charAt(0).toLowerCase() + ultimo.slice(1);
}

/**
 * Interpreta un error de una petición y devuelve una estructura homogénea:
 *
 * - estado: código HTTP, o 0 si no hubo respuesta del servidor.
 * - mensaje: texto general destinado al usuario.
 * - errores: mensajes por campo, cuando la API los proporciona.
 * - referencia: identificador de correlación que permite localizar el
 *   detalle en el registro del servidor (apartado 5.2.5).
 */
export function interpretarError(error) {
    const respuesta = error?.response;

    if (!respuesta) {
        return { estado: 0, mensaje: MENSAJES_POR_ESTADO[0], errores: {}, referencia: null };
    }

    const estado = respuesta.status;
    const datos = typeof respuesta.data === 'object' && respuesta.data !== null ? respuesta.data : {};

    const errores = {};
    if (datos.errors && typeof datos.errors === 'object') {
        for (const [clave, mensajes] of Object.entries(datos.errors)) {
            const lista = Array.isArray(mensajes) ? mensajes : [String(mensajes)];
            if (lista.length > 0) errores[normalizarCampo(clave)] = lista[0];
        }
    }

    const generico = MENSAJES_POR_ESTADO[estado] ?? (estado >= 500
        ? MENSAJES_POR_ESTADO[500]
        : 'No se ha podido completar la operación.');

    // Si la respuesta enumera errores por campo, el detalle general es una
    // indicación de que se consulten; se prefiere entonces el título.
    const mensaje = Object.keys(errores).length > 0
        ? (datos.title ?? generico)
        : (datos.detail ?? datos.title ?? generico);

    return {
        estado,
        mensaje,
        errores,
        referencia: estado >= 500 ? (datos.traceId ?? null) : null
    };
}