import { Link } from 'react-router';

/** Cabecera de las páginas públicas: acceso y registro. */
export default function CabeceraPublica() {
    return (
        <header className="cabecera">
            <div className="cabecera__contenido">
                <Link to="/acceso" className="cabecera__marca">MetalFlow</Link>
                <span>Excedentes metálicos entre empresas de proximidad</span>
            </div>
        </header>
    );
}