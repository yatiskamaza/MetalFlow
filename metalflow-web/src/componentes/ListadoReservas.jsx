import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cancelarReserva, confirmarReserva } from '../api/reservas.js';
import { interpretarError } from '../api/cliente.js';
import AvisoError from './AvisoError.jsx';
import DialogoConfirmacion from './DialogoConfirmacion.jsx';
import EtiquetaEstado from './EtiquetaEstado.jsx';
import {
    formatearDimensiones,
    formatearFechaHora,
    formatearNumero
} from '../utilidades/formato.js';

const FILTROS = [
    { valor: 'Pendientes', texto: 'Pendientes' },
    { valor: 'Historial', texto: 'Historial' },
    { valor: 'Todas', texto: 'Todas' }
];

/** Intervalo con que se actualiza el plazo restante de las reservas pendientes. */
const INTERVALO_ACTUALIZACION_MS = 60 * 1000;

/** Consulta las reservas y devuelve sus datos o el error interpretado. */
async function consultarReservas(consultar) {
    try {
        return { datos: await consultar(), error: null, ahora: Date.now() };
    } catch (error) {
        return { datos: null, error: interpretarError(error), ahora: Date.now() };
    }
}

/** Descripción breve del material reservado, para avisos y nombres accesibles. */
function describir(reserva) {
    return `${reserva.designacion}, ${formatearDimensiones(reserva)}`;
}

/**
 * Situación que se presenta al usuario. Una reserva pendiente cuyo plazo ha
 * transcurrido se muestra como vencida hasta que el proceso periódico la da
 * por expirada (apartado 5.5), y no admite ya operación alguna.
 */
function situacionDe(reserva, ahora) {
    if (reserva.estado === 'Pendiente' && new Date(reserva.fechaExpiracion).getTime() <= ahora) {
        return 'Vencida';
    }
    return reserva.estado;
}

/** Plazo restante en palabras: «2 días y 5 horas», «3 horas y 10 minutos». */
function describirPlazo(milisegundos) {
    const plural = (n, singular, varios) => `${n} ${n === 1 ? singular : varios}`;
    const minutosTotales = Math.max(1, Math.ceil(milisegundos / 60000));
    const dias = Math.floor(minutosTotales / 1440);
    const horas = Math.floor((minutosTotales % 1440) / 60);
    const minutos = minutosTotales % 60;

    if (dias > 0) {
        return horas > 0
            ? `${plural(dias, 'día', 'días')} y ${plural(horas, 'hora', 'horas')}`
            : plural(dias, 'día', 'días');
    }
    if (horas > 0) {
        return minutos > 0
            ? `${plural(horas, 'hora', 'horas')} y ${plural(minutos, 'minuto', 'minutos')}`
            : plural(horas, 'hora', 'horas');
    }
    return plural(minutos, 'minuto', 'minutos');
}

/**
 * Relación de reservas desde la perspectiva de una de las dos partes (CU-09).
 *
 * La compradora y la proveedora consultan las mismas reservas con dos
 * diferencias: cada una ve los datos de contacto de la otra, y solo la
 * proveedora puede confirmar la operación, por ser quien entrega el material.
 * La cancelación corresponde a ambas. Un único componente atiende las dos
 * perspectivas para que la presentación de una reserva sea idéntica en las
 * dos páginas.
 *
 * Las reservas pendientes se ordenan por su vencimiento, de la más próxima a
 * vencer a la más lejana, porque es el dato que determina la urgencia de
 * actuar. El historial conserva el orden de la API, de la más reciente a la
 * más antigua.
 */
export default function ListadoReservas({ perspectiva, consultar, vacio }) {
    const esProveedora = perspectiva === 'proveedora';

    const [reservas, setReservas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);
    const [ahora, setAhora] = useState(0);
    const [filtro, setFiltro] = useState(null);

    const [aviso, setAviso] = useState(null);
    const [errorOperacion, setErrorOperacion] = useState(null);
    const refAviso = useRef(null);

    // Operación pendiente de confirmar: { tipo: 'cancelacion' | 'confirmacion', reserva }.
    const [pendiente, setPendiente] = useState(null);
    const [procesando, setProcesando] = useState(false);

    const aplicar = useCallback(({ datos, error, ahora: instante }) => {
        if (error) {
            setErrorCarga(error);
        } else {
            setReservas(datos);
            setErrorCarga(null);
        }
        setAhora(instante);
        setCargando(false);
    }, []);

    useEffect(() => {
        let vigente = true;
        consultarReservas(consultar).then((resultado) => {
            if (vigente) aplicar(resultado);
        });
        return () => { vigente = false; };
    }, [consultar, aplicar]);

    // El plazo restante y la condición de vencida se recalculan cada minuto, de
    // modo que una página abierta durante un tiempo no presente datos caducados.
    useEffect(() => {
        const temporizador = setInterval(() => setAhora(Date.now()), INTERVALO_ACTUALIZACION_MS);
        return () => clearInterval(temporizador);
    }, []);

    // Tras una operación, el botón que abrió el diálogo desaparece con el cambio
    // de estado de la reserva. El foco se lleva al aviso del resultado para que
    // no quede en el cuerpo de la página.
    useEffect(() => {
        if (aviso) refAviso.current?.focus();
    }, [aviso]);

    const recuentos = useMemo(() => {
        const pendientes = reservas.filter((reserva) => reserva.estado === 'Pendiente').length;
        return { Pendientes: pendientes, Historial: reservas.length - pendientes, Todas: reservas.length };
    }, [reservas]);

    // Mientras el usuario no elige un filtro, se presentan las pendientes si
    // las hay y, en otro caso, todas.
    const filtroAplicado = filtro ?? (recuentos.Pendientes > 0 ? 'Pendientes' : 'Todas');

    const visibles = useMemo(() => {
        if (filtroAplicado === 'Pendientes') {
            return reservas
                .filter((reserva) => reserva.estado === 'Pendiente')
                .sort((a, b) => new Date(a.fechaExpiracion) - new Date(b.fechaExpiracion));
        }
        if (filtroAplicado === 'Historial') {
            return reservas.filter((reserva) => reserva.estado !== 'Pendiente');
        }
        return reservas;
    }, [reservas, filtroAplicado]);

    async function reintentar() {
        setCargando(true);
        aplicar(await consultarReservas(consultar));
    }

    async function ejecutar() {
        if (!pendiente) return;
        const { tipo, reserva } = pendiente;
        const contraparte = esProveedora ? reserva.empresaCompradora : reserva.empresaProveedora;

        setProcesando(true);
        setErrorOperacion(null);
        setAviso(null);
        try {
            const actualizada = tipo === 'confirmacion'
                ? await confirmarReserva(reserva.id)
                : await cancelarReserva(reserva.id);

            setReservas((previas) => previas.map((r) => (r.id === actualizada.id ? actualizada : r)));
            setAviso(tipo === 'confirmacion'
                ? `Se ha confirmado la operación con ${contraparte} sobre ${describir(reserva)}. ` +
                'El material queda retirado del catálogo por haber sido transmitido.'
                : `Se ha cancelado la reserva de ${describir(reserva)}. ` +
                'El material vuelve a estar disponible en el catálogo.');
        } catch (error) {
            setErrorOperacion(interpretarError(error));
            // La reserva puede haber cambiado de estado entretanto: cancelada por la
            // otra parte o expirada por el proceso periódico. Se vuelve a consultar
            // para presentar su situación actual.
            if ([404, 409].includes(error?.response?.status)) {
                aplicar(await consultarReservas(consultar));
            }
        } finally {
            setProcesando(false);
            setPendiente(null);
        }
    }

    if (cargando) return <p role="status">Cargando las reservas…</p>;

    if (errorCarga) {
        return (
            <>
                <AvisoError error={errorCarga} />
                <button type="button" className="boton" onClick={reintentar}>Reintentar</button>
            </>
        );
    }

    return (
        <>
            {aviso && (
                <div className="aviso aviso--exito" role="status" tabIndex={-1} ref={refAviso}>
                    <p>{aviso}</p>
                </div>
            )}
            <AvisoError error={errorOperacion} />

            {reservas.length === 0 ? (
                <div className="tarjeta">{vacio}</div>
            ) : (
                <>
                    <div className="filtros" role="group" aria-label="Filtrar las reservas">
                        {FILTROS.map(({ valor, texto }) => (
                            <button
                                key={valor}
                                type="button"
                                className="filtros__opcion"
                                aria-pressed={filtroAplicado === valor}
                                onClick={() => setFiltro(valor)}
                            >
                                {texto} <span className="filtros__recuento">({recuentos[valor]})</span>
                            </button>
                        ))}
                    </div>

                    {visibles.length === 0 ? (
                        <p className="texto-suave">
                            {filtroAplicado === 'Pendientes'
                                ? 'No hay reservas pendientes.'
                                : 'Aún no hay reservas concluidas.'}
                        </p>
                    ) : (
                        <ul className="reservas">
                            {visibles.map((reserva) => (
                                <li key={reserva.id}>
                                    <TarjetaReserva
                                        reserva={reserva}
                                        situacion={situacionDe(reserva, ahora)}
                                        ahora={ahora}
                                        esProveedora={esProveedora}
                                        onCancelar={() => setPendiente({ tipo: 'cancelacion', reserva })}
                                        onConfirmar={() => setPendiente({ tipo: 'confirmacion', reserva })}
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}

            <DialogoConfirmacion
                abierto={pendiente?.tipo === 'cancelacion'}
                titulo="Cancelar la reserva"
                textoConfirmar="Cancelar la reserva"
                textoCancelar="Volver"
                procesando={procesando}
                onConfirmar={ejecutar}
                onCancelar={() => setPendiente(null)}
            >
                {pendiente?.tipo === 'cancelacion' && (
                    <>
                        <p>
                            {esProveedora
                                ? <>Va a cancelar la reserva que {pendiente.reserva.empresaCompradora} formalizó sobre{' '}</>
                                : <>Va a cancelar su reserva con {pendiente.reserva.empresaProveedora} sobre{' '}</>}
                            <strong>{describir(pendiente.reserva)}</strong>.
                        </p>
                        <ul>
                            <li>El material volverá a estar disponible en el catálogo para cualquier empresa.</li>
                            <li>La cancelación no se puede deshacer.</li>
                            {esProveedora && (
                                <li>Conviene comunicárselo antes a la empresa compradora, que perderá la reserva.</li>
                            )}
                        </ul>
                    </>
                )}
            </DialogoConfirmacion>

            <DialogoConfirmacion
                abierto={pendiente?.tipo === 'confirmacion'}
                titulo="Confirmar la operación"
                textoConfirmar="Confirmar la operación"
                textoCancelar="Volver"
                procesando={procesando}
                onConfirmar={ejecutar}
                onCancelar={() => setPendiente(null)}
            >
                {pendiente?.tipo === 'confirmacion' && (
                    <>
                        <p>
                            Va a dejar constancia de que ha cerrado con {pendiente.reserva.empresaCompradora} la
                            operación sobre <strong>{describir(pendiente.reserva)}</strong>.
                        </p>
                        <ul>
                            <li>El material quedará retirado del catálogo por haber sido transmitido.</li>
                            <li>No podrá republicarlo ni cancelar después la reserva.</li>
                            <li>Confírmela solo cuando la operación se haya acordado con la empresa compradora.</li>
                        </ul>
                    </>
                )}
            </DialogoConfirmacion>
        </>
    );
}

/** Una reserva, con el material, su vigencia y el contacto de la otra parte. */
function TarjetaReserva({ reserva, situacion, ahora, esProveedora, onCancelar, onConfirmar }) {
    const activa = situacion === 'Pendiente';
    const vencida = situacion === 'Vencida';
    const restante = new Date(reserva.fechaExpiracion).getTime() - ahora;
    const idTitulo = `reserva-${reserva.id}`;

    const contraparte = esProveedora
        ? {
            titulo: 'Empresa compradora',
            empresa: reserva.empresaCompradora,
            localidad: reserva.localidadCompradora,
            email: reserva.emailContactoCompradora,
            telefono: reserva.telefonoContactoCompradora
        }
        : {
            titulo: 'Empresa proveedora',
            empresa: reserva.empresaProveedora,
            localidad: reserva.localidadProveedora,
            email: reserva.emailContactoProveedora,
            telefono: reserva.telefonoContactoProveedora
        };

    return (
        <article className="reserva tarjeta" aria-labelledby={idTitulo}>
            <div className="reserva__cabecera">
                <div>
                    <h2 id={idTitulo} className="reserva__titulo">
                        {reserva.designacion} · {formatearDimensiones(reserva)}
                    </h2>
                    <p className="texto-suave">
                        {reserva.familia} · {formatearNumero(reserva.cantidad)}{' '}
                        {reserva.cantidad === 1 ? 'unidad' : 'unidades'}
                        {reserva.pesoKg !== null && reserva.pesoKg !== undefined
                            && ` · ${formatearNumero(reserva.pesoKg)} kg`}
                    </p>
                </div>
                <EtiquetaEstado estado={situacion} />
            </div>

            {activa && (
                <p className="reserva__plazo">
                    Vence en <strong>{describirPlazo(restante)}</strong>.{' '}
                    {esProveedora
                        ? 'Cuando haya cerrado la operación con la empresa compradora, confírmela para retirar el material del catálogo.'
                        : 'Contacte con la empresa proveedora para acordar la operación; será ella quien la confirme.'}
                </p>
            )}
            {vencida && (
                <p className="reserva__plazo reserva__plazo--vencida">
                    El plazo de la reserva ha vencido. El sistema la dará por expirada en breve y el material
                    quedará liberado; ya no admite confirmación ni cancelación.
                </p>
            )}

            <div className="reserva__cuerpo">
                <section aria-label="Datos de la reserva">
                    <h3 className="reserva__subtitulo">Reserva</h3>
                    <dl className="datos">
                        <dt>Formalizada</dt><dd>{formatearFechaHora(reserva.fechaReserva)}</dd>
                        <dt>{activa ? 'Vence' : 'Vencimiento'}</dt><dd>{formatearFechaHora(reserva.fechaExpiracion)}</dd>
                        {reserva.ubicacion && (<><dt>Ubicación</dt><dd>{reserva.ubicacion}</dd></>)}
                    </dl>
                </section>

                <section aria-label={`${contraparte.titulo}: datos de contacto`}>
                    <h3 className="reserva__subtitulo">{contraparte.titulo}</h3>
                    <dl className="datos">
                        <dt>Empresa</dt><dd>{contraparte.empresa}</dd>
                        <dt>Localidad</dt><dd>{contraparte.localidad}</dd>
                        <dt>Correo</dt>
                        <dd><a href={`mailto:${contraparte.email}`}>{contraparte.email}</a></dd>
                        {contraparte.telefono && (
                            <>
                                <dt>Teléfono</dt>
                                <dd>
                                    <a href={`tel:${contraparte.telefono.replace(/\s/g, '')}`}>{contraparte.telefono}</a>
                                </dd>
                            </>
                        )}
                    </dl>
                </section>
            </div>

            {activa && (
                <div className="reserva__acciones">
                    {esProveedora && (
                        <button type="button" className="boton boton--principal" onClick={onConfirmar}
                                aria-describedby={idTitulo}>
                            Confirmar la operación
                        </button>
                    )}
                    <button type="button" className="boton" onClick={onCancelar} aria-describedby={idTitulo}>
                        Cancelar la reserva
                    </button>
                </div>
            )}
        </article>
    );
}