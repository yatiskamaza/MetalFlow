import { Link } from 'react-router';
import { listarReservasRecibidas } from '../../api/reservas.js';
import ListadoReservas from '../../componentes/ListadoReservas.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';

/**
 * Reservas formalizadas por otras empresas sobre el material de la
 * proveedora (CU-09), con su confirmación o cancelación.
 */
export default function PaginaReservasRecibidas() {
    useTituloDocumento('Reservas recibidas');

    return (
        <>
            <h1>Reservas recibidas</h1>
            <p className="texto-suave">
                Material de su empresa reservado por otras. Mientras la reserva está pendiente, el
                material no figura en el catálogo y no puede modificarse.
            </p>

            <ListadoReservas
                perspectiva="proveedora"
                consultar={listarReservasRecibidas}
                vacio={
                    <>
                        <h2>Aún no ha recibido reservas</h2>
                        <p>
                            Cuando otra empresa reserve una pieza de su <Link to="/inventario">inventario</Link>,
                            la reserva aparecerá aquí con sus datos de contacto.
                        </p>
                    </>
                }
            />
        </>
    );
}