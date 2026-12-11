import { useEffect, useMemo, useState } from 'react';
import { listarReservasSupervision } from '../../api/administracion.js';
import { interpretarError } from '../../api/cliente.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import EtiquetaEstado from '../../componentes/EtiquetaEstado.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { formatearFechaHora, formatearNumero } from '../../utilidades/formato.js';

const FILTROS = [
    { valor: 'Todas', texto: 'Todas', estado: null },
    { valor: 'Pendientes', texto: 'Pendientes', estado: 'Pendiente' },
    { valor: 'Confirmadas', texto: 'Confirmadas', estado: 'Confirmada' },
    { valor: 'Canceladas', texto: 'Canceladas', estado: 'Cancelada' },
    { valor: 'Expiradas', texto: 'Expiradas', estado: 'Expirada' }
];

/** Consulta las reservas e indica el instante de la consulta, para calcular las vencidas. */
async function consultarReservas() {
    try {
        return { datos: await listarReservasSupervision(), error: null, ahora: Date.now() };
    } catch (error) {
        return { datos: null, error: interpretarError(error), ahora: Date.now() };
    }
}

/**
 * Supervisión de las reservas de la plataforma (CU-11, paso 5).
 *
 * La relación omite los datos de contacto de las partes: el administrador
 * supervisa la actividad sin intervenir en la relación comercial entre las
 * empresas (apartado 4.8), y la página no ofrece operación alguna sobre las
 * reservas.
 *
 * Además del volumen de reservas, se presenta su desenlace: la proporción de
 * las reservas concluidas que terminaron en una operación confirmada. La
 * distinción entre confirmación, cancelación y expiración es precisamente la
 * que permite apreciarlo (apartado 5.5.4).
 */
export default function PaginaSupervisionReservas() {
    useTituloDocumento('Supervisión de reservas');

    const [consulta, setConsulta] = useState({ cargando: true, datos: [], error: null, ahora: 0 });
    const [filtro, setFiltro] = useState('Todas');

    useEffect(() => {
        let vigente = true;
        consultarReservas().then(({ datos, error, ahora }) => {
            if (vigente) setConsulta({ cargando: false, datos: datos ?? [], error, ahora });
        });
        return () => { vigente = false; };
    }, []);

    async function reintentar() {
        setConsulta((previa) => ({ ...previa, cargando: true }));
        const { datos, error, ahora } = await consultarReservas();
        setConsulta({ cargando: false, datos: datos ?? [], error, ahora });
    }

    const { cargando, datos: reservas, error, ahora } = consulta;

    const recuentos = useMemo(() => {
        const total = { Todas: reservas.length };
        for (const { valor, estado } of FILTROS) {
            if (estado) total[valor] = reservas.filter((reserva) => reserva.estado === estado).length;
        }
        return total;
    }, [reservas]);

    const concluidas = recuentos.Confirmadas + recuentos.Canceladas + recuentos.Expiradas;
    const estadoFiltro = FILTROS.find((f) => f.valor === filtro).estado;
    const visibles = estadoFiltro ? reservas.filter((reserva) => reserva.estado === estadoFiltro) : reservas;

    return (
        <>
            <h1>Supervisión de reservas</h1>
            <p className="texto-suave">
                Reservas formalizadas en la plataforma y su desenlace. Los datos de contacto de las empresas
                no se muestran: la relación comercial corresponde a las partes.
            </p>

            {cargando && <p role="status">Cargando las reservas…</p>}

            {!cargando && error && (
                <>
                    <AvisoError error={error} />
                    <button type="button" className="boton" onClick={reintentar}>Reintentar</button>
                </>
            )}

            {!cargando && !error && reservas.length === 0 && (
                <div className="tarjeta">
                    <p>Aún no se ha formalizado ninguna reserva.</p>
                </div>
            )}

            {!cargando && !error && reservas.length > 0 && (
                <>
                    <p className="supervision__resumen">
                        {concluidas === 0
                            ? 'Ninguna reserva ha concluido todavía.'
                            : `De las ${formatearNumero(concluidas)} reservas concluidas, ${formatearNumero(recuentos.Confirmadas)} ` +
                            `terminaron en una operación confirmada (${formatearNumero(Math.round((recuentos.Confirmadas / concluidas) * 100))} %).`}
                    </p>

                    <div className="filtros" role="group" aria-label="Filtrar las reservas por estado">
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
                        <p className="texto-suave">No hay reservas en este estado.</p>
                    ) : (
                        <div className="tabla-contenedor" role="region" aria-label="Reservas" tabIndex={0}>
                            <table className="tabla">
                                <caption className="solo-lector">
                                    Reservas de la plataforma: {visibles.length}
                                    {estadoFiltro ? `, ${filtro.toLowerCase()}` : ''}, de la más reciente a la más antigua.
                                </caption>
                                <thead>
                                <tr>
                                    <th scope="col">Material</th>
                                    <th scope="col">Empresa proveedora</th>
                                    <th scope="col">Empresa compradora</th>
                                    <th scope="col">Formalizada</th>
                                    <th scope="col">Vencimiento</th>
                                    <th scope="col">Estado</th>
                                </tr>
                                </thead>
                                <tbody>
                                {visibles.map((reserva) => {
                                    // Una reserva pendiente con el plazo transcurrido figura
                                    // como vencida hasta que el proceso periódico la expira.
                                    const vencida = reserva.estado === 'Pendiente'
                                        && new Date(reserva.fechaExpiracion).getTime() <= ahora;
                                    return (
                                        <tr key={reserva.id}>
                                            <td><strong>{reserva.designacion}</strong></td>
                                            <td>{reserva.empresaProveedora}</td>
                                            <td>{reserva.empresaCompradora}</td>
                                            <td className="tabla__sin-salto">{formatearFechaHora(reserva.fechaReserva)}</td>
                                            <td className="tabla__sin-salto">{formatearFechaHora(reserva.fechaExpiracion)}</td>
                                            <td><EtiquetaEstado estado={vencida ? 'Vencida' : reserva.estado} /></td>
                                        </tr>
                                    );
                                })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
        </>
    );
}