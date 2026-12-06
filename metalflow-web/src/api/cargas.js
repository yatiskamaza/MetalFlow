import cliente from './cliente.js';

/**
 * Extremos de carga masiva (Tabla 19), reservados al rol de proveedor.
 */

/**
 * Plazo de espera de la carga. Supera el general del cliente porque el
 * archivo se procesa de forma síncrona y la respuesta llega cuando la carga ha
 * concluido (apartado 4.4.4).
 */
const ESPERA_CARGA_MS = 120000;

/**
 * CU-03: envía el archivo y devuelve el informe de la carga.
 *
 * La cabecera multipart/form-data se declara expresamente porque el cliente
 * fija JSON por defecto, y con ella Axios serializaría el formulario como JSON
 * en lugar de enviarlo como archivo. El navegador completa la cabecera con el
 * delimitador de las partes.
 */
export async function cargarArchivo(archivo, alProgresar) {
    const formulario = new FormData();
    formulario.append('archivo', archivo);

    const { data } = await cliente.post('/cargas', formulario, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: ESPERA_CARGA_MS,
        onUploadProgress: (evento) => {
            if (alProgresar && evento.total) alProgresar(Math.round((evento.loaded / evento.total) * 100));
        }
    });
    return data;
}

/** CU-05: historial de cargas de la empresa, de la más reciente a la más antigua. */
export async function listarCargas() {
    const { data } = await cliente.get('/cargas');
    return data;
}

/** CU-05: informe de una carga propia, con el detalle de sus incidencias. */
export async function obtenerInforme(id) {
    const { data } = await cliente.get(`/cargas/${id}`);
    return data;
}