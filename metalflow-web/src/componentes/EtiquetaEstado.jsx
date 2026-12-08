/**
 * Estado de un ítem o de una reserva como etiqueta de color. El estado figura
 * siempre como texto, de modo que el color refuerza la información pero no la
 * transmite por sí solo (WCAG 1.4.1).
 *
 * «Vencida» no es un estado de la API: la interfaz lo asigna a la reserva
 * pendiente cuyo plazo ya ha transcurrido y que el proceso periódico aún no
 * ha dado por expirada (apartado 5.5).
 */
const TEXTOS = {
    // Ítems
    Disponible: 'Disponible',
    Reservado: 'Reservado',
    Retirado: 'Retirado',
    // Reservas
    Pendiente: 'Pendiente',
    Confirmada: 'Confirmada',
    Cancelada: 'Cancelada',
    Expirada: 'Expirada',
    Vencida: 'Vencida'
};

export default function EtiquetaEstado({ estado }) {
    const clase = `etiqueta etiqueta--${String(estado).toLowerCase()}`;
    return <span className={clase}>{TEXTOS[estado] ?? estado}</span>;
}