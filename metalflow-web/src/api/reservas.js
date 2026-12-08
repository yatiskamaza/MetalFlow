import cliente from './cliente.js';

/**
 * Extremos de reservas (Tabla 19). La formalización corresponde a la empresa
 * compradora; la consulta de las reservas recibidas y su confirmación, a la
 * proveedora; la cancelación, a cualquiera de las dos partes.
 */

/**
 * CU-09: formaliza la reserva de un ítem. La respuesta incorpora los datos de
 * contacto de ambas partes, que son el objeto de la operación (RD-06).
 */
export async function reservar(itemId) {
    const { data } = await cliente.post('/reservas', { itemId });
    return data;
}

/** Reservas formalizadas por la empresa compradora, de la más reciente a la más antigua. */
export async function listarMisReservas() {
    const { data } = await cliente.get('/reservas');
    return data;
}

/** Reservas recibidas sobre el material de la empresa proveedora. */
export async function listarReservasRecibidas() {
    const { data } = await cliente.get('/reservas/recibidas');
    return data;
}

/**
 * CU-09, FA1: cancela una reserva pendiente. Corresponde a cualquiera de las
 * dos partes y devuelve el material al catálogo.
 */
export async function cancelarReserva(id) {
    const { data } = await cliente.patch(`/reservas/${id}/cancelacion`);
    return data;
}

/**
 * CU-09, FA2: deja constancia de que la operación se perfeccionó entre las
 * partes. Corresponde a la empresa proveedora y retira el material del
 * catálogo por haber sido transmitido.
 */
export async function confirmarReserva(id) {
    const { data } = await cliente.patch(`/reservas/${id}/confirmacion`);
    return data;
}