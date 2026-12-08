import { Link } from 'react-router';
import { listarMisReservas } from '../../api/reservas.js';
import ListadoReservas from '../../componentes/ListadoReservas.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';

/**
 * Reservas formalizadas por la empresa compradora (CU-09), con los datos de
 * contacto de cada proveedora y la posibilidad de cancelar las pendientes.
 */
export default function PaginaMisReservas() {
    useTituloDocumento('Mis reservas');

    return (
        <>
            <h1>Mis reservas</h1>
            <p className="texto-suave">
                Material reservado por su empresa. Cada reserva bloquea el material durante 72 horas para
                que pueda acordar la operación con la empresa proveedora.
            </p>

            <ListadoReservas
                perspectiva="compradora"
                consultar={listarMisReservas}
                vacio={
                    <>
                        <h2>Aún no ha reservado material</h2>
                        <p>
                            Encuentre piezas por material y dimensiones en{' '}
                            <Link to="/catalogo">Buscar material</Link> y resérvelas desde su detalle.
                        </p>
                    </>
                }
            />
        </>
    );
}