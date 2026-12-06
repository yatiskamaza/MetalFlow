import { Link } from 'react-router';
import useSesion from '../../autenticacion/useSesion.js';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { seccionesDe } from '../../navegacion.js';

/**
 * Panel principal (CU-02, paso 6): presenta las secciones correspondientes a
 * los roles de la cuenta, agrupadas como en el menú.
 */
export default function PaginaInicio() {
    useTituloDocumento('Panel principal');
    const { sesion, tieneRol } = useSesion();
    const secciones = seccionesDe(tieneRol);

    return (
        <>
            <h1>Hola, {sesion.nombre}</h1>
            <p className="texto-suave">Seleccione la operación que desea realizar.</p>

            {secciones.map((seccion) => (
                <section key={seccion.rol} className="seccion-panel" aria-labelledby={`panel-${seccion.rol}`}>
                    <h2 id={`panel-${seccion.rol}`}>{seccion.titulo}</h2>
                    <div className="rejilla-tarjetas">
                        {seccion.enlaces.map((enlace) => (
                            <article key={enlace.ruta} className="tarjeta">
                                <h3 className="tarjeta__titulo">
                                    <Link to={enlace.ruta}>{enlace.texto}</Link>
                                </h3>
                                <p className="texto-suave">{enlace.descripcion}</p>
                            </article>
                        ))}
                    </div>
                </section>
            ))}
        </>
    );
}