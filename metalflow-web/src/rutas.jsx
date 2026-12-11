import { createBrowserRouter } from 'react-router';
import RutaProtegida from './autenticacion/RutaProtegida.jsx';
import { ROLES } from './autenticacion/roles.js';
import Plantilla from './componentes/Plantilla.jsx';
import { SECCIONES } from './navegacion.js';
import PaginaCuentas from './paginas/administracion/PaginaCuentas.jsx';
import PaginaEmpresas from './paginas/administracion/PaginaEmpresas.jsx';
import PaginaModeracionAnuncios from './paginas/administracion/PaginaModeracionAnuncios.jsx';
import PaginaSupervisionReservas from './paginas/administracion/PaginaSupervisionReservas.jsx';
import PaginaCatalogo from './paginas/comprador/PaginaCatalogo.jsx';
import PaginaDetalleMaterial from './paginas/comprador/PaginaDetalleMaterial.jsx';
import PaginaMisReservas from './paginas/comprador/PaginaMisReservas.jsx';
import PaginaInicio from './paginas/comun/PaginaInicio.jsx';
import PaginaNoEncontrada from './paginas/comun/PaginaNoEncontrada.jsx';
import PaginaPendiente from './paginas/comun/PaginaPendiente.jsx';
import PaginaPerfil from './paginas/comun/PaginaPerfil.jsx';
import PaginaAnuncios from './paginas/proveedor/PaginaAnuncios.jsx';
import PaginaCargas from './paginas/proveedor/PaginaCargas.jsx';
import PaginaFormularioAnuncio from './paginas/proveedor/PaginaFormularioAnuncio.jsx';
import PaginaFormularioItem from './paginas/proveedor/PaginaFormularioItem.jsx';
import PaginaInformeCarga from './paginas/proveedor/PaginaInformeCarga.jsx';
import PaginaInventario from './paginas/proveedor/PaginaInventario.jsx';
import PaginaReservasRecibidas from './paginas/proveedor/PaginaReservasRecibidas.jsx';
import PaginaAcceso from './paginas/publico/PaginaAcceso.jsx';
import PaginaRegistro from './paginas/publico/PaginaRegistro.jsx';

/**
 * Página principal de cada sección del menú, por ruta. Las secciones que aún
 * no figuran aquí muestran el aviso provisional de la entrega en que se
 * incorporan.
 */
const paginasPorRuta = {
    '/inventario': PaginaInventario,
    '/cargas': PaginaCargas,
    '/anuncios': PaginaAnuncios,
    '/catalogo': PaginaCatalogo,
    '/mis-reservas': PaginaMisReservas,
    '/reservas-recibidas': PaginaReservasRecibidas,
    '/administracion/empresas': PaginaEmpresas,
    '/administracion/cuentas': PaginaCuentas,
    '/administracion/anuncios': PaginaModeracionAnuncios,
    '/administracion/reservas': PaginaSupervisionReservas
};

/**
 * Rutas que no aparecen en el menú porque se alcanzan desde la página de una
 * sección, como los formularios de alta y modificación.
 */
const rutasSinMenu = [
    { path: '/inventario/nuevo', rol: ROLES.PROVEEDOR, Pagina: PaginaFormularioItem },
    { path: '/inventario/:id/editar', rol: ROLES.PROVEEDOR, Pagina: PaginaFormularioItem },
    { path: '/cargas/:id', rol: ROLES.PROVEEDOR, Pagina: PaginaInformeCarga },
    { path: '/anuncios/nuevo', rol: ROLES.PROVEEDOR, Pagina: PaginaFormularioAnuncio },
    { path: '/anuncios/:id/editar', rol: ROLES.PROVEEDOR, Pagina: PaginaFormularioAnuncio },
    { path: '/catalogo/:id', rol: ROLES.COMPRADOR, Pagina: PaginaDetalleMaterial }
];

/**
 * Perfil de la empresa (CU-12), común a los dos roles de empresa y vedado al
 * administrador, que carece de empresa.
 */
const rutaPerfil = {
    path: '/perfil',
    element: (
        <RutaProtegida roles={[ROLES.PROVEEDOR, ROLES.COMPRADOR]}>
            <PaginaPerfil />
        </RutaProtegida>
    )
};

const rutasDeSecciones = SECCIONES.flatMap((seccion) =>
    seccion.enlaces.map((enlace) => {
        const Pagina = paginasPorRuta[enlace.ruta];
        return {
            path: enlace.ruta,
            element: (
                <RutaProtegida roles={[seccion.rol]}>
                    {Pagina ? <Pagina /> : <PaginaPendiente seccion={enlace} />}
                </RutaProtegida>
            )
        };
    })
);

const rutasAdicionales = rutasSinMenu.map(({ path, rol, Pagina }) => ({
    path,
    element: (
        <RutaProtegida roles={[rol]}>
            <Pagina />
        </RutaProtegida>
    )
}));

export const enrutador = createBrowserRouter([
    { path: '/acceso', element: <PaginaAcceso /> },
    { path: '/registro', element: <PaginaRegistro /> },
    {
        path: '/',
        element: (
            <RutaProtegida>
                <Plantilla />
            </RutaProtegida>
        ),
        children: [
            { index: true, element: <PaginaInicio /> },
            ...rutasDeSecciones,
            ...rutasAdicionales,
            rutaPerfil
        ]
    },
    { path: '*', element: <PaginaNoEncontrada /> }
]);