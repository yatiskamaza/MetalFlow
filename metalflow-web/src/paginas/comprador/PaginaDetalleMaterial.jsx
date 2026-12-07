import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { obtenerDetalle } from '../../api/catalogo.js';
import { interpretarError } from '../../api/cliente.js';
import { reservar } from '../../api/reservas.js';
import useSesion from '../../autenticacion/useSesion.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import DialogoConfirmacion from '../../componentes/DialogoConfirmacion.jsx';
import EsquemaDimensional from '../../componentes/EsquemaDimensional.jsx';
import EtiquetaEstado from '../../componentes/EtiquetaEstado.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import {
    formatearDimensiones,
    formatearFecha,
    formatearFechaHora,
    formatearNumero,
    formatearPrecio
} from '../../utilidades/formato.js';

/**
 * Detalle de un ítem del catálogo (CU-08) y formalización de su reserva
 * (CU-09, flujo principal).
 *
 * El detalle no incorpora dato de contacto alguno de la empresa proveedora:
 * los datos de contacto de ambas partes se revelan únicamente al formalizar la
 * reserva, que es el objeto de la operación (RD-06, Tabla 24).
 *
 * Antes de reservar se informa del alcance de la operación: el material queda
 * bloqueado durante setenta y dos horas y la plataforma no interviene en el
 * pago ni en la entrega (RD-06).
 */
export default function PaginaDetalleMaterial() {
    const { id } = useParams();
    return <DetalleMaterial key={id} id={id} />;
}

function DetalleMaterial({ id }) {
    useTituloDocumento('Detalle del material');

    const { sesion } = useSesion();
    const ubicacion = useLocation();
    const volverA = `/catalogo${ubicacion.state?.busqueda ?? ''}`;

    const [item, setItem] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);

    const [confirmando, setConfirmando] = useState(false);
    const [reservando, setReservando] = useState(false);
    const [errorReserva, setErrorReserva] = useState(null);
    const [reserva, setReserva] = useState(null);

    useEffect(() => {
        let vigente = true;
        obtenerDetalle(id)
            .then((datos) => { if (vigente) setItem(datos); })
            .catch((error) => { if (vigente) setErrorCarga(interpretarError(error)); })
            .finally(() => { if (vigente) setCargando(false); });
        return () => { vigente = false; };
    }, [id]);

    async function formalizar() {
        setReservando(true);
        setErrorReserva(null);
        try {
            setReserva(await reservar(id));
        } catch (error) {
            const interpretado = interpretarError(error);
            setErrorReserva(interpretado);
            // Otra empresa ha reservado el material entre la consulta y la reserva
            // (CU-09, E1): se actualiza el detalle para reflejar su nuevo estado.
            if (interpretado.estado === 409) {
                try {
                    setItem(await obtenerDetalle(id));
                } catch {
                    // Si el material ya no figura en el catálogo, se conserva el aviso.
                }
            }
        } finally {
            setReservando(false);
            setConfirmando(false);
        }
    }

    if (cargando) {
        return (
            <>
                <h1>Detalle del material</h1>
                <p role="status">Cargando…</p>
            </>
        );
    }

    if (errorCarga) {
        return (
            <>
                <h1>Detalle del material</h1>
                <AvisoError error={errorCarga} />
                <p><Link to={volverA}>Volver a los resultados</Link></p>
            </>
        );
    }

    if (reserva) {
        return <ReservaFormalizada reserva={reserva} volverA={volverA} />;
    }

    const disponible = item.estado === 'Disponible';
    const comercial = item.titulo !== null && item.titulo !== undefined;
    const puedeReservar = disponible && sesion.empresaVerificada;

    return (
        <>
            <p><Link to={volverA}>← Volver a los resultados</Link></p>

            <div className="cabecera-pagina">
                <div>
                    <h1>{item.designacion} · {formatearDimensiones(item)}</h1>
                    <p className="texto-suave">{item.familia}{item.norma ? ` · ${item.norma}` : ''}</p>
                </div>
                <EtiquetaEstado estado={item.estado} />
            </div>

            <AvisoError error={errorReserva} />

            {!disponible && (
                <div className="aviso aviso--atencion" role="status">
                    <p>
                        Este material está reservado por otra empresa. Si la reserva se cancela o vence sin
                        confirmarse, volverá a estar disponible en el catálogo.
                    </p>
                </div>
            )}

            <div className="detalle">
                <section className="tarjeta" aria-labelledby="titulo-pieza">
                    <h2 id="titulo-pieza" className="tarjeta__titulo">La pieza</h2>
                    <EsquemaDimensional largoMm={item.largoMm} anchoMm={item.anchoMm} espesorMm={item.espesorMm} />
                    <dl className="datos">
                        <dt>Dimensión mayor</dt><dd>{formatearNumero(item.largoMm)} mm</dd>
                        <dt>Dimensión menor</dt><dd>{formatearNumero(item.anchoMm)} mm</dd>
                        <dt>Espesor</dt><dd>{formatearNumero(item.espesorMm)} mm</dd>
                        <dt>Cantidad</dt><dd>{formatearNumero(item.cantidad)} {item.cantidad === 1 ? 'unidad' : 'unidades'}</dd>
                        {item.pesoKg !== null && item.pesoKg !== undefined && (
                            <><dt>Peso total</dt><dd>{formatearNumero(item.pesoKg)} kg</dd></>
                        )}
                        <dt>Clasificación</dt><dd>{item.clasificacion}</dd>
                    </dl>
                </section>

                <div className="detalle__lateral">
                    <section className="tarjeta" aria-labelledby="titulo-procedencia">
                        <h2 id="titulo-procedencia" className="tarjeta__titulo">Procedencia</h2>
                        <dl className="datos">
                            <dt>Empresa</dt>
                            <dd>
                                {item.empresaProveedora}
                                {item.empresaVerificada && <span className="etiqueta etiqueta--verificada">Verificada</span>}
                            </dd>
                            <dt>Localidad</dt><dd>{item.localidad}</dd>
                            <dt>En el catálogo desde</dt><dd>{formatearFecha(item.fechaAlta)}</dd>
                        </dl>
                        <p className="texto-suave">
                            Los datos de contacto de la empresa se facilitan al formalizar la reserva.
                        </p>
                    </section>

                    <section className="tarjeta" aria-labelledby="titulo-condiciones">
                        <h2 id="titulo-condiciones" className="tarjeta__titulo">Condiciones</h2>
                        {comercial ? (
                            <>
                                <p className="detalle__precio">{formatearPrecio(item.precio)}</p>
                                <p><strong>{item.titulo}</strong></p>
                                {item.descripcion && <p className="detalle__descripcion">{item.descripcion}</p>}
                            </>
                        ) : (
                            <p className="texto-suave">
                                La empresa no ha publicado condiciones comerciales para este material. Podrá
                                acordarlas directamente con ella tras la reserva.
                            </p>
                        )}

                        {disponible && (
                            <>
                                <button type="button" className="boton boton--principal boton--ancho"
                                        onClick={() => setConfirmando(true)} disabled={!puedeReservar}
                                        aria-describedby={!sesion.empresaVerificada ? 'reserva-no-disponible' : undefined}>
                                    Reservar
                                </button>
                                {!sesion.empresaVerificada && (
                                    <p id="reserva-no-disponible" className="texto-suave">
                                        Podrá reservar material cuando su empresa haya sido verificada.
                                    </p>
                                )}
                            </>
                        )}
                    </section>
                </div>
            </div>

            <DialogoConfirmacion
                abierto={confirmando}
                titulo="Reservar el material"
                textoConfirmar="Confirmar la reserva"
                procesando={reservando}
                onConfirmar={formalizar}
                onCancelar={() => setConfirmando(false)}
            >
                <p>
                    Va a reservar <strong>{item.designacion}, {formatearDimensiones(item)}</strong>, de{' '}
                    {item.empresaProveedora}.
                </p>
                <ul>
                    <li>El material quedará bloqueado a su favor durante 72 horas.</li>
                    <li>Ambas empresas recibirán los datos de contacto de la otra para acordar la operación.</li>
                    <li>MetalFlow no procesa pagos ni interviene en la entrega: la operación se cierra entre las empresas.</li>
                </ul>
            </DialogoConfirmacion>
        </>
    );
}

/** Confirmación de la reserva, con los datos de contacto de la proveedora. */
function ReservaFormalizada({ reserva, volverA }) {
    return (
        <>
            <div className="aviso aviso--exito" role="status">
                <p className="aviso__titulo">Reserva formalizada</p>
                <p>{reserva.aviso}</p>
            </div>

            <h1>{reserva.designacion} · {formatearDimensiones(reserva)}</h1>

            <div className="detalle">
                <section className="tarjeta" aria-labelledby="titulo-contacto">
                    <h2 id="titulo-contacto" className="tarjeta__titulo">Contacto de la empresa proveedora</h2>
                    <dl className="datos">
                        <dt>Empresa</dt><dd>{reserva.empresaProveedora}</dd>
                        <dt>Localidad</dt><dd>{reserva.localidadProveedora}</dd>
                        <dt>Correo</dt>
                        <dd><a href={`mailto:${reserva.emailContactoProveedora}`}>{reserva.emailContactoProveedora}</a></dd>
                        {reserva.telefonoContactoProveedora && (
                            <>
                                <dt>Teléfono</dt>
                                <dd><a href={`tel:${reserva.telefonoContactoProveedora.replace(/\s/g, '')}`}>{reserva.telefonoContactoProveedora}</a></dd>
                            </>
                        )}
                    </dl>
                    <p className="texto-suave">
                        La empresa proveedora ha recibido también los datos de contacto de su empresa.
                    </p>
                </section>

                <section className="tarjeta" aria-labelledby="titulo-vigencia">
                    <h2 id="titulo-vigencia" className="tarjeta__titulo">Vigencia de la reserva</h2>
                    <dl className="datos">
                        <dt>Formalizada</dt><dd>{formatearFechaHora(reserva.fechaReserva)}</dd>
                        <dt>Vence</dt><dd>{formatearFechaHora(reserva.fechaExpiracion)}</dd>
                    </dl>
                    <p className="texto-suave">
                        Si la empresa proveedora no la confirma antes del vencimiento, la reserva expira y el
                        material vuelve al catálogo. Puede consultarla o cancelarla en «Mis reservas».
                    </p>
                </section>
            </div>

            <p className="seccion-panel">
                <Link to="/mis-reservas" className="boton">Ir a mis reservas</Link>{' '}
                <Link to={volverA} className="boton">Volver a los resultados</Link>
            </p>
        </>
    );
}