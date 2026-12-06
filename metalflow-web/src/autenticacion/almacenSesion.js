/**
 * Custodia del token de la sesión.
 *
 * El token se conserva en memoria y se replica en el almacenamiento de sesión
 * del navegador (sessionStorage), de modo que sobrevive a la recarga de la
 * página pero se descarta al cerrar la pestaña. Se descartó localStorage porque
 * mantendría la sesión abierta entre visitas, y la conservación exclusiva en
 * memoria porque la sesión se perdería con cada recarga. El riesgo que
 * introduce un almacenamiento accesible desde JavaScript es la sustracción del
 * token mediante XSS, que mitiga el escapado por defecto de React (Tabla 23),
 * y su alcance queda acotado por la vigencia del propio token.
 *
 * El acceso al almacenamiento se protege frente a excepciones, que algunos
 * navegadores lanzan en modo privado o con el almacenamiento bloqueado: en tal
 * caso la sesión se mantiene en memoria y la aplicación funciona igualmente,
 * aunque no sobrevive a una recarga.
 */
const CLAVE = 'metalflow.sesion';

let sesionEnMemoria = null;

function estaVigente(sesion) {
    return Boolean(sesion?.token)
        && Boolean(sesion?.expiracion)
        && new Date(sesion.expiracion).getTime() > Date.now();
}

export function leerSesion() {
    if (sesionEnMemoria) {
        if (estaVigente(sesionEnMemoria)) return sesionEnMemoria;
        borrarSesion();
        return null;
    }

    try {
        const texto = window.sessionStorage.getItem(CLAVE);
        if (!texto) return null;

        const sesion = JSON.parse(texto);
        if (!estaVigente(sesion)) {
            borrarSesion();
            return null;
        }

        sesionEnMemoria = sesion;
        return sesion;
    } catch {
        return null;
    }
}

export function guardarSesion(sesion) {
    sesionEnMemoria = sesion;
    try {
        window.sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
    } catch {
        // Sin almacenamiento disponible, la sesión se mantiene solo en memoria.
    }
}

export function borrarSesion() {
    sesionEnMemoria = null;
    try {
        window.sessionStorage.removeItem(CLAVE);
    } catch {
        // Nada que borrar.
    }
}