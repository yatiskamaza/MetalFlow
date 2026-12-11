import cliente from './cliente.js';

/**
 * Extremos del perfil de la empresa (CU-12, Tabla 19). No reciben
 * identificador: la API identifica la cuenta a partir del token, de modo que
 * cada empresa solo accede a su propio perfil.
 */

/** Datos de la empresa y de su cuenta de acceso. */
export async function obtenerPerfil() {
    const { data } = await cliente.get('/perfil');
    return data;
}

/** Domicilio y contacto comercial. Devuelve el perfil actualizado. */
export async function actualizarEmpresa(datos) {
    const { data } = await cliente.put('/perfil/empresa', datos);
    return data;
}

/**
 * Persona responsable y correo de acceso. El cambio de correo exige la
 * contraseña vigente. Devuelve el perfil actualizado.
 */
export async function actualizarCuenta(datos) {
    const { data } = await cliente.put('/perfil/cuenta', datos);
    return data;
}

/** Sustituye la contraseña, previa confirmación de la vigente. */
export async function cambiarContrasena(datos) {
    await cliente.put('/perfil/contrasena', datos);
}