/**
 * Aviso de error general de una operación, con el identificador de
 * correlación cuando la API lo proporciona. Dicho identificador permite al
 * usuario comunicar la incidencia y localizar su detalle en el registro del
 * servidor sin que la respuesta exponga su causa (apartado 5.2.5).
 */
export default function AvisoError({ error }) {
    if (!error) return null;

    return (
        <div className="aviso aviso--error" role="alert">
            <p>{error.mensaje}</p>
            {error.referencia && (
                <p className="aviso__referencia">Referencia de la incidencia: {error.referencia}</p>
            )}
        </div>
    );
}