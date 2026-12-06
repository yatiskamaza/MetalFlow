import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { interpretarError } from '../../api/cliente.js';
import { actualizarItem, crearItem, obtenerItem } from '../../api/inventario.js';
import { listarMateriales } from '../../api/materiales.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import CampoTexto from '../../componentes/CampoTexto.jsx';
import EsquemaDimensional from '../../componentes/EsquemaDimensional.jsx';
import ResumenErrores from '../../componentes/ResumenErrores.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import {
    aTextoEditable,
    decimalesDe,
    formatearDimensiones,
    interpretarDecimal
} from '../../utilidades/formato.js';

const ETIQUETAS = {
    materialId: 'Material',
    largoMm: 'Dimensión mayor (mm)',
    anchoMm: 'Dimensión menor (mm)',
    espesorMm: 'Espesor (mm)',
    cantidad: 'Cantidad (unidades)',
    pesoKg: 'Peso total (kg)',
    ubicacion: 'Ubicación en el almacén',
    clasificacion: 'Clasificación regulatoria'
};

/** Valores de la enumeración ClasificacionRegulatoria de la API. */
const CLASIFICACIONES = [
    {
        valor: 1,
        nombre: 'Excedente',
        descripcion: 'Material sobrante sin transformar: existencias no utilizadas o retales de corte reutilizables.'
    },
    {
        valor: 2,
        nombre: 'Subproducto',
        descripcion: 'Material resultante de un proceso productivo que reúne las condiciones del artículo 4 de la Ley 7/2022.'
    }
];

const VALORES_INICIALES = {
    materialId: '',
    largoMm: '',
    anchoMm: '',
    espesorMm: '',
    cantidad: '',
    pesoKg: '',
    ubicacion: '',
    clasificacion: ''
};

// Límites del objeto de entrada de la API (CrearItemInventarioDto).
const MAXIMO_DIMENSION = 99999.99;
const MAXIMO_PESO = 9999999.99;

function validarDecimal(texto, { obligatorio, maximo, nombre }) {
    if (!String(texto).trim()) return obligatorio ? `Indique ${nombre}.` : null;
    const valor = interpretarDecimal(texto);
    if (valor === null) return 'Escriba un número, con coma o punto para los decimales y sin separador de millares.';
    if (decimalesDe(texto) > 2) return 'Admite un máximo de dos decimales.';
    if (valor <= 0) return 'Debe ser un valor mayor que cero.';
    if (valor > maximo) return `No puede superar ${String(maximo).replace('.', ',')}.`;
    return null;
}

function validar(v) {
    const errores = {};
    const anotar = (campo, mensaje) => { if (mensaje) errores[campo] = mensaje; };

    if (!v.materialId) errores.materialId = 'Seleccione el material.';
    anotar('largoMm', validarDecimal(v.largoMm, { obligatorio: true, maximo: MAXIMO_DIMENSION, nombre: 'la dimensión mayor' }));
    anotar('anchoMm', validarDecimal(v.anchoMm, { obligatorio: true, maximo: MAXIMO_DIMENSION, nombre: 'la dimensión menor' }));
    anotar('espesorMm', validarDecimal(v.espesorMm, { obligatorio: true, maximo: MAXIMO_DIMENSION, nombre: 'el espesor' }));
    anotar('pesoKg', validarDecimal(v.pesoKg, { obligatorio: false, maximo: MAXIMO_PESO, nombre: 'el peso' }));

    const cantidad = String(v.cantidad).trim();
    if (!cantidad) errores.cantidad = 'Indique la cantidad.';
    else if (!/^\d+$/.test(cantidad) || Number(cantidad) < 1) errores.cantidad = 'Debe ser un número entero de al menos una unidad.';
    else if (Number(cantidad) > 2147483647) errores.cantidad = 'La cantidad es demasiado elevada.';

    if (v.ubicacion.trim().length > 100) errores.ubicacion = 'Admite un máximo de 100 caracteres.';
    if (!v.clasificacion) errores.clasificacion = 'Seleccione la clasificación regulatoria del material.';

    return errores;
}

/** Datos del formulario → objeto de entrada de la API. */
function aEntrada(v) {
    return {
        materialId: Number(v.materialId),
        largoMm: interpretarDecimal(v.largoMm),
        anchoMm: interpretarDecimal(v.anchoMm),
        espesorMm: interpretarDecimal(v.espesorMm),
        cantidad: Number(v.cantidad),
        pesoKg: String(v.pesoKg).trim() ? interpretarDecimal(v.pesoKg) : null,
        ubicacion: v.ubicacion.trim() || null,
        clasificacion: Number(v.clasificacion)
    };
}

/** Ítem de la API → datos del formulario. */
function aFormulario(item) {
    const clasificacion = CLASIFICACIONES.find((c) => c.nombre === item.clasificacion);
    return {
        materialId: String(item.materialId),
        largoMm: aTextoEditable(item.largoMm),
        anchoMm: aTextoEditable(item.anchoMm),
        espesorMm: aTextoEditable(item.espesorMm),
        cantidad: String(item.cantidad),
        pesoKg: aTextoEditable(item.pesoKg),
        ubicacion: item.ubicacion ?? '',
        clasificacion: clasificacion ? String(clasificacion.valor) : ''
    };
}

/**
 * Alta y modificación de un ítem de inventario (CU-04).
 *
 * Responde a las dos rutas, /inventario/nuevo y /inventario/:id/editar, porque
 * ambas operaciones comparten los mismos datos y reglas (el objeto de entrada
 * de la modificación hereda del de alta en la API).
 *
 * Tres decisiones del formulario derivan directamente de los requisitos:
 *
 * - El material se elige del catálogo normalizado y no se escribe (RD-03).
 * - La clasificación regulatoria es obligatoria y no tiene opción marcada por
 *   defecto, para que su elección sea siempre deliberada (RD-01).
 * - Las medidas se rotulan como «dimensión mayor» y «dimensión menor», y no
 *   como «largo» y «ancho», conforme a la convención de orientación del
 *   sistema (apartado 5.2.6). Si se introducen en otro orden, la API las
 *   ordena y el esquema lo refleja.
 */
export default function PaginaFormularioItem() {
    const { id } = useParams();
    const esEdicion = Boolean(id);
    useTituloDocumento(esEdicion ? 'Modificar ítem' : 'Nuevo ítem');

    const navegar = useNavigate();

    const [materiales, setMateriales] = useState([]);
    const [valores, setValores] = useState(VALORES_INICIALES);
    const [itemOriginal, setItemOriginal] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);

    const [errores, setErrores] = useState({});
    const [errorGeneral, setErrorGeneral] = useState(null);
    const [enviando, setEnviando] = useState(false);

    useEffect(() => {
        let vigente = true;

        async function cargar() {
            try {
                const [listaMateriales, item] = await Promise.all([
                    listarMateriales(),
                    esEdicion ? obtenerItem(id) : Promise.resolve(null)
                ]);
                if (!vigente) return;
                setMateriales(listaMateriales);
                if (item) {
                    setItemOriginal(item);
                    setValores(aFormulario(item));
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

    // Materiales agrupados por familia para el selector.
    const familias = useMemo(() => {
        const grupos = new Map();
        for (const material of materiales) {
            if (!grupos.has(material.familia)) grupos.set(material.familia, []);
            grupos.get(material.familia).push(material);
        }
        return [...grupos.entries()];
    }, [materiales]);

    const cambiar = (campo) => (valor) => setValores((previos) => ({ ...previos, [campo]: valor }));

    async function enviar(evento) {
        evento.preventDefault();
        setErrorGeneral(null);

        const encontrados = validar(valores);
        setErrores(encontrados);
        if (Object.keys(encontrados).length > 0) return;

        setEnviando(true);
        try {
            const datos = aEntrada(valores);
            const resultado = esEdicion ? await actualizarItem(id, datos) : await crearItem(datos);
            const descripcion = `${resultado.designacion}, ${formatearDimensiones(resultado)}`;
            navegar('/inventario', {
                state: {
                    aviso: esEdicion
                        ? `Se han guardado los cambios del ítem ${descripcion}.`
                        : `Se ha incorporado el ítem ${descripcion} y ya figura en el catálogo.`
                }
            });
        } catch (error) {
            const interpretado = interpretarError(error);
            setErrores(interpretado.errores);
            if (Object.keys(interpretado.errores).length === 0) setErrorGeneral(interpretado);
        } finally {
            setEnviando(false);
        }
    }

    const titulo = esEdicion ? 'Modificar ítem' : 'Nuevo ítem';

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
                <p><Link to="/inventario">Volver al inventario</Link></p>
            </>
        );
    }

    // La API solo admite modificar un ítem disponible (apartado 5.2.6). Se
    // informa antes de que el usuario edite los datos, y no al guardarlos.
    if (esEdicion && itemOriginal && itemOriginal.estado !== 'Disponible') {
        return (
            <>
                <h1>{titulo}</h1>
                <div className="aviso aviso--atencion" role="status">
                    <p>
                        Este ítem se encuentra en estado «{itemOriginal.estado.toLowerCase()}» y no puede
                        modificarse. Solo admiten cambios los ítems disponibles.
                    </p>
                </div>
                <p><Link to="/inventario">Volver al inventario</Link></p>
            </>
        );
    }

    return (
        <>
            <p><Link to="/inventario">← Volver al inventario</Link></p>
            <h1>{titulo}</h1>

            <ResumenErrores errores={errores} etiquetas={ETIQUETAS} />
            <AvisoError error={errorGeneral} />

            <form className="formulario-con-vista" onSubmit={enviar} noValidate>
                <div className="formulario">
                    <fieldset>
                        <legend>Material</legend>
                        <div className="campo">
                            <label className="campo__etiqueta" htmlFor="materialId">
                                {ETIQUETAS.materialId}
                                <span className="campo__obligatorio" aria-hidden="true"> *</span>
                                <span className="solo-lector"> (obligatorio)</span>
                            </label>
                            <span id="materialId-ayuda" className="campo__ayuda">
                Designación normalizada de la aleación, con su norma de referencia.
              </span>
                            <select
                                id="materialId"
                                className="campo__control"
                                value={valores.materialId}
                                onChange={(evento) => cambiar('materialId')(evento.target.value)}
                                aria-invalid={errores.materialId ? 'true' : undefined}
                                aria-describedby={errores.materialId ? 'materialId-ayuda materialId-error' : 'materialId-ayuda'}
                                required
                            >
                                <option value="">Seleccione un material…</option>
                                {familias.map(([familia, lista]) => (
                                    <optgroup key={familia} label={familia}>
                                        {lista.map((material) => (
                                            <option key={material.id} value={material.id}>
                                                {material.designacion}{material.norma ? ` (${material.norma})` : ''}
                                            </option>
                                        ))}
                                    </optgroup>
                                ))}
                            </select>
                            {errores.materialId && (
                                <span id="materialId-error" className="campo__error">{errores.materialId}</span>
                            )}
                        </div>
                    </fieldset>

                    <fieldset>
                        <legend>Medidas de cada pieza</legend>
                        <p className="campo__ayuda">
                            En milímetros. Si introduce las dos dimensiones del plano en otro orden, el sistema
                            las ordena automáticamente.
                        </p>
                        <div className="formulario__fila">
                            <CampoTexto id="largoMm" etiqueta={ETIQUETAS.largoMm} valor={valores.largoMm}
                                        onChange={cambiar('largoMm')} error={errores.largoMm} inputMode="decimal" obligatorio />
                            <CampoTexto id="anchoMm" etiqueta={ETIQUETAS.anchoMm} valor={valores.anchoMm}
                                        onChange={cambiar('anchoMm')} error={errores.anchoMm} inputMode="decimal" obligatorio />
                            <CampoTexto id="espesorMm" etiqueta={ETIQUETAS.espesorMm} valor={valores.espesorMm}
                                        onChange={cambiar('espesorMm')} error={errores.espesorMm} inputMode="decimal" obligatorio />
                        </div>
                    </fieldset>

                    <fieldset>
                        <legend>Existencias</legend>
                        <div className="formulario__fila">
                            <CampoTexto id="cantidad" etiqueta={ETIQUETAS.cantidad} valor={valores.cantidad}
                                        onChange={cambiar('cantidad')} error={errores.cantidad} inputMode="numeric" obligatorio />
                            <CampoTexto id="pesoKg" etiqueta={ETIQUETAS.pesoKg} valor={valores.pesoKg}
                                        onChange={cambiar('pesoKg')} error={errores.pesoKg} inputMode="decimal"
                                        ayuda="Opcional." />
                        </div>
                        <CampoTexto id="ubicacion" etiqueta={ETIQUETAS.ubicacion} valor={valores.ubicacion}
                                    onChange={cambiar('ubicacion')} error={errores.ubicacion} maxLength={100}
                                    ayuda="Opcional. Por ejemplo, «Nave 2, estantería B»." />
                    </fieldset>

                    <fieldset
                        id="clasificacion"
                        tabIndex={-1}
                        aria-describedby={errores.clasificacion ? 'clasificacion-error' : undefined}
                        aria-invalid={errores.clasificacion ? 'true' : undefined}
                    >
                        <legend>
                            {ETIQUETAS.clasificacion}
                            <span className="campo__obligatorio" aria-hidden="true"> *</span>
                            <span className="solo-lector"> (obligatorio)</span>
                        </legend>
                        {CLASIFICACIONES.map((opcion) => (
                            <label key={opcion.valor} className="casilla">
                                <input
                                    type="radio"
                                    name="clasificacion"
                                    value={opcion.valor}
                                    checked={valores.clasificacion === String(opcion.valor)}
                                    onChange={(evento) => cambiar('clasificacion')(evento.target.value)}
                                />
                                <span><strong>{opcion.nombre}:</strong> {opcion.descripcion}</span>
                            </label>
                        ))}
                        {errores.clasificacion && (
                            <span id="clasificacion-error" className="campo__error">{errores.clasificacion}</span>
                        )}
                    </fieldset>

                    <div className="formulario__acciones">
                        <button type="submit" className="boton boton--principal" disabled={enviando}>
                            {enviando ? 'Guardando…' : esEdicion ? 'Guardar cambios' : 'Incorporar al inventario'}
                        </button>
                        <Link to="/inventario" className="boton">Cancelar</Link>
                    </div>
                </div>

                <aside className="formulario-con-vista__vista" aria-label="Vista previa de la pieza">
                    <h2 className="tarjeta__titulo">Vista previa</h2>
                    <EsquemaDimensional
                        largoMm={interpretarDecimal(valores.largoMm)}
                        anchoMm={interpretarDecimal(valores.anchoMm)}
                        espesorMm={interpretarDecimal(valores.espesorMm)}
                    />
                </aside>
            </form>
        </>
    );
}