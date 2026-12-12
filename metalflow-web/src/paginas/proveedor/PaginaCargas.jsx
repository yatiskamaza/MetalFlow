import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { cargarArchivo, listarCargas } from '../../api/cargas.js';
import { interpretarError } from '../../api/cliente.js';
import useSesion from '../../autenticacion/useSesion.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { descargarArchivo, generarCsv } from '../../utilidades/csv.js';
import { formatearFechaHora, formatearNumero, formatearTamano } from '../../utilidades/formato.js';

/** Límite de tamaño del archivo (CargaInventario.MaximoBytes en la API). */
const TAMANO_MAXIMO = 2 * 1024 * 1024;

/** Columnas del archivo (Tabla 27), en el orden de la plantilla. */
const COLUMNAS = [
    { nombre: 'material', obligatoria: true, contenido: 'Designación de la aleación. Se admiten las denominaciones equivalentes habituales (por ejemplo, 304 o 1.4301 para AISI 304).' },
    { nombre: 'largo', obligatoria: true, contenido: 'Una de las dos dimensiones del plano. El orden entre largo y ancho es indiferente.' },
    { nombre: 'ancho', obligatoria: true, contenido: 'La otra dimensión del plano.' },
    { nombre: 'espesor', obligatoria: true, contenido: 'Espesor de la pieza.' },
    { nombre: 'unidad', obligatoria: false, contenido: 'mm, cm o m. Si se omite, milímetros.' },
    { nombre: 'cantidad', obligatoria: true, contenido: 'Número entero de piezas.' },
    { nombre: 'clasificacion', obligatoria: true, contenido: 'excedente o subproducto.' },
    { nombre: 'peso_kg', obligatoria: false, contenido: 'Peso total, en kilogramos.' },
    { nombre: 'ubicacion', obligatoria: false, contenido: 'Ubicación en el almacén.' }
];

/** Plantilla descargable: cabecera y una fila de ejemplo. */
function descargarPlantilla() {
    descargarArchivo('plantilla-carga-metalflow.csv', generarCsv([
        COLUMNAS.map((columna) => columna.nombre),
        ['S235JR', '1200', '800', '6', 'mm', '3', 'excedente', '45,2', 'Nave 2, estantería B']
    ]));
}

/** Comprobaciones previas al envío, que evitan subir un archivo que la API rechazaría. */
function comprobarArchivo(archivo) {
    if (!archivo) return 'Seleccione el archivo CSV que desea cargar.';
    if (!archivo.name.toLowerCase().endsWith('.csv')) return 'Solo se admiten archivos con extensión .csv.';
    if (archivo.size === 0) return 'El archivo está vacío.';
    if (archivo.size > TAMANO_MAXIMO) {
        return `El archivo ocupa ${formatearTamano(archivo.size)} y el máximo admitido es de 2 MB.`;
    }
    return null;
}

/**
 * Carga masiva del inventario (CU-03) e historial de cargas (CU-05).
 *
 * El archivo se envía y procesa en una única petición síncrona (apartado
 * 4.4.4): al concluir, la interfaz presenta directamente el informe de la
 * carga. Las comprobaciones previas de extensión y tamaño anticipan los
 * rechazos más frecuentes sin esperar al servidor; las demás condiciones de
 * admisibilidad (columnas, número de filas y codificación) solo puede
 * evaluarlas la API, y la interfaz presenta su motivo (CU-03, E2).
 */
export default function PaginaCargas() {
    useTituloDocumento('Carga masiva');

    const { sesion } = useSesion();
    const navegar = useNavigate();
    const campoArchivo = useRef(null);

    const [archivo, setArchivo] = useState(null);
    const [errorArchivo, setErrorArchivo] = useState(null);
    const [errorEnvio, setErrorEnvio] = useState(null);
    const [fase, setFase] = useState(null); // null | 'subiendo' | 'procesando'
    const [progreso, setProgreso] = useState(0);

    const [cargas, setCargas] = useState([]);
    const [cargandoHistorial, setCargandoHistorial] = useState(true);
    const [errorHistorial, setErrorHistorial] = useState(null);

    useEffect(() => {
        let vigente = true;
        listarCargas()
            .then((datos) => { if (vigente) setCargas(datos); })
            .catch((error) => { if (vigente) setErrorHistorial(interpretarError(error)); })
            .finally(() => { if (vigente) setCargandoHistorial(false); });
        return () => { vigente = false; };
    }, []);

    function seleccionar(evento) {
        const elegido = evento.target.files?.[0] ?? null;
        setArchivo(elegido);
        setErrorArchivo(null);
        setErrorEnvio(null);
    }

    async function enviar(evento) {
        evento.preventDefault();
        setErrorEnvio(null);

        const problema = comprobarArchivo(archivo);
        setErrorArchivo(problema);
        if (problema) {
            campoArchivo.current?.focus();
            return;
        }

        setFase('subiendo');
        setProgreso(0);
        try {
            const informe = await cargarArchivo(archivo, (porcentaje) => {
                setProgreso(porcentaje);
                if (porcentaje >= 100) setFase('procesando');
            });
            navegar(`/cargas/${informe.id}`, { state: { informe, recienCargada: true } });
        } catch (error) {
            setErrorEnvio(interpretarError(error));
            setFase(null);
        }
    }

    const enCurso = fase !== null;
    const habilitada = sesion.empresaVerificada;

    return (
        <>
            <h1>Carga masiva</h1>
            <p className="texto-suave">
                Incorpore su inventario desde un archivo CSV exportado de su hoja de cálculo. Las filas
                correctas se incorporan y las que presentan errores se detallan en un informe, sin que
                impidan la carga de las demás.
            </p>

            <section className="tarjeta" aria-labelledby="titulo-nueva-carga">
                <h2 id="titulo-nueva-carga">Nueva carga</h2>

                <details className="desplegable">
                    <summary>Formato del archivo</summary>
                    <div className="desplegable__contenido">
                        <p>
                            La primera fila debe contener los nombres de las columnas. No se distinguen
                            mayúsculas ni tildes, y las columnas adicionales se ignoran. Se admiten la coma y el
                            punto y coma como separador, y los formatos «CSV UTF-8» y «CSV (delimitado por comas)»
                            de la hoja de cálculo.
                        </p>
                        <div className="tabla-contenedor" role="region" aria-label="Columnas del archivo" tabIndex={0}>
                            <table className="tabla">
                                <thead>
                                <tr>
                                    <th scope="col">Columna</th>
                                    <th scope="col">Obligatoria</th>
                                    <th scope="col">Contenido</th>
                                </tr>
                                </thead>
                                <tbody>
                                {COLUMNAS.map((columna) => (
                                    <tr key={columna.nombre}>
                                        <td><code>{columna.nombre}</code></td>
                                        <td>{columna.obligatoria ? 'Sí' : 'No'}</td>
                                        <td>{columna.contenido}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                        <p className="desplegable__pie">
                            <button type="button" className="boton boton--pequeno" onClick={descargarPlantilla}>
                                Descargar plantilla
                            </button>
                        </p>
                    </div>
                </details>

                {!habilitada && (
                    <p className="texto-suave">
                        La carga de material estará disponible cuando su empresa haya sido verificada.
                    </p>
                )}

                <AvisoError error={errorEnvio} />

                <form className="formulario" onSubmit={enviar} noValidate>
                    <div className="campo">
                        <label className="campo__etiqueta" htmlFor="archivo">Archivo CSV</label>
                        <span id="archivo-ayuda" className="campo__ayuda">
                            Máximo 2 MB y 5.000 filas. Cada carga añade sus filas como piezas nuevas: si vuelve a
                            cargar un archivo ya procesado, el material quedará duplicado.
                        </span>
                        <input
                            ref={campoArchivo}
                            id="archivo"
                            type="file"
                            accept=".csv,text/csv"
                            className="campo__archivo"
                            onChange={seleccionar}
                            disabled={!habilitada || enCurso}
                            aria-invalid={errorArchivo ? 'true' : undefined}
                            aria-describedby={errorArchivo ? 'archivo-ayuda archivo-error' : 'archivo-ayuda'}
                        />
                        {archivo && !errorArchivo && (
                            <span className="campo__ayuda">
                                Seleccionado: {archivo.name} ({formatearTamano(archivo.size)})
                            </span>
                        )}
                        {errorArchivo && <span id="archivo-error" className="campo__error">{errorArchivo}</span>}
                    </div>

                    <div>
                        <button type="submit" className="boton boton--principal" disabled={!habilitada || enCurso}>
                            {enCurso ? 'Cargando…' : 'Cargar archivo'}
                        </button>
                    </div>

                    <p role="status" className="texto-suave">
                        {fase === 'subiendo' && `Enviando el archivo… ${progreso} %`}
                        {fase === 'procesando' && 'Procesando el archivo. Esta operación puede tardar unos segundos.'}
                    </p>
                </form>
            </section>

            <section className="tarjeta" aria-labelledby="titulo-historial">
                <h2 id="titulo-historial">Historial de cargas</h2>

                {cargandoHistorial && <p role="status">Cargando el historial…</p>}
                {!cargandoHistorial && errorHistorial && <AvisoError error={errorHistorial} />}
                {!cargandoHistorial && !errorHistorial && cargas.length === 0 && (
                    <p className="texto-suave">Aún no ha realizado ninguna carga.</p>
                )}

                {!cargandoHistorial && !errorHistorial && cargas.length > 0 && (
                    <div className="tabla-contenedor" role="region" aria-label="Tabla de cargas realizadas" tabIndex={0}>
                        <table className="tabla">
                            <caption className="solo-lector">Cargas realizadas por su empresa, de la más reciente a la más antigua.</caption>
                            <thead>
                            <tr>
                                <th scope="col">Fecha</th>
                                <th scope="col">Archivo</th>
                                <th scope="col" className="tabla__numero">Filas</th>
                                <th scope="col" className="tabla__numero">Incorporadas</th>
                                <th scope="col" className="tabla__numero">Rechazadas</th>
                                <th scope="col" className="tabla__numero">Éxito</th>
                                <th scope="col"><span className="solo-lector">Informe</span></th>
                            </tr>
                            </thead>
                            <tbody>
                            {cargas.map((carga) => (
                                <tr key={carga.id}>
                                    <td className="tabla__sin-salto">{formatearFechaHora(carga.fechaCarga)}</td>
                                    <td>{carga.nombreArchivo}</td>
                                    <td className="tabla__numero">{formatearNumero(carga.filasTotales)}</td>
                                    <td className="tabla__numero">{formatearNumero(carga.filasValidas)}</td>
                                    <td className="tabla__numero">{formatearNumero(carga.filasRechazadas)}</td>
                                    <td className="tabla__numero">{formatearNumero(carga.tasaExito)} %</td>
                                    <td>
                                        <div className="tabla__acciones">
                                            <Link to={`/cargas/${carga.id}`} className="boton boton--pequeno"
                                                  aria-label={`Ver informe de ${carga.nombreArchivo}, ${formatearFechaHora(carga.fechaCarga)}`}>
                                                Ver informe
                                            </Link>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </>
    );
}