import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cambiarEstadoCuenta, listarCuentas } from '../../api/administracion.js';
import { interpretarError } from '../../api/cliente.js';
import { ROLES } from '../../autenticacion/roles.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import DialogoConfirmacion from '../../componentes/DialogoConfirmacion.jsx';
import EtiquetaEstado from '../../componentes/EtiquetaEstado.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { formatearFecha } from '../../utilidades/formato.js';

const FILTROS = [
    { valor: 'Activas', texto: 'Activas' },
    { valor: 'Desactivadas', texto: 'Desactivadas' },
    { valor: 'Todas', texto: 'Todas' }
];

/** Consulta las cuentas y devuelve sus datos o el error interpretado. */
async function consultarCuentas() {
    try {
        return { datos: await listarCuentas(), error: null };
    } catch (error) {
        return { datos: null, error: interpretarError(error) };
    }
}

const esAdministracion = (cuenta) => cuenta.roles.includes(ROLES.ADMINISTRADOR);

/** Denominación de la cuenta en avisos y diálogos. */
function describir(cuenta) {
    return cuenta.razonSocial ?? cuenta.nombre;
}

/**
 * Gestión de las cuentas de acceso (CU-11, pasos 2 a 4).
 *
 * El modelo asigna una única cuenta a cada empresa, de modo que desactivar la
 * cuenta inhabilita a la empresa. Antes de confirmar, el diálogo expone los
 * efectos sobre su material y sus reservas (RN-1 a RN-3) o, en la
 * reactivación, su alcance (RN-5). Tras la operación se presenta el resultado
 * que devuelve la API, con el número de ítems retirados y de reservas
 * pendientes afectadas.
 *
 * La cuenta de administración no ofrece la desactivación (E3). El sistema
 * cuenta con una única cuenta de este tipo, que se aprovisiona en el arranque
 * y carece de empresa (apartado 5.2.2), y es por tanto la del propio usuario.
 * La API rechaza igualmente la autodesactivación.
 */
export default function PaginaCuentas() {
    useTituloDocumento('Cuentas');

    const [cuentas, setCuentas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);
    const [filtro, setFiltro] = useState('Todas');

    const [resultado, setResultado] = useState(null);
    const [errorOperacion, setErrorOperacion] = useState(null);
    const refResultado = useRef(null);

    // Operación pendiente de confirmar: { cuenta, activar }.
    const [pendiente, setPendiente] = useState(null);
    const [procesando, setProcesando] = useState(false);

    const aplicar = useCallback(({ datos, error }) => {
        if (error) {
            setErrorCarga(error);
        } else {
            setCuentas(datos);
            setErrorCarga(null);
        }
        setCargando(false);
    }, []);

    useEffect(() => {
        let vigente = true;
        consultarCuentas().then((respuesta) => {
            if (vigente) aplicar(respuesta);
        });
        return () => { vigente = false; };
    }, [aplicar]);

    // El botón que abrió el diálogo cambia con el estado de la cuenta: el foco
    // pasa al aviso del resultado.
    useEffect(() => {
        if (resultado) refResultado.current?.focus();
    }, [resultado]);

    const recuentos = useMemo(() => {
        const activas = cuentas.filter((cuenta) => cuenta.activo).length;
        return { Activas: activas, Desactivadas: cuentas.length - activas, Todas: cuentas.length };
    }, [cuentas]);

    const visibles = filtro === 'Todas'
        ? cuentas
        : cuentas.filter((cuenta) => cuenta.activo === (filtro === 'Activas'));

    async function reintentar() {
        setCargando(true);
        aplicar(await consultarCuentas());
    }

    async function confirmar() {
        if (!pendiente) return;
        const { cuenta, activar } = pendiente;

        setProcesando(true);
        setErrorOperacion(null);
        setResultado(null);
        try {
            const respuesta = await cambiarEstadoCuenta(cuenta.id, activar);
            setCuentas((previas) => previas.map((c) => (
                c.id === respuesta.cuentaId ? { ...c, activo: respuesta.activo } : c
            )));
            setResultado({ cuenta: describir(cuenta), mensaje: respuesta.mensaje });
        } catch (error) {
            setErrorOperacion(interpretarError(error));
            // Otra sesión de administración puede haber cambiado su estado entretanto.
            aplicar(await consultarCuentas());
        } finally {
            setProcesando(false);
            setPendiente(null);
        }
    }

    return (
        <>
            <h1>Cuentas</h1>
            <p className="texto-suave">
                Cuentas de acceso a la plataforma. Cada empresa dispone de una cuenta: desactivarla impide
                su acceso y retira del catálogo su material disponible.
            </p>

            {resultado && (
                <div className="aviso aviso--exito" role="status" tabIndex={-1} ref={refResultado}>
                    <p className="aviso__titulo">{resultado.cuenta}</p>
                    <p>{resultado.mensaje}</p>
                </div>
            )}
            <AvisoError error={errorOperacion} />

            {cargando && <p role="status">Cargando las cuentas…</p>}

            {!cargando && errorCarga && (
                <>
                    <AvisoError error={errorCarga} />
                    <button type="button" className="boton" onClick={reintentar}>Reintentar</button>
                </>
            )}

            {!cargando && !errorCarga && (
                <>
                    <div className="filtros" role="group" aria-label="Filtrar las cuentas">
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
                        <p className="texto-suave">No hay cuentas en esta situación.</p>
                    ) : (
                        <div className="tabla-contenedor" role="region" aria-label="Cuentas" tabIndex={0}>
                            <table className="tabla">
                                <caption className="solo-lector">
                                    Cuentas de acceso: {visibles.length}
                                    {filtro !== 'Todas' ? `, ${filtro.toLowerCase()}` : ''}.
                                </caption>
                                <thead>
                                <tr>
                                    <th scope="col">Cuenta</th>
                                    <th scope="col">Empresa</th>
                                    <th scope="col">Roles</th>
                                    <th scope="col">Alta</th>
                                    <th scope="col">Estado</th>
                                    <th scope="col"><span className="solo-lector">Acciones</span></th>
                                </tr>
                                </thead>
                                <tbody>
                                {visibles.map((cuenta) => (
                                    <tr key={cuenta.id}>
                                        <td className="tabla__contacto">
                                            <strong>{cuenta.nombre}</strong>
                                            <br />
                                            <span className="texto-suave">{cuenta.email}</span>
                                        </td>
                                        <td>
                                            {cuenta.razonSocial ? (
                                                <>
                                                    {cuenta.razonSocial}
                                                    <br />
                                                    <span className="texto-suave">
                              {cuenta.empresaVerificada ? 'Verificada' : 'Pendiente de verificación'}
                            </span>
                                                </>
                                            ) : (
                                                <span className="texto-suave">Sin empresa</span>
                                            )}
                                        </td>
                                        <td>{cuenta.roles.join(', ')}</td>
                                        <td className="tabla__sin-salto">{formatearFecha(cuenta.fechaAlta)}</td>
                                        <td><EtiquetaEstado estado={cuenta.activo ? 'Activa' : 'Desactivada'} /></td>
                                        <td>
                                            <div className="tabla__acciones">
                                                {esAdministracion(cuenta) ? (
                                                    <span className="texto-suave">Cuenta de administración</span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="boton boton--pequeno"
                                                        onClick={() => setPendiente({ cuenta, activar: !cuenta.activo })}
                                                        aria-label={`${cuenta.activo ? 'Desactivar' : 'Reactivar'} la cuenta de ${describir(cuenta)}`}
                                                    >
                                                        {cuenta.activo ? 'Desactivar' : 'Reactivar'}
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}

            <DialogoConfirmacion
                abierto={pendiente?.activar === false}
                titulo="Desactivar la cuenta"
                textoConfirmar="Desactivar"
                textoCancelar="Volver"
                procesando={procesando}
                onConfirmar={confirmar}
                onCancelar={() => setPendiente(null)}
            >
                {pendiente?.activar === false && (
                    <>
                        <p>
                            Va a desactivar la cuenta de <strong>{describir(pendiente.cuenta)}</strong> y a
                            inhabilitarla para operar en la plataforma. Proceda solo cuando concurra causa
                            justificada.
                        </p>
                        <ul>
                            <li>La empresa no podrá iniciar sesión. Si tiene una sesión abierta, esta seguirá siendo válida hasta que caduque.</li>
                            <li>Su material disponible se retirará del catálogo.</li>
                            <li>
                                Las reservas pendientes sobre su material seguirán su curso; si concluyen sin
                                confirmarse, el material no volverá al catálogo.
                            </li>
                        </ul>
                    </>
                )}
            </DialogoConfirmacion>

            <DialogoConfirmacion
                abierto={pendiente?.activar === true}
                titulo="Reactivar la cuenta"
                textoConfirmar="Reactivar"
                textoCancelar="Volver"
                procesando={procesando}
                onConfirmar={confirmar}
                onCancelar={() => setPendiente(null)}
            >
                {pendiente?.activar === true && (
                    <>
                        <p>
                            Va a reactivar la cuenta de <strong>{describir(pendiente.cuenta)}</strong> para que
                            pueda volver a operar en la plataforma.
                        </p>
                        <ul>
                            <li>La empresa podrá volver a iniciar sesión.</li>
                            <li>
                                El material retirado durante la desactivación no vuelve al catálogo: corresponde a
                                la empresa republicar el que conserve.
                            </li>
                        </ul>
                    </>
                )}
            </DialogoConfirmacion>
        </>
    );
}