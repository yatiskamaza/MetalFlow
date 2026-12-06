import { Link } from 'react-router';
import CabeceraPublica from '../../componentes/CabeceraPublica.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';

/** Página para las rutas que no existen. */
export default function PaginaNoEncontrada() {
    useTituloDocumento('Página no encontrada');

    return (
        <div className="pagina-publica">
            <CabeceraPublica />
            <main id="contenido" className="pagina-publica__contenido pagina-publica__contenido--estrecho">
                <div className="tarjeta">
                    <h1>Página no encontrada</h1>
                    <p>La dirección solicitada no corresponde a ninguna página de MetalFlow.</p>
                    <p><Link to="/">Ir al inicio</Link></p>
                </div>
            </main>
        </div>
    );
}