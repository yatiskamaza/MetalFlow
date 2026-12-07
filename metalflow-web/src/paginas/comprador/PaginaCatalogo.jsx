import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { buscarEnCatalogo } from '../../api/catalogo.js';
import { interpretarError } from '../../api/cliente.js';
import { listarMateriales } from '../../api/materiales.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import CampoTexto from '../../componentes/CampoTexto.jsx';
import EsquemaDimensional from '../../componentes/EsquemaDimensional.jsx';
import Paginacion from '../../componentes/Paginacion.jsx';
import ResumenErrores from '../../componentes/ResumenErrores.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import {
    decimalesDe,
    formatearDimensiones,
    formatearFecha,
    formatearNumero,
    formatearPrecio,
    interpretarDecimal
} from '../../utilidades/formato.js';

/**
 * Correspondencia entre los parámetros de la dirección de la página y los
 * criterios de la API. La dirección emplea los nombres de la interfaz
 * («dimensión mayor» y «dimensión menor»); la API conserva largo y ancho, que
 * por la convención de orientación designan la mayor y la menor de las dos
 * dimensiones del plano (apartado 5.2.6).
 */
const PARAMETROS = {
    familia: 'familia',
    material: 'materialId',
    espesorMin: 'espesorMinimo',
    espesorMax: 'espesorMaximo',
    mayorMin: 'largoMinimo',
    mayorMax: 'largoMaximo',
    menorMin: 'anchoMinimo',
    menorMax: 'anchoMaximo',
    localidad: 'localidad',
    pagina: 'pagina'
};

const RANGOS = [
    { titulo: 'Espesor (mm)', minimo: 'espesorMin', maximo: 'espesorMax' },
    { titulo: 'Dimensión mayor (mm)', minimo: 'mayorMin', maximo: 'mayorMax' },
    { titulo: 'Dimensión menor (mm)', minimo: 'menorMin', maximo: 'menorMax' }
];

const ETIQUETAS = {
    familia: 'Familia',
    material: 'Material',
    espesorMin: 'Espesor mínimo',
    espesorMax: 'Espesor máximo',
    mayorMin: 'Dimensión mayor mínima',
    mayorMax: 'Dimensión mayor máxima',
    menorMin: 'Dimensión menor mínima',
    menorMax: 'Dimensión menor máxima',
    localidad: 'Localidad'
};

const CAMPOS_NUMERICOS = ['espesorMin', 'espesorMax', 'mayorMin', 'mayorMax', 'menorMin', 'menorMax'];
const MAXIMO_DIMENSION = 99999.99;

/** Parámetros de la dirección → valores del formulario. */
function aFormulario(parametros) {
    const valores = {};
    for (const clave of Object.keys(ETIQUETAS)) {
        const valor = parametros.get(clave) ?? '';
        valores[clave] = CAMPOS_NUMERICOS.includes(clave) ? valor.replace('.', ',') : valor;
    }
    return valores;
}

/** Parámetros de la dirección → criterios de la API. */
function aCriterios(parametros) {
    const criterios = {};
    for (const [clave, criterio] of Object.entries(PARAMETROS)) {
        const valor = parametros.get(clave);
        if (valor) criterios[criterio] = valor;
    }
    return criterios;
}

/**
 * Validación de los criterios antes de la búsqueda (CU-07, E2). La API
 * vuelve a comprobar la coherencia de los rangos.
 */
function validar(valores) {
    const errores = {};

    for (const campo of CAMPOS_NUMERICOS) {
        const texto = valores[campo].trim();
        if (!texto) continue;
        const numero = interpretarDecimal(texto);
        if (numero === null) errores[campo] = 'Escriba un número, con coma o punto para los decimales.';
        else if (decimalesDe(texto) > 2) errores[campo] = 'Admite un máximo de dos decimales.';
        else if (numero <= 0) errores[campo] = 'Debe ser mayor que cero.';
        else if (numero > MAXIMO_DIMENSION) errores[campo] = 'El valor es demasiado elevado.';
    }

    for (const { minimo, maximo } of RANGOS) {
        if (errores[minimo] || errores[maximo]) continue;
        const min = interpretarDecimal(valores[minimo]);
        const max = interpretarDecimal(valores[maximo]);
        if (min !== null && max !== null && min > max) {
            errores[maximo] = 'El valor máximo no puede ser inferior al mínimo.';
        }
    }

    if (valores.localidad.trim().length > 100) errores.localidad = 'Admite un máximo de 100 caracteres.';
    return errores;
}

/** Valores del formulario → parámetros de la dirección (sin los vacíos). */
function aParametros(valores) {
    const parametros = new URLSearchParams();
    for (const clave of Object.keys(ETIQUETAS)) {
        const valor = valores[clave].trim();
        if (!valor) continue;
        parametros.set(clave, CAMPOS_NUMERICOS.includes(clave) ? String(interpretarDecimal(valor)) : valor);
    }
    return parametros;
}

/**
 * Búsqueda paramétrica del catálogo (CU-07).
 *
 * Los criterios se reflejan en la dirección de la página. De este modo, al
 * volver desde el detalle de un ítem se recuperan la búsqueda y la página de
 * resultados en que se encontraba el usuario, y una búsqueda puede guardarse
 * o compartirse como enlace. La búsqueda se lanza al enviar el formulario y
 * no con cada pulsación, porque cada consulta se resuelve en el servidor.
 *
 * Sin criterios, se presenta el catálogo completo paginado (CU-07, E3).
 */
export default function PaginaCatalogo() {
    useTituloDocumento('Buscar material');

    const [parametros, setParametros] = useSearchParams();
    const clave = parametros.toString();

    const [materiales, setMateriales] = useState([]);
    const [resultado, setResultado] = useState({ clave: null, datos: null, error: null });
    const tituloResultados = useRef(null);

    useEffect(() => {
        let vigente = true;
        listarMateriales()
            .then((datos) => { if (vigente) setMateriales(datos); })
            .catch(() => { /* Sin catálogo de materiales, la búsqueda sigue disponible por dimensiones. */ });
        return () => { vigente = false; };
    }, []);

    useEffect(() => {
        let vigente = true;
        buscarEnCatalogo(aCriterios(new URLSearchParams(clave)))
            .then((datos) => { if (vigente) setResultado({ clave, datos, error: null }); })
            .catch((error) => { if (vigente) setResultado({ clave, datos: null, error: interpretarError(error) }); });
        return () => { vigente = false; };
    }, [clave]);

    // La respuesta corresponde siempre a una búsqueda concreta: mientras no
    // llega la de la búsqueda actual, se considera en curso.
    const cargando = resultado.clave !== clave;

    function buscar(nuevos) {
        setParametros(nuevos);
    }

    function cambiarPagina(pagina) {
        const nuevos = new URLSearchParams(parametros);
        nuevos.set('pagina', String(pagina));
        setParametros(nuevos);
        tituloResultados.current?.focus();
    }

    const datos = cargando ? null : resultado.datos;
    const hayFiltros = [...parametros.keys()].some((k) => k !== 'pagina');

    return (
        <>
            <h1>Buscar material</h1>
            <p className="texto-suave">
                Indique el material y las dimensiones que necesita. Todos los criterios son opcionales y
                se combinan entre sí.
            </p>

            <div className="busqueda">
                <FormularioBusqueda
                    key={clave}
                    inicial={aFormulario(parametros)}
                    materiales={materiales}
                    onBuscar={buscar}
                    hayFiltros={hayFiltros}
                />

                <section className="busqueda__resultados" aria-labelledby="titulo-resultados">
                    <h2 id="titulo-resultados" tabIndex={-1} ref={tituloResultados} className="busqueda__titulo">
                        Resultados
                    </h2>

                    <div aria-live="polite">
                        {cargando && <p>Buscando…</p>}
                        {!cargando && datos && (
                            <p className="texto-suave">
                                {datos.totalRegistros === 0
                                    ? 'Ninguna pieza cumple los criterios indicados.'
                                    : `${formatearNumero(datos.totalRegistros)} ${datos.totalRegistros === 1 ? 'pieza encontrada' : 'piezas encontradas'}, de la incorporación más reciente a la más antigua.`}
                            </p>
                        )}
                    </div>

                    {!cargando && resultado.error && <AvisoError error={resultado.error} />}

                    {!cargando && datos?.totalRegistros === 0 && (
                        <div className="tarjeta">
                            <p>
                                No hay material disponible que cumpla todos los criterios a la vez. Pruebe a ampliar
                                los rangos de medidas o a quitar alguno de los filtros.
                            </p>
                        </div>
                    )}

                    {!cargando && datos?.resultados.length > 0 && (
                        <>
                            <ul className="resultados">
                                {datos.resultados.map((item) => (
                                    <li key={item.id}>
                                        <TarjetaResultado item={item} />
                                    </li>
                                ))}
                            </ul>
                            <Paginacion
                                pagina={datos.pagina}
                                totalPaginas={datos.totalPaginas}
                                onCambiar={cambiarPagina}
                                etiqueta="Páginas de resultados"
                            />
                        </>
                    )}
                </section>
            </div>
        </>
    );
}

/** Formulario de criterios. Se reinicia con cada búsqueda a partir de la dirección. */
function FormularioBusqueda({ inicial, materiales, onBuscar, hayFiltros }) {
    const [valores, setValores] = useState(inicial);
    const [errores, setErrores] = useState({});

    const familias = useMemo(
        () => [...new Set(materiales.map((material) => material.familia))],
        [materiales]
    );
    const materialesDeFamilia = valores.familia
        ? materiales.filter((material) => material.familia === valores.familia)
        : materiales;

    const cambiar = (campo) => (valor) => setValores((previos) => ({ ...previos, [campo]: valor }));

    function cambiarFamilia(familia) {
        setValores((previos) => {
            const material = materiales.find((m) => String(m.id) === previos.material);
            const conserva = !familia || material?.familia === familia;
            return { ...previos, familia, material: conserva ? previos.material : '' };
        });
    }

    function enviar(evento) {
        evento.preventDefault();
        const encontrados = validar(valores);
        setErrores(encontrados);
        if (Object.keys(encontrados).length > 0) return;
        onBuscar(aParametros(valores));
    }

    return (
        <aside className="busqueda__filtros tarjeta" aria-labelledby="titulo-filtros">
            <h2 id="titulo-filtros" className="tarjeta__titulo">Criterios de búsqueda</h2>
            <ResumenErrores errores={errores} etiquetas={ETIQUETAS} />

            <form className="formulario" onSubmit={enviar} noValidate role="search">
                <div className="campo">
                    <label className="campo__etiqueta" htmlFor="familia">{ETIQUETAS.familia}</label>
                    <select id="familia" className="campo__control" value={valores.familia}
                            onChange={(evento) => cambiarFamilia(evento.target.value)}>
                        <option value="">Todas</option>
                        {familias.map((familia) => <option key={familia} value={familia}>{familia}</option>)}
                    </select>
                </div>

                <div className="campo">
                    <label className="campo__etiqueta" htmlFor="material">{ETIQUETAS.material}</label>
                    <select id="material" className="campo__control" value={valores.material}
                            onChange={(evento) => cambiar('material')(evento.target.value)}>
                        <option value="">Todos</option>
                        {materialesDeFamilia.map((material) => (
                            <option key={material.id} value={material.id}>{material.designacion}</option>
                        ))}
                    </select>
                </div>

                {RANGOS.map(({ titulo, minimo, maximo }) => (
                    <fieldset key={minimo} className="rango">
                        <legend>{titulo}</legend>
                        <div className="rango__campos">
                            <CampoTexto id={minimo} etiqueta="Desde" valor={valores[minimo]}
                                        onChange={cambiar(minimo)} error={errores[minimo]} inputMode="decimal"
                                        aria-label={ETIQUETAS[minimo]} />
                            <CampoTexto id={maximo} etiqueta="Hasta" valor={valores[maximo]}
                                        onChange={cambiar(maximo)} error={errores[maximo]} inputMode="decimal"
                                        aria-label={ETIQUETAS[maximo]} />
                        </div>
                    </fieldset>
                ))}

                <CampoTexto id="localidad" etiqueta={ETIQUETAS.localidad} valor={valores.localidad}
                            onChange={cambiar('localidad')} error={errores.localidad} maxLength={100}
                            ayuda="Localidad de la empresa proveedora, escrita completa." />

                <div className="formulario__acciones">
                    <button type="submit" className="boton boton--principal">Buscar</button>
                    {hayFiltros && (
                        <button type="button" className="boton" onClick={() => onBuscar(new URLSearchParams())}>
                            Quitar filtros
                        </button>
                    )}
                </div>
            </form>
        </aside>
    );
}

/** Un ítem en la lista de resultados. */
function TarjetaResultado({ item }) {
    const ubicacion = useLocation();
    const comercial = item.titulo !== null && item.titulo !== undefined;

    return (
        <article className="resultado tarjeta">
            <div className="resultado__esquema" aria-hidden="true">
                <EsquemaDimensional largoMm={item.largoMm} anchoMm={item.anchoMm} espesorMm={item.espesorMm} compacto />
            </div>
            <div className="resultado__datos">
                <h3 className="resultado__titulo">
                    <Link to={`/catalogo/${item.id}`} state={{ busqueda: ubicacion.search }}>
                        {item.designacion} · {formatearDimensiones(item)}
                    </Link>
                </h3>
                <p className="resultado__linea">
                    {item.familia} · {item.clasificacion} · {formatearNumero(item.cantidad)}{' '}
                    {item.cantidad === 1 ? 'unidad' : 'unidades'}
                </p>
                <p className="resultado__linea texto-suave">
                    {item.empresaProveedora}
                    {item.empresaVerificada && <span className="etiqueta etiqueta--verificada">Verificada</span>}
                    {' '}· {item.localidad} · Alta el {formatearFecha(item.fechaAlta)}
                </p>
                {comercial && (
                    <p className="resultado__comercial">
                        <span>{item.titulo}</span>
                        <strong>{formatearPrecio(item.precio)}</strong>
                    </p>
                )}
            </div>
        </article>
    );
}