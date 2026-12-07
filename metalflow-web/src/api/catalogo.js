import cliente from './cliente.js';

/**
 * Extremos del catálogo (Tabla 19), reservados al rol de comprador. El
 * catálogo excluye el material de la propia empresa y no incorpora dato de
 * contacto alguno hasta que se formaliza una reserva.
 */

/**
 * CU-07: búsqueda paramétrica paginada. Los criterios vacíos no se envían,
 * de modo que la API los trata como ausentes y no como restricciones.
 */
export async function buscarEnCatalogo(criterios) {
    const params = Object.fromEntries(
        Object.entries(criterios).filter(([, valor]) => valor !== null && valor !== undefined && valor !== '')
    );
    const { data } = await cliente.get('/catalogo', { params });
    return data;
}

/** CU-08: detalle de un ítem del catálogo. */
export async function obtenerDetalle(id) {
    const { data } = await cliente.get(`/catalogo/${id}`);
    return data;
}