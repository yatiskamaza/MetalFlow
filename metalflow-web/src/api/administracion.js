import cliente from './cliente.js';

/**
 * Extremos de administración (Tabla 19), reservados al rol de administrador.
 * No comprueban pertenencia alguna: la legitimación del administrador deriva
 * exclusivamente del rol (apartado 4.7).
 */

/** Empresas registradas: primero las pendientes de verificación y, dentro de cada grupo, por antigüedad. */
export async function listarEmpresas() {
    const { data } = await cliente.get('/empresas');
    return data;
}

/** CU-10: habilita a la empresa para operar una vez contrastada su condición profesional (RD-02). */
export async function verificarEmpresa(id) {
    const { data } = await cliente.patch(`/empresas/${id}/verificacion`);
    return data;
}

/** CU-11: cuentas de acceso, con su empresa y sus roles. */
export async function listarCuentas() {
    const { data } = await cliente.get('/usuarios');
    return data;
}

/**
 * CU-11: inhabilita o rehabilita una cuenta. La respuesta informa del alcance
 * de la operación sobre el material y las reservas de la empresa.
 */
export async function cambiarEstadoCuenta(id, activo) {
    const { data } = await cliente.patch(`/usuarios/${id}/estado`, { activo });
    return data;
}

/** CU-11: totalidad de las reservas, sin los datos de contacto de las partes. */
export async function listarReservasSupervision() {
    const { data } = await cliente.get('/supervision/reservas');
    return data;
}

/**
 * CU-11, FA2: anuncios publicados, con el contenido redactado por cada empresa,
 * para su revisión.
 */
export async function listarAnunciosSupervision() {
    const { data } = await cliente.get('/supervision/anuncios');
    return data;
}

/**
 * CU-11, FA2: retira del catálogo un anuncio de contenido inadecuado. El
 * material sigue figurando en el catálogo, sin información comercial.
 */
export async function retirarAnuncioModeracion(id) {
    await cliente.patch(`/supervision/anuncios/${id}/retirada`);
}