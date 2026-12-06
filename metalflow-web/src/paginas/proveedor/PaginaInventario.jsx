import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { interpretarError } from '../../api/cliente.js';
import { listarItems, republicarItem, retirarItem } from '../../api/inventario.js';
import useSesion from '../../autenticacion/useSesion.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import DialogoConfirmacion from '../../componentes/DialogoConfirmacion.jsx';
import EtiquetaEstado from '../../componentes/EtiquetaEstado.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { formatearDimensiones, formatearFecha, formatearNumero } from '../../utilidades/formato.js';

const FILTROS = [
    { valor: 'Todos', texto: 'Todos' },
    { valor: 'Disponible', texto: 'Disponibles' },
    { valor: 'Reservado', texto: 'Reservados' },
    { valor: 'Retirado', texto: 'Retirados' }
];

/** Consulta el inventario y devuelve sus datos o el error interpretado. */
async function consultarInventario() {
    try {
        return { datos: await listarItems(), error: null };
    } catch (error) {
        return { datos: null, error: interpretarError(error) };
    }
}

/** Descripción breve de un ítem, para los avisos y los nombres accesibles. */
function describir(item) {
    return `${item.designacion}, ${formatearDimensiones(item)}`;
}

/**
 * Inventario de la empresa proveedora (CU-04).
 *
 * Presenta todos los ítems de la empresa, con independencia de su estado, y
 * ofrece en cada fila las operaciones que dicho estado admite, conforme al
 * ciclo de vida del ítem (apartado 5.2.6):
 *
 * - Disponible: modificación y baja.
 * - Reservado: ninguna, para no alterar el material comprometido en una
 *   reserva en curso.
 * - Retirado: republicación (CU-11, FA1), que la API rechaza si el material
 *   fue transmitido mediante una reserva confirmada.
 *
 * La interfaz no oculta las operaciones por anticipado a partir de datos que
 * desconoce, como si un ítem retirado fue transmitido: las ofrece y presenta
 * el motivo cuando la API las rechaza.
 */
export default function PaginaInventario() {
    useTituloDocumento('Mi inventario');

    const { sesion } = useSesion();
    const ubicacion = useLocation();

    const [items, setItems] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState(null);
    const [filtro, setFiltro] = useState('Todos');

    const [aviso, setAviso] = useState(ubicacion.state?.aviso ?? null);
    const [errorOperacion, setErrorOperacion] = useState(null);

    // Operación pendiente de confirmar: { tipo: 'baja' | 'republicacion', item }.
    const [pendiente, setPendiente] = useState(null);
    const [procesando, setProcesando] = useState(false);

    // Aplica al estado el resultado de una consulta del inventario. Se invoca
    // de forma asíncrona, una vez recibida la respuesta, tanto en la carga
    // inicial como tras cada operación.
    const aplicar = useCallback(({ datos, error }) => {
        if (error) {
            setErrorCarga(error);
        } else {
            setItems(datos);
            setErrorCarga(null);
        }
        setCargando(false);
    }, []);

    useEffect(() => {
        let vigente = true;
        consultarInventario().then((resultado) => {
            if (vigente) aplicar(resultado);
        });
        return () => { vigente = false; };
    }, [aplicar]);

    const recuentos = useMemo(() => {
        const total = { Todos: items.length, Disponible: 0, Reservado: 0, Retirado: 0 };
        for (const item of items) total[item.estado] = (total[item.estado] ?? 0) + 1;
        return total;
    }, [items]);

    const visibles = filtro === 'Todos' ? items : items.filter((item) => item.estado === filtro);

    async function reintentar() {
        setCargando(true);
        aplicar(await consultarInventario());
    }

    async function confirmar() {
        if (!pendiente) return;
        const { tipo, item } = pendiente;

        setProcesando(true);
        setErrorOperacion(null);
        setAviso(null);
        try {
            if (tipo === 'baja') {
                await retirarItem(item.id);
                setAviso(`Se ha dado de baja el ítem ${describir(item)}. Ya no figura en el catálogo.`);
            } else {
                await republicarItem(item.id);
                setAviso(
                    `Se ha republicado el ítem ${describir(item)}. Vuelve a figurar en el catálogo; si tenía ` +
                    'un anuncio, este ha quedado retirado y puede reactivarlo desde «Mis anuncios».'
                );
            }
            aplicar(await consultarInventario());
        } catch (error) {
            setErrorOperacion(interpretarError(error));
        } finally {
            setProcesando(false);
            setPendiente(null);
        }
    }

    return (
        <>
            <div className="cabecera-pagina">
                <div>
                    <h1>Mi inventario</h1>
                    <p className="texto-suave">
                        Piezas de su empresa, con las medidas en milímetros y su clasificación regulatoria.
                    </p>
                </div>
                {sesion.empresaVerificada ? (
                    <Link to="/inventario/nuevo" className="boton boton--principal">Nuevo ítem</Link>
                ) : (
                    <button type="button" className="boton boton--principal" disabled
                            aria-describedby="nuevo-no-disponible">
                        Nuevo ítem
                    </button>
                )}
            </div>
            {!sesion.empresaVerificada && (
                <p id="nuevo-no-disponible" className="texto-suave">
                    El alta de material estará disponible cuando su empresa haya sido verificada.
                </p>
            )}

            {aviso && (
                <div className="aviso aviso--exito" role="status">
                    <p>{aviso}</p>
                </div>
            )}
            <AvisoError error={errorOperacion} />

            {cargando && <p role="status">Cargando el inventario…</p>}

            {!cargando && errorCarga && (
                <>
                    <AvisoError error={errorCarga} />
                    <button type="button" className="boton" onClick={reintentar}>Reintentar</button>
                </>
            )}

            {!cargando && !errorCarga && items.length === 0 && (
                <div className="tarjeta">
                    <h2>Aún no hay material en su inventario</h2>
                    <p>
                        Puede incorporar las piezas una a una con «Nuevo ítem» o todas a la vez mediante una
                        {' '}<Link to="/cargas">carga masiva</Link> desde un archivo CSV.
                    </p>
                </div>
            )}

            {!cargando && !errorCarga && items.length > 0 && (
                <>
                    <div className="filtros" role="group" aria-label="Filtrar por estado">
                        {FILTROS.map(({ valor, texto }) => (
                            <button
                                key={valor}
                                type="button"
                                className="filtros__opcion"
                                aria-pressed={filtro === valor}
                                onClick={() => setFiltro(valor)}
                            >
                                {texto} <span className="filtros__recuento">({recuentos[valor] ?? 0})</span>
                            </button>
                        ))}
                    </div>

                    {visibles.length === 0 ? (
                        <p className="texto-suave">No hay ítems en este estado.</p>
                    ) : (
                        <div className="tabla-contenedor" role="region" aria-label="Inventario" tabIndex={0}>
                            <table className="tabla">
                                <caption className="solo-lector">
                                    Inventario de la empresa: {visibles.length} ítems
                                    {filtro !== 'Todos' ? ` en estado ${filtro.toLowerCase()}` : ''}.
                                </caption>
                                <thead>
                                <tr>
                                    <th scope="col">Material</th>
                                    <th scope="col">Dimensiones</th>
                                    <th scope="col" className="tabla__numero">Cantidad</th>
                                    <th scope="col">Clasificación</th>
                                    <th scope="col">Origen</th>
                                    <th scope="col">Alta</th>
                                    <th scope="col">Estado</th>
                                    <th scope="col"><span className="solo-lector">Acciones</span></th>
                                </tr>
                                </thead>
                                <tbody>
                                {visibles.map((item) => (
                                    <tr key={item.id}>
                                        <td>
                                            <strong>{item.designacion}</strong>
                                            <br />
                                            <span className="texto-suave">{item.familia}</span>
                                        </td>
                                        <td className="tabla__sin-salto">{formatearDimensiones(item)}</td>
                                        <td className="tabla__numero">{formatearNumero(item.cantidad)}</td>
                                        <td>{item.clasificacion}</td>
                                        <td>{item.procedeDeCargaMasiva ? 'Carga CSV' : 'Alta manual'}</td>
                                        <td>{formatearFecha(item.fechaAlta)}</td>
                                        <td><EtiquetaEstado estado={item.estado} /></td>
                                        <td>
                                            <AccionesItem
                                                item={item}
                                                onBaja={() => setPendiente({ tipo: 'baja', item })}
                                                onRepublicar={() => setPendiente({ tipo: 'republicacion', item })}
                                            />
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
                abierto={pendiente?.tipo === 'baja'}
                titulo="Dar de baja el ítem"
                textoConfirmar="Dar de baja"
                procesando={procesando}
                onConfirmar={confirmar}
                onCancelar={() => setPendiente(null)}
            >
                {pendiente?.tipo === 'baja' && (
                    <p>
                        El ítem <strong>{describir(pendiente.item)}</strong> dejará de figurar en el catálogo.
                        La baja es lógica: el registro se conserva y podrá republicarlo más adelante.
                    </p>
                )}
            </DialogoConfirmacion>

            <DialogoConfirmacion
                abierto={pendiente?.tipo === 'republicacion'}
                titulo="Republicar el ítem"
                textoConfirmar="Republicar"
                procesando={procesando}
                onConfirmar={confirmar}
                onCancelar={() => setPendiente(null)}
            >
                {pendiente?.tipo === 'republicacion' && (
                    <p>
                        El ítem <strong>{describir(pendiente.item)}</strong> volverá a figurar en el catálogo
                        como disponible. Si tenía un anuncio, quedará retirado y podrá reactivarlo después.
                    </p>
                )}
            </DialogoConfirmacion>
        </>
    );
}

/** Operaciones que admite un ítem según su estado. */
function AccionesItem({ item, onBaja, onRepublicar }) {
    const nombre = describir(item);

    if (item.estado === 'Disponible') {
        return (
            <div className="tabla__acciones">
                <Link to={`/inventario/${item.id}/editar`} className="boton boton--pequeno"
                      aria-label={`Modificar ${nombre}`}>
                    Modificar
                </Link>
                <button type="button" className="boton boton--pequeno" onClick={onBaja}
                        aria-label={`Dar de baja ${nombre}`}>
                    Dar de baja
                </button>
            </div>
        );
    }

    if (item.estado === 'Retirado') {
        return (
            <div className="tabla__acciones">
                <button type="button" className="boton boton--pequeno" onClick={onRepublicar}
                        aria-label={`Republicar ${nombre}`}>
                    Republicar
                </button>
            </div>
        );
    }

    return (
        <div className="tabla__acciones">
            <span className="texto-suave">Reserva en curso</span>
        </div>
    );
}