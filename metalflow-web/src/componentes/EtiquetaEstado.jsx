/**
 * Estado de un ítem como etiqueta de color. El estado figura siempre como
 * texto, de modo que el color refuerza la información pero no la transmite por
 * sí solo (WCAG 1.4.1).
 */
const TEXTOS = {
    Disponible: 'Disponible',
    Reservado: 'Reservado',
    Retirado: 'Retirado'
};

export default function EtiquetaEstado({ estado }) {
    const clase = `etiqueta etiqueta--${String(estado).toLowerCase()}`;
    return <span className={clase}>{TEXTOS[estado] ?? estado}</span>;
}