import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { actualizarAnuncio, listarAnuncios, publicarAnuncio } from '../../api/anuncios.js';
import { interpretarError } from '../../api/cliente.js';
import { listarItems } from '../../api/inventario.js';
import useSesion from '../../autenticacion/useSesion.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import CampoTexto from '../../componentes/CampoTexto.jsx';
import ResumenErrores from '../../componentes/ResumenErrores.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import {
    aTextoEditable,
    decimalesDe,
    formatearDimensiones,
    formatearNumero,
    formatearPrecio,
    interpretarDecimal
} from '../../utilidades/formato.js';

const ETIQUETAS = {
    itemId: 'Pieza',
    titulo: 'Título',
    descripcion: 'Descripción',
    modalidad: 'Condiciones',
    precio: 'Precio (€)'
};

// Límites del objeto de entrada de la API (PublicarAnuncioDto).
const TITULO_MINIMO = 3;
const TITULO_MAXIMO = 150;
const DESCRIPCION_MAXIMA = 1000;
const PRECIO_MAXIMO = 99999999.99;

const VALORES_INICIALES = { itemId: '', titulo: '', descripcion: '', modalidad: '', precio: '' };

function validar(v, esEdicion) {
    const errores = {};

    if (!esEdicion && !v.itemId) errores.itemId = 'Seleccione el material que desea anunciar.';

    const titulo = v.titulo.trim();
    if (!titulo) errores.titulo = 'Indique el título del anuncio.';
    else if (titulo.length < TITULO_MINIMO) errores.titulo = `Debe tener al menos ${TITULO_MINIMO} caracteres.`;
    else if (titulo.length > TITULO_MAXIMO) errores.titulo = `Admite un máximo de ${TITULO_MAXIMO} caracteres.`;

    if (v.descripcion.trim().length > DESCRIPCION_MAXIMA) {
        errores.descripcion = `Admite un máximo de ${formatearNumero(DESCRIPCION_MAXIMA)} caracteres.`;
    }

    if (!v.modalidad) {
        errores.modalidad = 'Indique si vende el material o lo cede sin coste.';
    } else if (v.modalidad === 'venta') {
        const texto = v.precio.trim();
        const precio = interpretarDecimal(texto);
        if (!texto) errores.precio = 'Indique el precio.';
        else if (precio === null) errores.precio = 'Escriba un número, con coma o punto para los decimales y sin separador de millares.';
        else if (decimalesDe(texto) > 2) errores.precio = 'Admite un máximo de dos decimales.';
        else if (precio === 0) errores.precio = 'Para ceder el material sin coste, elija «Cesión gratuita».';
        else if (precio > PRECIO_MAXIMO) errores.precio = 'El precio es demasiado elevado.';
    }

    return errores;
}

/** Datos del formulario → objeto de entrada de la API. */
function aEntrada(v, esEdicion) {
    const datos = {
        titulo: v.titulo.trim(),
        descripcion: v.descripcion.trim() || null,
        precio: v.modalidad === 'cesion' ? 0 : interpretarDecimal(v.precio)
    };
    return esEdicion ? datos : { itemId: v.itemId, ...datos };
}

/** Anuncio de la API → datos del formulario. */
function aFormulario(anuncio) {
    const cesion = Number(anuncio.precio) === 0;
    return {
        itemId: anuncio.itemId,
        titulo: anuncio.titulo,
        descripcion: anuncio.descripcion ?? '',
        modalidad: cesion ? 'cesion' : 'venta',
        precio: cesion ? '' : aTextoEditable(anuncio.precio)
    };
}

/** Texto de una pieza en el selector de material. */
function describirItem(item) {
    const partes = [
        item.designacion,
        formatearDimensiones(item),
        `${formatearNumero(item.cantidad)} ${item.cantidad === 1 ? 'unidad' : 'unidades'}`
    ];
    if (item.ubicacion) partes.push(item.ubicacion);
    return partes.join(' · ');
}

/**
 * Publicación y modificación de un anuncio (CU-06 y su flujo FA1).
 *
 * Responde a /anuncios/nuevo y a /anuncios/:id/editar. En la publicación, el
 * selector ofrece únicamente las piezas que la API admitiría: propias,
 * disponibles y sin anuncio, pues el modelo permite uno solo por ítem (E1).
 *
 * El precio no tiene valor por defecto. El usuario elige primero entre venta
 * y cesión gratuita, de modo que un precio de cero sea siempre una decisión
 * expresa y no el resultado de dejar el campo en blanco, criterio que la API
 * aplica también al declarar el precio obligatorio (apartado 5.2.10).
 */
export default function PaginaFormularioAnuncio() {
    const { id } = useParams();
    return <FormularioAnuncio key={id ?? 'nuevo'} id={id} />;
}

function FormularioAnuncio({ id }) {
    const esEdicion = Boolean(id);
    const titulo = esEdicion ? 'Modificar anuncio' : 'Nuevo anuncio';
    useTituloDocumento(titulo);

    const { sesion } = useSesion();
    const navegar = useNavigate();

    const [candidatos, setCandidatos] = useState([]);
    const [anuncioOriginal, setAnuncioOriginal] = useState(null);
    const [valores, setValores] = useState(VALORES_INICIALES);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);

    const [errores, setErrores] = useState({});
    const [errorGeneral, setErrorGeneral] = useState(null);
    const [enviando, setEnviando] = useState(false);

    useEffect(() => {
        let vigente = true;

        async function cargar() {
            try {
                if (esEdicion) {
                    // La API no ofrece la consulta de un anuncio aislado: se localiza en
                    // la relación de anuncios de la empresa, que es breve.
                    const anuncio = (await listarAnuncios()).find((a) => a.id === id);
                    if (!vigente) return;
                    if (!anuncio) {
                        setErrorCarga({ estado: 404, mensaje: 'El anuncio solicitado no existe.', errores: {}, referencia: null });
                        return;
                    }
                    setAnuncioOriginal(anuncio);
                    setValores(aFormulario(anuncio));
                } else {
                    const [items, anuncios] = await Promise.all([listarItems(), listarAnuncios()]);
                    if (!vigente) return;
                    const anunciados = new Set(anuncios.map((anuncio) => anuncio.itemId));
                    setCandidatos(items.filter((item) => item.estado === 'Disponible' && !anunciados.has(item.id)));
                }
            } catch (error) {
                if (vigente) setErrorCarga(interpretarError(error));
            } finally {
                if (vigente) setCargando(false);
            }
        }

        cargar();
        return () => { vigente = false; };
    }, [esEdicion, id]);

    const cambiar = (campo) => (valor) => setValores((previos) => ({ ...previos, [campo]: valor }));

    async function enviar(evento) {
        evento.preventDefault();
        setErrorGeneral(null);

        const encontrados = validar(valores, esEdicion);
        setErrores(encontrados);
        if (Object.keys(encontrados).length > 0) return;

        setEnviando(true);
        try {
            const datos = aEntrada(valores, esEdicion);
            const resultado = esEdicion
                ? await actualizarAnuncio(id, datos)
                : await publicarAnuncio(datos);

            let aviso;
            if (!esEdicion) {
                aviso = `Se ha publicado el anuncio «${resultado.titulo}». Ya figura en el catálogo junto a ` +
                    `${resultado.designacion}, ${formatearDimensiones(resultado)}.`;
            } else if (!anuncioOriginal.activo) {
                aviso = `Se ha publicado de nuevo el anuncio «${resultado.titulo}» con las condiciones indicadas.`;
            } else {
                aviso = `Se han guardado los cambios del anuncio «${resultado.titulo}».`;
            }
            navegar('/anuncios', { state: { aviso } });
        } catch (error) {
            const interpretado = interpretarError(error);
            setErrores(interpretado.errores);
            if (Object.keys(interpretado.errores).length === 0) setErrorGeneral(interpretado);
        } finally {
            setEnviando(false);
        }
    }

    if (cargando) {
        return (
            <>
                <h1>{titulo}</h1>
                <p role="status">Cargando…</p>
            </>
        );
    }

    if (errorCarga) {
        return (
            <>
                <h1>{titulo}</h1>
                <AvisoError error={errorCarga} />
                <p><Link to="/anuncios">Volver a mis anuncios</Link></p>
            </>
        );
    }

    // Situaciones en que la API rechazaría el envío (RD-02 y E2): se informa
    // antes de que el usuario cumplimente el formulario, y no al guardarlo.
    let impedimento = null;
    if (!sesion.empresaVerificada) {
        impedimento = 'La publicación de anuncios estará disponible cuando su empresa haya sido verificada.';
    } else if (esEdicion && anuncioOriginal.estadoItem !== 'Disponible') {
        impedimento = `El material de este anuncio se encuentra en estado «${anuncioOriginal.estadoItem.toLowerCase()}». ` +
            'Solo pueden modificarse los anuncios de material disponible.';
    } else if (!esEdicion && candidatos.length === 0) {
        impedimento = 'No tiene material disponible sin anuncio. Cada pieza admite un único anuncio: para ' +
            'cambiar las condiciones de una pieza ya anunciada, modifique su anuncio.';
    }

    if (impedimento) {
        return (
            <>
                <h1>{titulo}</h1>
                <div className="aviso aviso--atencion" role="status">
                    <p>{impedimento}</p>
                </div>
                <p>
                    <Link to="/anuncios">Volver a mis anuncios</Link>
                    {!esEdicion && sesion.empresaVerificada && (
                        <> · <Link to="/inventario">Ir a mi inventario</Link></>
                    )}
                </p>
            </>
        );
    }

    const material = esEdicion
        ? anuncioOriginal
        : candidatos.find((item) => item.id === valores.itemId) ?? null;
    const restantes = DESCRIPCION_MAXIMA - valores.descripcion.length;
    const precioVista = valores.modalidad === 'cesion' ? 0 : interpretarDecimal(valores.precio);

    return (
        <>
            <p><Link to="/anuncios">← Volver a mis anuncios</Link></p>
            <h1>{titulo}</h1>

            {esEdicion && !anuncioOriginal.activo && (
                <div className="aviso aviso--atencion" role="status">
                    <p>
                        Este anuncio está retirado. Al guardar, volverá a publicarse en el catálogo con las
                        condiciones que indique.
                    </p>
                </div>
            )}

            <ResumenErrores errores={errores} etiquetas={ETIQUETAS} />
            <AvisoError error={errorGeneral} />

            <form className="formulario-con-vista" onSubmit={enviar} noValidate>
                <div className="formulario">
                    <fieldset>
                        <legend>Material que se anuncia</legend>
                        {esEdicion ? (
                            <p className="anuncio-material">
                                <strong>{anuncioOriginal.designacion}</strong> · {formatearDimensiones(anuncioOriginal)}
                            </p>
                        ) : (
                            <div className="campo">
                                <label className="campo__etiqueta" htmlFor="itemId">
                                    {ETIQUETAS.itemId}
                                    <span className="campo__obligatorio" aria-hidden="true"> *</span>
                                    <span className="solo-lector"> (obligatorio)</span>
                                </label>
                                <span id="itemId-ayuda" className="campo__ayuda">
                  Piezas disponibles de su inventario que aún no tienen anuncio.
                </span>
                                <select
                                    id="itemId"
                                    className="campo__control"
                                    value={valores.itemId}
                                    onChange={(evento) => cambiar('itemId')(evento.target.value)}
                                    aria-invalid={errores.itemId ? 'true' : undefined}
                                    aria-describedby={errores.itemId ? 'itemId-ayuda itemId-error' : 'itemId-ayuda'}
                                    required
                                >
                                    <option value="">Seleccione una pieza…</option>
                                    {candidatos.map((item) => (
                                        <option key={item.id} value={item.id}>{describirItem(item)}</option>
                                    ))}
                                </select>
                                {errores.itemId && <span id="itemId-error" className="campo__error">{errores.itemId}</span>}
                            </div>
                        )}
                    </fieldset>

                    <fieldset>
                        <legend>Información comercial</legend>
                        <CampoTexto id="titulo" etiqueta={ETIQUETAS.titulo} valor={valores.titulo}
                                    onChange={cambiar('titulo')} error={errores.titulo} maxLength={TITULO_MAXIMO} obligatorio
                                    ayuda={`Entre ${TITULO_MINIMO} y ${TITULO_MAXIMO} caracteres. Por ejemplo, «Retales de chapa sin óxido».`} />

                        <div className="campo">
                            <label className="campo__etiqueta" htmlFor="descripcion">{ETIQUETAS.descripcion}</label>
                            <span id="descripcion-ayuda" className="campo__ayuda">
                Opcional. Estado del material, condiciones de recogida u otros datos de interés.
                Quedan {formatearNumero(Math.max(restantes, 0))} caracteres.
              </span>
                            <textarea
                                id="descripcion"
                                name="descripcion"
                                className="campo__control campo__control--texto"
                                rows={5}
                                value={valores.descripcion}
                                maxLength={DESCRIPCION_MAXIMA}
                                onChange={(evento) => cambiar('descripcion')(evento.target.value)}
                                aria-invalid={errores.descripcion ? 'true' : undefined}
                                aria-describedby={errores.descripcion ? 'descripcion-ayuda descripcion-error' : 'descripcion-ayuda'}
                            />
                            {errores.descripcion && (
                                <span id="descripcion-error" className="campo__error">{errores.descripcion}</span>
                            )}
                        </div>
                    </fieldset>

                    <fieldset
                        id="modalidad"
                        tabIndex={-1}
                        aria-describedby={errores.modalidad ? 'modalidad-error' : undefined}
                        aria-invalid={errores.modalidad ? 'true' : undefined}
                    >
                        <legend>
                            {ETIQUETAS.modalidad}
                            <span className="campo__obligatorio" aria-hidden="true"> *</span>
                            <span className="solo-lector"> (obligatorio)</span>
                        </legend>
                        <label className="casilla">
                            <input type="radio" name="modalidad" value="venta"
                                   checked={valores.modalidad === 'venta'}
                                   onChange={(evento) => cambiar('modalidad')(evento.target.value)} />
                            <span><strong>Venta:</strong> indique el precio que solicita por el lote.</span>
                        </label>
                        {valores.modalidad === 'venta' && (
                            <div className="anuncio-precio">
                                <CampoTexto id="precio" etiqueta={ETIQUETAS.precio} valor={valores.precio}
                                            onChange={cambiar('precio')} error={errores.precio} inputMode="decimal" obligatorio
                                            ayuda="Por el total de las piezas, con dos decimales como máximo y sin separador de millares." />
                            </div>
                        )}
                        <label className="casilla">
                            <input type="radio" name="modalidad" value="cesion"
                                   checked={valores.modalidad === 'cesion'}
                                   onChange={(evento) => cambiar('modalidad')(evento.target.value)} />
                            <span><strong>Cesión gratuita:</strong> el material se entrega sin coste a quien lo retire.</span>
                        </label>
                        {errores.modalidad && (
                            <span id="modalidad-error" className="campo__error">{errores.modalidad}</span>
                        )}
                    </fieldset>

                    <div className="formulario__acciones">
                        <button type="submit" className="boton boton--principal" disabled={enviando}>
                            {enviando
                                ? 'Guardando…'
                                : !esEdicion
                                    ? 'Publicar el anuncio'
                                    : anuncioOriginal.activo ? 'Guardar cambios' : 'Guardar y publicar'}
                        </button>
                        <Link to="/anuncios" className="boton">Cancelar</Link>
                    </div>
                </div>

                <aside className="formulario-con-vista__vista" aria-label="Vista previa del anuncio">
                    <h2 className="tarjeta__titulo">Vista previa</h2>
                    <p className="texto-suave">Así verán las empresas compradoras la información comercial.</p>
                    <div className="vista-anuncio">
                        <p className="vista-anuncio__material">
                            {material
                                ? `${material.designacion} · ${formatearDimensiones(material)}`
                                : 'Material sin seleccionar'}
                        </p>
                        <p className="vista-anuncio__precio">
                            {precioVista === null || precioVista === undefined || (valores.modalidad === 'venta' && precioVista === 0)
                                ? 'Precio sin indicar'
                                : formatearPrecio(precioVista)}
                        </p>
                        <p className="vista-anuncio__titulo">{valores.titulo.trim() || 'Título del anuncio'}</p>
                        {valores.descripcion.trim() && (
                            <p className="vista-anuncio__descripcion">{valores.descripcion.trim()}</p>
                        )}
                    </div>
                </aside>
            </form>
        </>
    );
}