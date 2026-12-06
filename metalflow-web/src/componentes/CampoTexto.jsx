/**
 * Campo de formulario con su etiqueta, texto de ayuda y mensaje de error.
 *
 * La etiqueta se asocia al control y el error y la ayuda se vinculan mediante
 * aria-describedby, de modo que los lectores de pantalla los anuncian al
 * situarse sobre el campo (apartado 4.6.4). El estado de error se comunica
 * también mediante aria-invalid y no solo mediante el color.
 */
export default function CampoTexto({
                                       id,
                                       etiqueta,
                                       valor,
                                       onChange,
                                       error,
                                       ayuda,
                                       obligatorio = false,
                                       tipo = 'text',
                                       ...resto
                                   }) {
    const idAyuda = ayuda ? `${id}-ayuda` : null;
    const idError = error ? `${id}-error` : null;
    const descripcion = [idAyuda, idError].filter(Boolean).join(' ') || undefined;

    return (
        <div className="campo">
            <label className="campo__etiqueta" htmlFor={id}>
                {etiqueta}
                {obligatorio && (
                    <>
                        <span className="campo__obligatorio" aria-hidden="true"> *</span>
                        <span className="solo-lector"> (obligatorio)</span>
                    </>
                )}
            </label>
            {ayuda && <span id={idAyuda} className="campo__ayuda">{ayuda}</span>}
            <input
                id={id}
                name={id}
                type={tipo}
                className="campo__control"
                value={valor}
                onChange={(evento) => onChange(evento.target.value)}
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={descripcion}
                required={obligatorio}
                {...resto}
            />
            {error && <span id={idError} className="campo__error">{error}</span>}
        </div>
    );
}