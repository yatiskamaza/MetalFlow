import cliente from './cliente.js';

/**
 * Extremos de identidad (Tabla 19): registro de empresa (CU-01) y
 * autenticación (CU-02). Son los dos únicos extremos públicos de la API.
 */

/** CU-01. Devuelve la empresa creada y el mensaje de confirmación. */
export async function registrarEmpresa(datos) {
    const { data } = await cliente.post('/auth/registro', datos);
    return data;
}

/** CU-02. Devuelve el token, su expiración, los roles y los datos de la cuenta. */
export async function autenticar(credenciales) {
    const { data } = await cliente.post('/auth/login', credenciales);
    return data;
}