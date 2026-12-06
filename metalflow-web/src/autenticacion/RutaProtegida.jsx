import { Navigate, useLocation } from 'react-router';
import useSesion from './useSesion.js';
import PaginaSinPermiso from '../paginas/comun/PaginaSinPermiso.jsx';

/**
 * Restringe el acceso a una ruta a los usuarios autenticados y, en su caso,
 * a los que disponen de alguno de los roles indicados.
 *
 * Sin sesión, redirige a la pantalla de acceso conservando la ruta solicitada,
 * de modo que tras autenticarse el usuario regrese a ella. Con sesión pero sin
 * el rol requerido, muestra un aviso en lugar de la página.
 *
 * Conviene subrayar que esta comprobación solo organiza la navegación: el
 * control de acceso efectivo reside en la API, que valida el rol y la
 * pertenencia en cada petición (apartado 4.7).
 */
export default function RutaProtegida({ roles, children }) {
    const { autenticado, tieneRol } = useSesion();
    const ubicacion = useLocation();

    if (!autenticado) {
        return <Navigate to="/acceso" replace state={{ desde: ubicacion.pathname }} />;
    }

    if (roles && !roles.some(tieneRol)) {
        return <PaginaSinPermiso />;
    }

    return children;
}