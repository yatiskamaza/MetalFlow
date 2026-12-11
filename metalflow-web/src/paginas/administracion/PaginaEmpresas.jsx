import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listarEmpresas, verificarEmpresa } from '../../api/administracion.js';
import { interpretarError } from '../../api/cliente.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import DialogoConfirmacion from '../../componentes/DialogoConfirmacion.jsx';
import EtiquetaEstado from '../../componentes/EtiquetaEstado.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { formatearFecha, formatearNumero } from '../../utilidades/formato.js';

const FILTROS = [
    { valor: 'Pendientes', texto: 'Pendientes' },
    { valor: 'Verificadas', texto: 'Verificadas' },
    { valor: 'Todas', texto: 'Todas' }
];

/** Consulta las empresas y devuelve sus datos o el error interpretado. */
async function consultarEmpresas() {
    try {
        return { datos: await listarEmpresas(), error: null };
    } catch (error) {
        return { datos: null, error: interpretarError(error) };
    }
}

/**
 * Verificación de las empresas registradas (CU-10).
 *
 * Las empresas pendientes constituyen la cola de trabajo ordinaria del
 * administrador, por lo que se presentan por defecto mientras las haya. La
 * verificación exige un paso de confirmación que reúne los datos que han de
 * contrastarse con la información registral pública (flujo principal, pasos 2
 * y 3): la plataforma no realiza ese contraste por sí misma.
 *
 * El caso de uso no contempla el rechazo. Si los datos no pueden
 * contrastarse, la empresa permanece sin verificar (E1).
 *
 * La columna «En catálogo» indica cuántas piezas disponibles tiene cada
 * empresa. Permite apreciar su actividad, y comprobar el efecto de la
 * desactivación de su cuenta, sin acceder a su inventario.
 */
export default function PaginaEmpresas() {
    useTituloDocumento('Empresas');

    const [empresas, setEmpresas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);
    const [filtro, setFiltro] = useState(null);

    const [aviso, setAviso] = useState(null);
    const [errorOperacion, setErrorOperacion] = useState(null);
    const refAviso = useRef(null);
    const [aVerificar, setAVerificar] = useState(null);
    const [procesando, setProcesando] = useState(false);

    const aplicar = useCallback(({ datos, error }) => {
        if (error) {
            setErrorCarga(error);
        } else {
            setEmpresas(datos);
            setErrorCarga(null);
        }
        setCargando(false);
    }, []);

    useEffect(() => {
        let vigente = true;
        consultarEmpresas().then((resultado) => {
            if (vigente) aplicar(resultado);
        });
        return () => { vigente = false; };
    }, [aplicar]);

    // La fila verificada abandona la vista de pendientes con su botón: el foco
    // pasa al aviso del resultado.
    useEffect(() => {
        if (aviso) refAviso.current?.focus();
    }, [aviso]);

    const recuentos = useMemo(() => {
        const pendientes = empresas.filter((empresa) => !empresa.verificada).length;
        return { Pendientes: pendientes, Verificadas: empresas.length - pendientes, Todas: empresas.length };
    }, [empresas]);

    const filtroAplicado = filtro ?? (recuentos.Pendientes > 0 ? 'Pendientes' : 'Todas');
    const visibles = filtroAplicado === 'Todas'
        ? empresas
        : empresas.filter((empresa) => empresa.verificada === (filtroAplicado === 'Verificadas'));

    async function reintentar() {
        setCargando(true);
        aplicar(await consultarEmpresas());
    }

    async function verificar() {
        if (!aVerificar) return;
        setProcesando(true);
        setErrorOperacion(null);
        setAviso(null);
        try {
            const resultado = await verificarEmpresa(aVerificar.id);
            setEmpresas((previas) => previas.map((empresa) => (
                empresa.id === resultado.empresaId ? { ...empresa, verificada: true } : empresa
            )));
            setAviso(`${resultado.razonSocial} (NIF ${resultado.nif}): ${resultado.mensaje}`);
        } catch (error) {
            setErrorOperacion(interpretarError(error));
            // Otra sesión de administración puede haberla verificado entretanto (E2).
            aplicar(await consultarEmpresas());
        } finally {
            setProcesando(false);
            setAVerificar(null);
        }
    }

    return (
        <>
            <h1>Empresas</h1>
            <p className="texto-suave">
                Empresas registradas en la plataforma. Solo las verificadas pueden incorporar material,
                publicar anuncios y formalizar reservas (RD-02).
            </p>

            {aviso && (
                <div className="aviso aviso--exito" role="status" tabIndex={-1} ref={refAviso}>
                    <p>{aviso}</p>
                </div>
            )}
            <AvisoError error={errorOperacion} />

            {cargando && <p role="status">Cargando las empresas…</p>}

            {!cargando && errorCarga && (
                <>
                    <AvisoError error={errorCarga} />
                    <button type="button" className="boton" onClick={reintentar}>Reintentar</button>
                </>
            )}

            {!cargando && !errorCarga && empresas.length === 0 && (
                <div className="tarjeta">
                    <p>Aún no se ha registrado ninguna empresa.</p>
                </div>
            )}

            {!cargando && !errorCarga && empresas.length > 0 && (
                <>
                    <div className="filtros" role="group" aria-label="Filtrar las empresas">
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
                                ? 'No hay empresas pendientes de verificación.'
                                : 'No hay empresas verificadas.'}
                        </p>
                    ) : (
                        <div className="tabla-contenedor" role="region" aria-label="Empresas" tabIndex={0}>
                            <table className="tabla">
                                <caption className="solo-lector">
                                    Empresas registradas: {visibles.length}
                                    {filtroAplicado !== 'Todas' ? `, ${filtroAplicado.toLowerCase()}` : ''}.
                                </caption>
                                <thead>
                                <tr>
                                    <th scope="col">Empresa</th>
                                    <th scope="col">Domicilio</th>
                                    <th scope="col">Contacto</th>
                                    <th scope="col">Alta</th>
                                    <th scope="col" className="tabla__numero">En catálogo</th>
                                    <th scope="col">Estado</th>
                                    <th scope="col"><span className="solo-lector">Acciones</span></th>
                                </tr>
                                </thead>
                                <tbody>
                                {visibles.map((empresa) => (
                                    <tr key={empresa.id}>
                                        <td>
                                            <strong>{empresa.razonSocial}</strong>
                                            <br />
                                            <span className="texto-suave">NIF {empresa.nif}</span>
                                        </td>
                                        <td>
                                            {empresa.direccion}
                                            <br />
                                            <span className="texto-suave">{empresa.localidad}</span>
                                        </td>
                                        <td className="tabla__contacto">
                                            {empresa.emailContacto}
                                            {empresa.telefonoContacto && (
                                                <><br /><span className="texto-suave">{empresa.telefonoContacto}</span></>
                                            )}
                                        </td>
                                        <td className="tabla__sin-salto">{formatearFecha(empresa.fechaAlta)}</td>
                                        <td className="tabla__numero">{formatearNumero(empresa.itemsEnCatalogo)}</td>
                                        <td>
                                            <EtiquetaEstado estado={empresa.verificada ? 'Verificada' : 'Pendiente'} />
                                        </td>
                                        <td>
                                            {!empresa.verificada && (
                                                <div className="tabla__acciones">
                                                    <button
                                                        type="button"
                                                        className="boton boton--pequeno"
                                                        onClick={() => setAVerificar(empresa)}
                                                        aria-label={`Verificar ${empresa.razonSocial}`}
                                                    >
                                                        Verificar
                                                    </button>
                                                </div>
                                            )}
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
                abierto={aVerificar !== null}
                titulo="Verificar la empresa"
                textoConfirmar="Verificar"
                textoCancelar="Volver"
                procesando={procesando}
                onConfirmar={verificar}
                onCancelar={() => setAVerificar(null)}
            >
                {aVerificar && (
                    <>
                        <p>Contraste estos datos con la información registral pública antes de verificar:</p>
                        <dl className="datos">
                            <dt>Razón social</dt><dd>{aVerificar.razonSocial}</dd>
                            <dt>NIF</dt><dd>{aVerificar.nif}</dd>
                            <dt>Domicilio</dt><dd>{aVerificar.direccion}, {aVerificar.localidad}</dd>
                        </dl>
                        <p>
                            Una vez verificada, la empresa podrá incorporar material, publicar anuncios y
                            formalizar reservas. Si los datos no pueden contrastarse, déjela sin verificar.
                        </p>
                    </>
                )}
            </DialogoConfirmacion>
        </>
    );
}