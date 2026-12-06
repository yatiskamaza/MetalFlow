/**
 * Generación y descarga de archivos CSV en el navegador.
 *
 * Los archivos se generan con punto y coma como separador y con la marca de
 * orden de bytes de UTF-8, que es como la hoja de cálculo con configuración
 * regional española los abre directamente en columnas y con los caracteres
 * acentuados correctos. Es, además, uno de los formatos que admite el
 * micro-ETL (apartado 5.3.2), de modo que una plantilla descargada puede
 * rellenarse y cargarse sin conversión alguna.
 */

const SEPARADOR = ';';
const MARCA_UTF8 = '\uFEFF';

/** Entrecomilla un valor si contiene el separador, comillas o saltos de línea. */
function escapar(valor) {
    const texto = valor === null || valor === undefined ? '' : String(valor);
    return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Filas (listas de valores) → contenido CSV. */
export function generarCsv(filas) {
    return MARCA_UTF8 + filas.map((fila) => fila.map(escapar).join(SEPARADOR)).join('\r\n') + '\r\n';
}

/**
 * Entrega un contenido generado en el navegador como archivo descargable, sin
 * intervención del servidor.
 */
export function descargarArchivo(nombre, contenido, tipo = 'text/csv;charset=utf-8') {
    const blob = new Blob([contenido], { type: tipo });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);
}