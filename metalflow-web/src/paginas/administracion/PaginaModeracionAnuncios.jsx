import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listarAnunciosSupervision, retirarAnuncioModeracion } from '../../api/administracion.js';
import { interpretarError } from '../../api/cliente.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import DialogoConfirmacion from '../../componentes/DialogoConfirmacion.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import {
    formatearDimensiones,
    formatearFecha,
    formatearNumero,
    formatearPrecio
} from '../../utilidades/formato.js';

/** Consulta los anuncios y devuelve sus datos o el error interpretado. */
async function consultarAnuncios() {
    try {
        return { datos: await listarAnunciosSupervision(), error: null };
    } catch (error) {
        return { datos: null, error: interpretarError(error) };
    }
}

/** Texto en minúsculas y sin tildes, para que la búsqueda no dependa de ellas. */
function normalizar(texto) {
    return (texto ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Situación del anuncio en el catálogo, que depende del estado del material (RN-4). */
function visibilidadDe(anuncio) {
    if (anuncio.estadoItem === 'Disponible') return 'Visible en el catálogo.';
    if (anuncio.estadoItem === 'Reservado') {
        return 'Oculto mientras el material está reservado; volverá a mostrarse si la reserva no se confirma.';
    }
    return 'Oculto porque el material está retirado; volverá a mostrarse si la empresa lo republica.';
}

/**
 * Moderación de los anuncios publicados (CU-11, FA2).
 *
 * El título y la descripción de los anuncios son el único texto libre que el
 * catálogo muestra a todas las empresas usuarias: los demás datos del
 * material proceden del catálogo de materiales o son numéricos, y los de la
 * empresa se contrastan al verificarla (CU-10). Esta página reúne ese
 * contenido para su revisión y permite retirar el anuncio inadecuado sin
 * inhabilitar a la empresa entera, medida que queda reservada a la
 * reincidencia.
 *
 * La plataforma no notifica la retirada a la empresa. El diálogo y el aviso
 * del resultado facilitan su correo de contacto para que el administrador le
 * comunique el motivo.
 *
 * El administrador no accede al catálogo ni a las operaciones de compra: los
 * roles no forman una jerarquía (apartado 4.7), y la revisión se limita al
 * contenido que exige moderación.
 */
export default function PaginaModeracionAnuncios() {
    useTituloDocumento('Anuncios');

    const [anuncios, setAnuncios] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);
    const [busqueda, setBusqueda] = useState('');

    const [aviso, setAviso] = useState(null);
    const [errorOperacion, setErrorOperacion] = useState(null);
    const refAviso = useRef(null);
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

    // El anuncio retirado desaparece de la relación con su botón: el foco pasa
    // al aviso del resultado.
    useEffect(() => {
        if (aviso) refAviso.current?.focus();
    }, [aviso]);

    const visibles = useMemo(() => {
        const termino = normalizar(busqueda.trim());
        if (!termino) return anuncios;
        return anuncios.filter((anuncio) =>
            [anuncio.titulo, anuncio.descripcion, anuncio.empresaProveedora]
                .some((campo) => normalizar(campo).includes(termino)));
    }, [anuncios, busqueda]);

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
            await retirarAnuncioModeracion(aRetirar.id);
            setAnuncios((previos) => previos.filter((anuncio) => anuncio.id !== aRetirar.id));
            setAviso(aRetirar);
        } catch (error) {
            setErrorOperacion(interpretarError(error));
            // La empresa puede haberlo retirado o modificado entretanto (E6).
            aplicar(await consultarAnuncios());
        } finally {
            setProcesando(false);
            setARetirar(null);
        }
    }

    return (
        <>
            <h1>Anuncios</h1>
            <p className="texto-suave">
                Anuncios publicados en la plataforma. Su título y su descripción son el único texto que
                redactan las empresas y que ven todas las demás: revíselos y retire los que resulten
                inadecuados.
            </p>

            {aviso && (
                <div className="aviso aviso--exito" role="status" tabIndex={-1} ref={refAviso}>
                    <p className="aviso__titulo">Anuncio retirado</p>
                    <p>
                        «{aviso.titulo}» ya no figura en el catálogo. Comunique el motivo a{' '}
                        {aviso.empresaProveedora} en{' '}
                        <a href={`mailto:${aviso.emailContactoProveedora}`}>{aviso.emailContactoProveedora}</a>.
                    </p>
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
                    <p>No hay anuncios publicados.</p>
                </div>
            )}

            {!cargando && !errorCarga && anuncios.length > 0 && (
                <>
                    <div className="campo moderacion__buscador" role="search">
                        <label className="campo__etiqueta" htmlFor="busqueda-anuncios">Buscar en los anuncios</label>
                        <span id="busqueda-anuncios-ayuda" className="campo__ayuda">
              En el título, la descripción o el nombre de la empresa.
            </span>
                        <input
                            id="busqueda-anuncios"
                            type="search"
                            className="campo__control"
                            value={busqueda}
                            onChange={(evento) => setBusqueda(evento.target.value)}
                            aria-describedby="busqueda-anuncios-ayuda"
                        />
                    </div>

                    <p className="texto-suave" aria-live="polite">
                        {busqueda.trim()
                            ? `${formatearNumero(visibles.length)} de ${formatearNumero(anuncios.length)} anuncios coinciden con la búsqueda.`
                            : `${formatearNumero(anuncios.length)} ${anuncios.length === 1 ? 'anuncio publicado' : 'anuncios publicados'}, del más reciente al más antiguo.`}
                    </p>

                    {visibles.length > 0 && (
                        <ul className="moderacion">
                            {visibles.map((anuncio) => (
                                <li key={anuncio.id}>
                                    <article className="tarjeta anuncio-moderado" aria-labelledby={`anuncio-${anuncio.id}`}>
                                        <h2 id={`anuncio-${anuncio.id}`} className="anuncio-moderado__titulo">
                                            {anuncio.titulo}
                                        </h2>
                                        <p className="texto-suave">
                                            {anuncio.empresaProveedora} · {anuncio.designacion}, {formatearDimensiones(anuncio)} ·{' '}
                                            {formatearPrecio(anuncio.precio)} · Publicado el {formatearFecha(anuncio.fechaPublicacion)}
                                        </p>
                                        {anuncio.descripcion ? (
                                            <p className="anuncio-moderado__descripcion">{anuncio.descripcion}</p>
                                        ) : (
                                            <p className="texto-suave"><em>Sin descripción.</em></p>
                                        )}
                                        <div className="anuncio-moderado__pie">
                                            <span className="texto-suave">{visibilidadDe(anuncio)}</span>
                                            <button
                                                type="button"
                                                className="boton boton--pequeno"
                                                onClick={() => setARetirar(anuncio)}
                                                aria-label={`Retirar el anuncio «${anuncio.titulo}»`}
                                            >
                                                Retirar
                                            </button>
                                        </div>
                                    </article>
                                </li>
                            ))}
                        </ul>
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
                            {aRetirar.empresaProveedora} publicó el anuncio <strong>«{aRetirar.titulo}»</strong>,
                            que va a retirar del catálogo.
                        </p>
                        <ul>
                            <li>El material seguirá en el catálogo, sin título, descripción ni precio.</li>
                            <li>
                                La plataforma no avisa a la empresa: comuníquele el motivo en{' '}
                                <a href={`mailto:${aRetirar.emailContactoProveedora}`}>{aRetirar.emailContactoProveedora}</a>.
                            </li>
                            <li>
                                La empresa podría publicarlo de nuevo al modificarlo. Si reincide, procede desactivar
                                su cuenta.
                            </li>
                        </ul>
                    </>
                )}
            </DialogoConfirmacion>
        </>
    );
}