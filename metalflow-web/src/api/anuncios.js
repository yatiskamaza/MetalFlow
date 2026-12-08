import cliente from './cliente.js';

/**
 * Extremos de anuncios (Tabla 19), reservados al rol de proveedor. La API
 * comprueba en cada petición que el material anunciado pertenece a la empresa
 * del usuario.
 *
 * Las empresas compradoras no consultan estos extremos: la información
 * comercial les llega incorporada a los resultados del catálogo (apartado 5.4).
 */

/** Anuncios de la empresa: primero los publicados y, dentro de cada grupo, los más recientes. */
export async function listarAnuncios() {
    const { data } = await cliente.get('/anuncios');
    return data;
}

/** CU-06: publica un anuncio sobre un ítem propio, disponible y sin anuncio. */
export async function publicarAnuncio(datos) {
    const { data } = await cliente.post('/anuncios', datos);
    return data;
}

/**
 * CU-06, FA1: modifica la información comercial y, si el anuncio estaba
 * retirado, lo publica de nuevo.
 */
export async function actualizarAnuncio(id, datos) {
    const { data } = await cliente.put(`/anuncios/${id}`, datos);
    return data;
}

/** CU-06, FA2: retira el anuncio del catálogo sin eliminarlo ni alterar el material. */
export async function retirarAnuncio(id) {
    await cliente.delete(`/anuncios/${id}`);
}