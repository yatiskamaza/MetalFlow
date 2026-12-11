import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import useSesion from '../autenticacion/useSesion.js';
import { seccionesDe } from '../navegacion.js';

/**
 * Estructura común de las páginas de la sesión autenticada: cabecera con la
 * identificación de la cuenta, menú construido a partir de los roles y
 * contenido de la página.
 *
 * El acceso al perfil de la empresa (CU-12) se sitúa en la cabecera, junto a
 * la identificación de la cuenta, y no en el menú: no pertenece a ninguno de
 * los dos roles comerciales, sino a la empresa como tal.
 *
 * Al cambiar de página, el foco se traslada al contenido principal, de modo
 * que el usuario de lector de pantalla no tenga que recorrer de nuevo la
 * cabecera y el menú para conocer la página a la que ha llegado.
 */
export default function Plantilla() {
    const { sesion, tieneRol, cerrarSesion } = useSesion();
    const ubicacion = useLocation();
    const principal = useRef(null);
    const primeraCarga = useRef(true);

    useEffect(() => {
        if (primeraCarga.current) {
            primeraCarga.current = false;
            return;
        }
        principal.current?.focus();
    }, [ubicacion.pathname]);

    const secciones = seccionesDe(tieneRol);
    const esCuentaDeEmpresa = sesion.razonSocialEmpresa !== null;

    return (
        <>
            <a className="salto-contenido" href="#contenido">Ir al contenido principal</a>

            <header className="cabecera">
                <div className="cabecera__contenido">
                    <Link to="/" className="cabecera__marca">MetalFlow</Link>
                    <div className="cabecera__usuario">
            <span>
              <span className="cabecera__empresa">
                {esCuentaDeEmpresa ? sesion.razonSocialEmpresa : 'Administración de la plataforma'}
              </span>
              <span className="solo-lector">, sesión iniciada por </span>
              <span aria-hidden="true"> · </span>
                {sesion.nombre}
            </span>
                        {esCuentaDeEmpresa && (
                            <Link to="/perfil" className="boton boton--claro">Mi empresa</Link>
                        )}
                        <button type="button" className="boton boton--claro" onClick={() => cerrarSesion()}>
                            Cerrar sesión
                        </button>
                    </div>
                </div>
            </header>

            <nav className="navegacion" aria-label="Menú principal">
                <ul className="navegacion__lista">
                    {secciones.map((seccion) => (
                        <li key={seccion.rol} className="navegacion__grupo">
                            <span className="navegacion__titulo" id={`menu-${seccion.rol}`}>{seccion.titulo}</span>
                            <ul className="navegacion__enlaces" aria-labelledby={`menu-${seccion.rol}`}>
                                {seccion.enlaces.map((enlace) => (
                                    <li key={enlace.ruta}>
                                        <NavLink to={enlace.ruta} className="navegacion__enlace">{enlace.texto}</NavLink>
                                    </li>
                                ))}
                            </ul>
                        </li>
                    ))}
                </ul>
            </nav>

            <main id="contenido" className="principal" tabIndex={-1} ref={principal}>
                {esCuentaDeEmpresa && !sesion.empresaVerificada && (
                    <div className="aviso aviso--atencion" role="status">
                        <p className="aviso__titulo">Empresa pendiente de verificación</p>
                        <p>
                            Puede consultar la plataforma, pero no podrá incorporar material, publicar anuncios ni
                            formalizar reservas hasta que el administrador verifique los datos de su empresa.
                            Una vez verificada, cierre la sesión y vuelva a acceder para que el cambio se refleje.
                        </p>
                    </div>
                )}
                <Outlet />
            </main>
        </>
    );
}