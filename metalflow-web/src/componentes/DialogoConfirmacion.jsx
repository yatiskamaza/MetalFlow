import { useEffect, useRef } from 'react';

/**
 * Diálogo modal de confirmación para las operaciones que alteran el estado de
 * un registro, como la baja de un ítem.
 *
 * Se apoya en el elemento <dialog> nativo del navegador, que ya resuelve lo
 * que exige un diálogo accesible: retiene el foco en su interior mientras está
 * abierto, lo devuelve al elemento de origen al cerrarse y se cierra con la
 * tecla Escape. Se descartó implementar estos comportamientos a mano o
 * incorporar una biblioteca de componentes para un único caso.
 */
export default function DialogoConfirmacion({
                                                abierto,
                                                titulo,
                                                children,
                                                textoConfirmar = 'Confirmar',
                                                textoCancelar = 'Cancelar',
                                                procesando = false,
                                                onConfirmar,
                                                onCancelar
                                            }) {
    const dialogo = useRef(null);

    useEffect(() => {
        const elemento = dialogo.current;
        if (!elemento) return;
        if (abierto && !elemento.open) elemento.showModal();
        if (!abierto && elemento.open) elemento.close();
    }, [abierto]);

    return (
        <dialog
            ref={dialogo}
            className="dialogo"
            aria-labelledby="dialogo-titulo"
            onCancel={(evento) => {
                // Escape: se cierra a través del estado del componente padre.
                evento.preventDefault();
                if (!procesando) onCancelar();
            }}
        >
            <h2 id="dialogo-titulo" className="dialogo__titulo">{titulo}</h2>
            <div className="dialogo__contenido">{children}</div>
            <div className="dialogo__acciones">
                <button type="button" className="boton" onClick={onCancelar} disabled={procesando}>
                    {textoCancelar}
                </button>
                <button type="button" className="boton boton--principal" onClick={onConfirmar} disabled={procesando}>
                    {procesando ? 'Procesando…' : textoConfirmar}
                </button>
            </div>
        </dialog>
    );
}