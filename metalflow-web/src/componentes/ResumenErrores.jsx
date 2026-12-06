import { useEffect, useRef } from 'react';

/**
 * Resumen de los errores de un formulario, situado al inicio de este.
 *
 * Recibe el foco al aparecer, de modo que el usuario de teclado o de lector de
 * pantalla conozca de inmediato que el envío no se ha completado, y enlaza con
 * cada campo afectado para facilitar su corrección (WCAG 3.3.1 y 3.3.3).
 */
export default function ResumenErrores({ errores, etiquetas, titulo = 'Revise los siguientes campos' }) {
    const referencia = useRef(null);
    const campos = Object.keys(errores);

    useEffect(() => {
        if (campos.length > 0) referencia.current?.focus();
    }, [errores]); // eslint-disable-line react-hooks/exhaustive-deps

    if (campos.length === 0) return null;

    return (
        <div className="aviso aviso--error" role="alert" tabIndex={-1} ref={referencia}>
            <p className="aviso__titulo">{titulo}</p>
            <ul>
                {campos.map((campo) => (
                    <li key={campo}>
                        <a href={`#${campo}`} onClick={(evento) => {
                            evento.preventDefault();
                            document.getElementById(campo)?.focus();
                        }}>
                            {etiquetas[campo] ? `${etiquetas[campo]}: ` : ''}{errores[campo]}
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    );
}