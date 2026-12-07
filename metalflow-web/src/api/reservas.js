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