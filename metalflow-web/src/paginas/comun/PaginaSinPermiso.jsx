import { Link } from 'react-router';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';

/** Aviso para una ruta a la que la cuenta no tiene acceso por su rol. */
export default function PaginaSinPermiso() {
    useTituloDocumento('Acceso no permitido');

    return (
        <>
            <h1>Acceso no permitido</h1>
            <p>Su cuenta no dispone del rol necesario para acceder a esta sección.</p>
            <p><Link to="/">Volver al panel principal</Link></p>
        </>
    );
}