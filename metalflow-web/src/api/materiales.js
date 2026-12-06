import cliente from './cliente.js';

/**
 * Catálogo normalizado de aleaciones (RD-03). La designación de un ítem se
 * elige de esta lista y nunca se escribe como texto libre.
 */
export async function listarMateriales() {
    const { data } = await cliente.get('/materiales');
    return data;
}