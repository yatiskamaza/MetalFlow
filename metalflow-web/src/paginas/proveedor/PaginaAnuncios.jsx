import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { listarAnuncios, retirarAnuncio } from '../../api/anuncios.js';
import { interpretarError } from '../../api/cliente.js';
import useSesion from '../../autenticacion/useSesion.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import DialogoConfirmacion from '../../componentes/DialogoConfirmacion.jsx';
import EtiquetaEstado from '../../componentes/EtiquetaEstado.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { formatearDimensiones, formatearFecha, formatearPrecio } from '../../utilidades/formato.js';

const FILTROS = [
    { valor: 'Publicados', texto: 'Publicados' },
    { valor: 'Retirados', texto: 'Retirados' },
    { valor: 'Todos', texto: 'Todos' }
];

/** Consulta los anuncios y devuelve sus datos o el error interpretado. */
async function consultarAnuncios() {
    try {
        return { datos: await listarAnuncios(), error: null };
    } catch (error) {
        return { datos: null, error: interpretarError(error) };
    }
}

/** Descripción breve del material anunciado, para avisos y nombres accesibles. */
function describirMaterial(anuncio) {
    return `${anuncio.designacion}, ${formatearDimensiones(anuncio)}`;
}

/**
 * Situación del anuncio en el catálogo. La información comercial solo se
 * muestra cuando el anuncio está publicado y el material, disponible (RN-4):
 * mientras el material está reservado o retirado, el anuncio se conserva pero
 * no figura en las búsquedas.
 */
function visibilidadDe(anuncio) {
    if (!anuncio.activo) return 'Retirado del catálogo.';
    if (anuncio.estadoItem === 'Disponible') return 'Visible en el catálogo.';
    if (anuncio.estadoItem === 'Reservado') return 'Oculto mientras el material está reservado.';
    return 'Oculto porque el material está retirado.';
}

/**
 * Anuncios de la empresa proveedora (CU-06).
 *
 * Cada anuncio ofrece las operaciones que admite su situación:
 *
 * - Modificación, solo sobre material disponible (E2). Si el anuncio está
 *   retirado, la modificación lo publica de nuevo (FA1), porque el modelo
 *   admite un único anuncio por ítem y no procede crear otro.
 * - Retirada, con independencia del estado del material (FA2).
 *
 * A diferencia del inventario, aquí la interfaz conoce el estado del material
 * que condiciona la modificación, por lo que no la ofrece cuando la API la
 * rechazaría y explica el motivo en la columna de situación.
 */
export default function PaginaAnuncios() {
    useTituloDocumento('Mis anuncios');

    const { sesion } = useSesion();
    const ubicacion = useLocation();

    const [anuncios, setAnuncios] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);
    const [filtro, setFiltro] = useState('Todos');

    const [aviso, setAviso] = useState(ubicacion.state?.aviso ?? null);
    const [errorOperacion, setErrorOperacion] = useState(null);
    const [aRetirar, setARetirar] = useState(null);
    const [procesando, setProcesando] = useState(false);

    const aplicar = useCallback(({ datos, error }) => {
        if (error) {
            setErrorCarga(error);
        } else {
            setAnuncios(datos);
            setErrorCarga(null);
        }
        setCargando(false);
    }, []);

    useEffect(() => {
        let vigente = true;
        consultarAnuncios().then((resultado) => {
            if (vigente) aplicar(resultado);
        });
        return () => { vigente = false; };
    }, [aplicar]);

    const recuentos = useMemo(() => {
        const publicados = anuncios.filter((anuncio) => anuncio.activo).length;
        return { Publicados: publicados, Retirados: anuncios.length - publicados, Todos: anuncios.length };
    }, [anuncios]);

    const visibles = filtro === 'Todos'
        ? anuncios
        : anuncios.filter((anuncio) => anuncio.activo === (filtro === 'Publicados'));

    async function reintentar() {
        setCargando(true);
        aplicar(await consultarAnuncios());
    }

    async function retirar() {
        if (!aRetirar) return;
        setProcesando(true);
        setErrorOperacion(null);
        setAviso(null);
        try {
            await retirarAnuncio(aRetirar.id);
            setAviso(
                `Se ha retirado el anuncio «${aRetirar.titulo}». El material sigue figurando en el ` +
                'catálogo, sin información comercial; puede volver a publicarlo modificando el anuncio.'
            );
        } catch (error) {
            setErrorOperacion(interpretarError(error));
        } finally {
            // Tanto si la retirada prospera como si se rechaza porque el anuncio ya
            // estaba retirado, se presenta la situación actual.
            aplicar(await consultarAnuncios());
            setProcesando(false);
            setARetirar(null);
        }
    }

    return (
        <>
            <div className="cabecera-pagina">
                <div>
                    <h1>Mis anuncios</h1>
                    <p className="texto-suave">
                        Título, descripción y precio que acompañan a su material en el catálogo. El material
                        figura en las búsquedas tenga o no anuncio.
                    </p>
                </div>
                {sesion.empresaVerificada ? (
                    <Link to="/anuncios/nuevo" className="boton boton--principal">Nuevo anuncio</Link>
                ) : (
                    <button type="button" className="boton boton--principal" disabled
                            aria-describedby="anuncio-no-disponible">
                        Nuevo anuncio
                    </button>
                )}
            </div>
            {!sesion.empresaVerificada && (
                <p id="anuncio-no-disponible" className="texto-suave">
                    La publicación de anuncios estará disponible cuando su empresa haya sido verificada.
                </p>
            )}

            {aviso && (
                <div className="aviso aviso--exito" role="status">
                    <p>{aviso}</p>
                </div>
            )}
            <AvisoError error={errorOperacion} />

            {cargando && <p role="status">Cargando los anuncios…</p>}

            {!cargando && errorCarga && (
                <>
                    <AvisoError error={errorCarga} />
                    <button type="button" className="boton" onClick={reintentar}>Reintentar</button>
                </>
            )}

            {!cargando && !errorCarga && anuncios.length === 0 && (
                <div className="tarjeta">
                    <h2>Aún no ha publicado anuncios</h2>
                    <p>
                        Un anuncio añade a una pieza disponible de su <Link to="/inventario">inventario</Link> un
                        título, una descripción y un precio, que las empresas compradoras ven en los resultados
                        de búsqueda. Puede indicar un precio de cero para ceder el material sin coste.
                    </p>
                </div>
            )}

            {!cargando && !errorCarga && anuncios.length > 0 && (
                <>
                    <div className="filtros" role="group" aria-label="Filtrar los anuncios">
                        {FILTROS.map(({ valor, texto }) => (
                            <button
                                key={valor}
                                type="button"
                                className="filtros__opcion"
                                aria-pressed={filtro === valor}
                                onClick={() => setFiltro(valor)}
                            >
                                {texto} <span className="filtros__recuento">({recuentos[valor]})</span>
                            </button>
                        ))}
                    </div>

                    {visibles.length === 0 ? (
                        <p className="texto-suave">No hay anuncios en esta situación.</p>
                    ) : (
                        <div className="tabla-contenedor" role="region" aria-label="Anuncios" tabIndex={0}>
                            <table className="tabla">
                                <caption className="solo-lector">
                                    Anuncios de la empresa: {visibles.length}
                                    {filtro !== 'Todos' ? ` ${filtro.toLowerCase()}` : ''}.
                                </caption>
                                <thead>
                                <tr>
                                    <th scope="col">Anuncio</th>
                                    <th scope="col">Material</th>
                                    <th scope="col" className="tabla__numero">Precio</th>
                                    <th scope="col">Situación</th>
                                    <th scope="col"><span className="solo-lector">Acciones</span></th>
                                </tr>
                                </thead>
                                <tbody>
                                {visibles.map((anuncio) => {
                                    const modificable = anuncio.estadoItem === 'Disponible';
                                    return (
                                        <tr key={anuncio.id}>
                                            <td>
                                                <strong>{anuncio.titulo}</strong>
                                                <br />
                                                <span className="texto-suave">
                            {anuncio.activo ? 'Publicado' : 'Última publicación'} el{' '}
                                                    {formatearFecha(anuncio.fechaPublicacion)}
                          </span>
                                            </td>
                                            <td>
                                                {anuncio.designacion}
                                                <br />
                                                <span className="texto-suave tabla__sin-salto">{formatearDimensiones(anuncio)}</span>
                                            </td>
                                            <td className="tabla__numero tabla__sin-salto">{formatearPrecio(anuncio.precio)}</td>
                                            <td>
                                                <EtiquetaEstado estado={anuncio.activo ? 'Publicado' : 'Retirado'} />
                                                <br />
                                                <span className="texto-suave">{visibilidadDe(anuncio)}</span>
                                            </td>
                                            <td>
                                                <div className="tabla__acciones">
                                                    {modificable && (
                                                        <Link
                                                            to={`/anuncios/${anuncio.id}/editar`}
                                                            className="boton boton--pequeno"
                                                            aria-label={`${anuncio.activo ? 'Modificar' : 'Modificar y publicar'} el anuncio «${anuncio.titulo}»`}
                                                        >
                                                            {anuncio.activo ? 'Modificar' : 'Modificar y publicar'}
                                                        </Link>
                                                    )}
                                                    {anuncio.activo && (
                                                        <button
                                                            type="button"
                                                            className="boton boton--pequeno"
                                                            onClick={() => setARetirar(anuncio)}
                                                            aria-label={`Retirar el anuncio «${anuncio.titulo}»`}
                                                        >
                                                            Retirar
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}

            <DialogoConfirmacion
                abierto={aRetirar !== null}
                titulo="Retirar el anuncio"
                textoConfirmar="Retirar el anuncio"
                textoCancelar="Volver"
                procesando={procesando}
                onConfirmar={retirar}
                onCancelar={() => setARetirar(null)}
            >
                {aRetirar && (
                    <>
                        <p>
                            Va a retirar del catálogo el anuncio <strong>«{aRetirar.titulo}»</strong>, de{' '}
                            {describirMaterial(aRetirar)}.
                        </p>
                        <ul>
                            <li>El material seguirá figurando en las búsquedas, sin título ni precio.</li>
                            <li>El anuncio se conserva: podrá publicarlo de nuevo al modificarlo.</li>
                        </ul>
                    </>
                )}
            </DialogoConfirmacion>
        </>
    );
}