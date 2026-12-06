import cliente from './cliente.js';

/**
 * Extremos de inventario (Tabla 19), reservados al rol de proveedor. La API
 * comprueba en cada petición que el ítem pertenece a la empresa del usuario.
 */

/** Inventario completo de la empresa, del alta más reciente a la más antigua. */
export async function listarItems() {
    const { data } = await cliente.get('/items');
    return data;
}

export async function obtenerItem(id) {
    const { data } = await cliente.get(`/items/${id}`);
    return data;
}

/** CU-04: alta manual. */
export async function crearItem(datos) {
    const { data } = await cliente.post('/items', datos);
    return data;
}

/** CU-04: modificación. Solo procede sobre un ítem disponible. */
export async function actualizarItem(id, datos) {
    const { data } = await cliente.put(`/items/${id}`, datos);
    return data;
}

/** CU-04: baja lógica. El ítem pasa a «retirado» y sale del catálogo. */
export async function retirarItem(id) {
    await cliente.delete(`/items/${id}`);
}

/** CU-11, FA1: devuelve al catálogo un ítem retirado que no fue transmitido. */
export async function republicarItem(id) {
    const { data } = await cliente.patch(`/items/${id}/republicacion`);
    return data;
}