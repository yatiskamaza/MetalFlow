import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { obtenerInforme } from '../../api/cargas.js';
import { interpretarError } from '../../api/cliente.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { descargarArchivo, generarCsv } from '../../utilidades/csv.js';
import { formatearFechaHora, formatearNumero } from '../../utilidades/formato.js';

/**
 * Categorías de incidencia que registra el micro-ETL (apartado 5.3.3), con el
 * texto con que se presentan al usuario.
 */
const TIPOS_DE_ERROR = {
    Obligatorio: 'Campo obligatorio ausente',
    Formato: 'Formato no válido',
    Rango: 'Valor fuera de rango',
    MaterialNoReconocido: 'Material no reconocido',
    ClasificacionNoValida: 'Clasificación no válida'
};

const textoTipo = (tipo) => TIPOS_DE_ERROR[tipo] ?? tipo;

/** Nombre del archivo descargado: «informe-inventario-marzo-2026-12-05.csv». */
function nombreDelInforme(informe) {
    const base = informe.nombreArchivo.replace(/\.csv$/i, '').replace(/[^\w.-]+/g, '-');
    const fecha = new Date(informe.fechaCarga).toISOString().slice(0, 10);
    return `informe-${base}-${fecha}.csv`;
}

/**
 * Descarga del informe (CU-05, paso 5). El archivo se genera en el navegador a
 * partir del informe ya recibido, por lo que la API no necesita un extremo
 * específico: el contenido es el mismo, solo cambia su presentación.
 */
function descargarInforme(informe) {
    const filas = [
        ['Archivo', informe.nombreArchivo],
        ['Fecha de carga', formatearFechaHora(informe.fechaCarga)],
        ['Filas procesadas', informe.filasTotales],
        ['Filas incorporadas', informe.filasValidas],
        ['Filas rechazadas', informe.filasRechazadas],
        ['Tasa de éxito (%)', formatearNumero(informe.tasaExito)],
        [],
        ['Fila', 'Campo', 'Valor original', 'Tipo de error', 'Mensaje'],
        ...informe.incidencias.map((incidencia) => [
            incidencia.numeroFila,
            incidencia.campo,
            incidencia.valorOriginal ?? '',
            textoTipo(incidencia.tipoError),
            incidencia.mensaje
        ])
    ];
    descargarArchivo(nombreDelInforme(informe), generarCsv(filas));
}

/**
 * Informe de una carga (CU-05): recuento de filas y detalle de cada incidencia.
 *
 * Tras una carga, la página recibe el informe que la propia API devolvió y no
 * lo vuelve a solicitar. Al acceder desde el historial o por su dirección, lo
 * consulta a la API, que comprueba que la carga pertenece a la empresa.
 *
 * El contenido se identifica por la carga, de modo que al pasar de un informe
 * a otro el estado se reinicia en lugar de mostrar brevemente el anterior.
 */
export default function PaginaInformeCarga() {
    const { id } = useParams();
    return <InformeCarga key={id} id={id} />;
}

function InformeCarga({ id }) {
    useTituloDocumento('Informe de carga');

    const ubicacion = useLocation();
    const recibido = ubicacion.state?.informe?.id === id ? ubicacion.state.informe : null;
    const recienCargada = Boolean(recibido && ubicacion.state?.recienCargada);

    const [informe, setInforme] = useState(recibido);
    const [cargando, setCargando] = useState(!recibido);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (recibido) return undefined;
        let vigente = true;
        obtenerInforme(id)
            .then((datos) => { if (vigente) setInforme(datos); })
            .catch((causa) => { if (vigente) setError(interpretarError(causa)); })
            .finally(() => { if (vigente) setCargando(false); });
        return () => { vigente = false; };
    }, [id, recibido]);

    if (cargando) {
        return (
            <>
                <h1>Informe de carga</h1>
                <p role="status">Cargando el informe…</p>
            </>
        );
    }

    if (error) {
        return (
            <>
                <h1>Informe de carga</h1>
                <AvisoError error={error} />
                <p><Link to="/cargas">Volver a la carga masiva</Link></p>
            </>
        );
    }

    const sinIncidencias = informe.incidencias.length === 0;

    return (
        <>
            <p><Link to="/cargas">← Volver a la carga masiva</Link></p>

            <div className="cabecera-pagina">
                <div>
                    <h1>Informe de carga</h1>
                    <p className="texto-suave">
                        {informe.nombreArchivo} · {formatearFechaHora(informe.fechaCarga)}
                    </p>
                </div>
                <button type="button" className="boton" onClick={() => descargarInforme(informe)}>
                    Descargar informe
                </button>
            </div>

            {recienCargada && informe.filasValidas > 0 && (
                <div className="aviso aviso--exito" role="status">
                    <p>
                        Carga completada: se han incorporado {formatearNumero(informe.filasValidas)} ítems a
                        su inventario{informe.filasRechazadas > 0
                        ? ` y se han rechazado ${formatearNumero(informe.filasRechazadas)} filas, que se detallan a continuación.`
                        : '.'}
                    </p>
                </div>
            )}
            {recienCargada && informe.filasValidas === 0 && (
                <div className="aviso aviso--atencion" role="status">
                    <p>
                        Ninguna fila del archivo se ha podido incorporar. Revise las incidencias, corrija el
                        archivo y vuelva a cargarlo.
                    </p>
                </div>
            )}

            <dl className="indicadores">
                <div className="indicador">
                    <dt>Filas procesadas</dt>
                    <dd>{formatearNumero(informe.filasTotales)}</dd>
                </div>
                <div className="indicador indicador--exito">
                    <dt>Incorporadas</dt>
                    <dd>{formatearNumero(informe.filasValidas)}</dd>
                </div>
                <div className="indicador indicador--error">
                    <dt>Rechazadas</dt>
                    <dd>{formatearNumero(informe.filasRechazadas)}</dd>
                </div>
                <div className="indicador">
                    <dt>Tasa de éxito</dt>
                    <dd>{formatearNumero(informe.tasaExito)} %</dd>
                </div>
            </dl>

            <section className="tarjeta" aria-labelledby="titulo-incidencias">
                <h2 id="titulo-incidencias">Incidencias</h2>

                {sinIncidencias ? (
                    <p>Todas las filas se han incorporado sin incidencias.</p>
                ) : (
                    <>
                        <p className="texto-suave">
                            El número de fila es el de la hoja de cálculo, contando la cabecera como fila 1. Una
                            fila puede presentar varias incidencias.
                        </p>
                        <div className="tabla-contenedor" role="region" aria-label="Incidencias de la carga" tabIndex={0}>
                            <table className="tabla">
                                <caption className="solo-lector">
                                    {informe.incidencias.length} incidencias en {informe.filasRechazadas} filas rechazadas.
                                </caption>
                                <thead>
                                <tr>
                                    <th scope="col" className="tabla__numero">Fila</th>
                                    <th scope="col">Campo</th>
                                    <th scope="col">Valor original</th>
                                    <th scope="col">Tipo</th>
                                    <th scope="col">Mensaje</th>
                                </tr>
                                </thead>
                                <tbody>
                                {informe.incidencias.map((incidencia, indice) => (
                                    <tr key={`${incidencia.numeroFila}-${incidencia.campo}-${indice}`}>
                                        <td className="tabla__numero">{incidencia.numeroFila}</td>
                                        <td><code>{incidencia.campo}</code></td>
                                        <td>
                                            {incidencia.valorOriginal
                                                ? incidencia.valorOriginal
                                                : <span className="texto-suave">(vacío)</span>}
                                        </td>
                                        <td className="tabla__sin-salto">{textoTipo(incidencia.tipoError)}</td>
                                        <td>{incidencia.mensaje}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </section>

            {informe.filasValidas > 0 && (
                <p className="seccion-panel">
                    <Link to="/inventario">Ver el material incorporado en «Mi inventario»</Link>
                </p>
            )}
        </>
    );
}