/**
 * Controles de paginación de un listado obtenido de la API por páginas.
 *
 * Se ofrecen la página anterior y la siguiente con la indicación de la página
 * actual, y no una relación de todas las páginas, porque la búsqueda se
 * concibe para afinarse con los filtros más que para recorrerse entera.
 */
export default function Paginacion({ pagina, totalPaginas, onCambiar, etiqueta = 'Paginación' }) {
    if (totalPaginas <= 1) return null;

    return (
        <nav className="paginacion" aria-label={etiqueta}>
            <button
                type="button"
                className="boton boton--pequeno"
                onClick={() => onCambiar(pagina - 1)}
                disabled={pagina <= 1}
            >
                ← Anterior
            </button>
            <span className="paginacion__estado" aria-current="page">
        Página {pagina} de {totalPaginas}
      </span>
            <button
                type="button"
                className="boton boton--pequeno"
                onClick={() => onCambiar(pagina + 1)}
                disabled={pagina >= totalPaginas}
            >
                Siguiente →
            </button>
        </nav>
    );
}