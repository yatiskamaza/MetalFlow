/**
 * Conversión entre los valores de la API y su presentación en la interfaz,
 * conforme a las convenciones españolas: coma decimal, punto de millares y
 * fecha en formato día/mes/año.
 */

const NUMERO = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const FECHA = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
const PRECIO = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const FECHA_HORA = new Intl.DateTimeFormat('es-ES', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
});

/** 1250.5 → «1250,5». */
export function formatearNumero(valor) {
    if (valor === null || valor === undefined || valor === '') return '';
    return NUMERO.format(Number(valor));
}

/** Dimensiones de una pieza: «1250 × 600 × 8 mm». */
export function formatearDimensiones({ largoMm, anchoMm, espesorMm }) {
    return `${formatearNumero(largoMm)} × ${formatearNumero(anchoMm)} × ${formatearNumero(espesorMm)} mm`;
}

/**
 * Precio de un anuncio: «1.250,00 €». Un precio de cero corresponde a una
 * cesión gratuita, que la plataforma admite (apartado 5.2.10).
 */
export function formatearPrecio(valor) {
    if (valor === null || valor === undefined) return '';
    return Number(valor) === 0 ? 'Cesión gratuita' : PRECIO.format(Number(valor));
}

/** Fecha ISO → «05/12/2026». */
export function formatearFecha(valor) {
    if (!valor) return '';
    const fecha = new Date(valor);
    return Number.isNaN(fecha.getTime()) ? '' : FECHA.format(fecha);
}

/** Fecha ISO → «05/12/2026, 18:42». */
export function formatearFechaHora(valor) {
    if (!valor) return '';
    const fecha = new Date(valor);
    return Number.isNaN(fecha.getTime()) ? '' : FECHA_HORA.format(fecha);
}

/** Tamaño de archivo en bytes → «1,4 MB» o «850 KB». */
export function formatearTamano(bytes) {
    if (bytes >= 1024 * 1024) return `${NUMERO.format(bytes / (1024 * 1024))} MB`;
    return `${NUMERO.format(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

/**
 * Interpreta un número escrito por el usuario. Admite la coma y el punto como
 * separador decimal, de modo que «1250,5» y «1250.5» son equivalentes, y no
 * admite separador de millares. Un valor como «1.250», escrito con la
 * intención de indicar mil doscientos cincuenta, se interpretaría como uno
 * coma veinticinco; la limitación a dos decimales de los formularios hace que
 * ese caso se rechace en lugar de aceptarse con un valor erróneo.
 *
 * Devuelve el número, o null si el texto no es un número válido.
 */
export function interpretarDecimal(texto) {
    const limpio = String(texto ?? '').trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
    return Number(limpio);
}

/** Número de decimales escritos en un valor ya interpretado como texto. */
export function decimalesDe(texto) {
    const partes = String(texto ?? '').trim().replace(',', '.').split('.');
    return partes.length === 2 ? partes[1].length : 0;
}

/** Valor numérico de la API → texto editable con coma decimal. */
export function aTextoEditable(valor) {
    if (valor === null || valor === undefined) return '';
    return String(valor).replace('.', ',');
}