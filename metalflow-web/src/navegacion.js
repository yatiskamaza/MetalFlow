import { ROLES } from './autenticacion/roles.js';

/**
 * Secciones de la aplicación agrupadas por rol, conforme al flujo de
 * navegación de la Figura 13.
 *
 * Esta definición alimenta a la vez el menú, las tarjetas del panel principal
 * y las rutas, de modo que las tres vistas no puedan divergir. Una cuenta con
 * varios roles ve todos los grupos que le corresponden: es el caso de la
 * empresa que vende sus excedentes y adquiere los de otras (apartado 4.5.2).
 *
 * El campo «casoDeUso» documenta el caso o los casos de uso que materializa
 * cada sección (Tabla 17), de modo que la correspondencia entre la interfaz y
 * el modelo funcional quede registrada en el propio código.
 */
export const SECCIONES = [
    {
        rol: ROLES.PROVEEDOR,
        titulo: 'Proveedor',
        enlaces: [
            {
                ruta: '/inventario',
                texto: 'Mi inventario',
                descripcion: 'Alta, edición y baja de las piezas de su inventario.',
                casoDeUso: 'CU-04'
            },
            {
                ruta: '/cargas',
                texto: 'Carga masiva',
                descripcion: 'Incorporación del inventario desde un archivo CSV e informe de incidencias.',
                casoDeUso: 'CU-03, CU-05'
            },
            {
                ruta: '/anuncios',
                texto: 'Mis anuncios',
                descripcion: 'Información comercial asociada a su material: título, descripción y precio.',
                casoDeUso: 'CU-06'
            },
            {
                ruta: '/reservas-recibidas',
                texto: 'Reservas recibidas',
                descripcion: 'Reservas formalizadas sobre su material, con su confirmación o cancelación.',
                casoDeUso: 'CU-09'
            }
        ]
    },
    {
        rol: ROLES.COMPRADOR,
        titulo: 'Comprador',
        enlaces: [
            {
                ruta: '/catalogo',
                texto: 'Buscar material',
                descripcion: 'Búsqueda paramétrica por material y dimensiones de la pieza.',
                casoDeUso: 'CU-07, CU-08'
            },
            {
                ruta: '/mis-reservas',
                texto: 'Mis reservas',
                descripcion: 'Reservas formalizadas por su empresa y datos de contacto de la proveedora.',
                casoDeUso: 'CU-09'
            }
        ]
    },
    {
        rol: ROLES.ADMINISTRADOR,
        titulo: 'Administración',
        enlaces: [
            {
                ruta: '/administracion/empresas',
                texto: 'Empresas',
                descripcion: 'Verificación de las empresas registradas.',
                casoDeUso: 'CU-10'
            },
            {
                ruta: '/administracion/cuentas',
                texto: 'Cuentas',
                descripcion: 'Desactivación y reactivación de las cuentas de acceso.',
                casoDeUso: 'CU-11'
            },
            {
                ruta: '/administracion/anuncios',
                texto: 'Anuncios',
                descripcion: 'Revisión del contenido de los anuncios publicados y retirada de los inadecuados.',
                casoDeUso: 'CU-11'
            },
            {
                ruta: '/administracion/reservas',
                texto: 'Supervisión de reservas',
                descripcion: 'Relación de las reservas de la plataforma y su desenlace.',
                casoDeUso: 'CU-11'
            }
        ]
    }
];

/** Secciones visibles para una sesión, según sus roles. */
export function seccionesDe(tieneRol) {
    return SECCIONES.filter((seccion) => tieneRol(seccion.rol));
}

/**
 * Rol que exige una ruta de la aplicación, o null si basta con estar
 * autenticado. Las rutas que no figuran en el menú cuelgan de la de su
 * sección (/inventario/nuevo, /catalogo/:id), por lo que se reconocen por su
 * prefijo.
 */
export function rolRequeridoPara(ruta) {
    for (const seccion of SECCIONES) {
        for (const { ruta: base } of seccion.enlaces) {
            if (ruta === base || ruta.startsWith(`${base}/`)) return seccion.rol;
        }
    }
    return null;
}