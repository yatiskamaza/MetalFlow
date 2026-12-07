import { useId } from 'react';
import { formatearNumero } from '../utilidades/formato.js';

const ANCHO_LIENZO = 350;
const MARGEN_IZQUIERDO = 30;
const MARGEN_SUPERIOR = 40;
const ANCHO_UTIL = 220;
const ALTO_UTIL = 120;

/** Grosor mínimo dibujado, para que una pieza muy alargada siga siendo visible. */
const LADO_MINIMO = 6;

/**
 * Esquema dimensional de una pieza, dibujado a escala a partir de sus medidas.
 *
 * Sustituye a la fotografía del material, que el diseño descartó: la
 * proporción entre la dimensión mayor y la menor se aprecia de un vistazo y
 * no depende de que la empresa disponga de imágenes. Se representa
 * la vista en planta con sus cotas, y el espesor se indica como texto porque,
 * a la escala de la planta, no sería perceptible.
 *
 * Para los lectores de pantalla, el dibujo se describe mediante su texto
 * alternativo con las tres medidas.
 *
 * La variante compacta, empleada en los listados, dibuja solo la silueta de la
 * pieza: a ese tamaño las cotas no serían legibles, y las medidas figuran ya
 * como texto junto al dibujo.
 */
export default function EsquemaDimensional({ largoMm, anchoMm, espesorMm, compacto = false }) {
    // Identificador propio de cada esquema, para que varios en la misma página
    // no compartan la definición de la punta de flecha.
    const idFlecha = `flecha-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const largo = Number(largoMm);
    const ancho = Number(anchoMm);
    const espesor = Number(espesorMm);
    const valido = largo > 0 && ancho > 0;

    if (!valido) {
        return (
            <div className={`esquema esquema--vacio${compacto ? ' esquema--compacto' : ''}`}>
                <p className="texto-suave">Introduzca las dimensiones para ver el esquema de la pieza.</p>
            </div>
        );
    }

    // La convención del sistema sitúa la dimensión mayor en horizontal
    // (apartado 5.2.6); se aplica también aquí aunque el usuario haya
    // introducido las medidas en otro orden.
    const mayor = Math.max(largo, ancho);
    const menor = Math.min(largo, ancho);

    const escala = Math.min(ANCHO_UTIL / mayor, ALTO_UTIL / menor);
    const anchoDibujo = Math.max(mayor * escala, LADO_MINIMO);
    const altoDibujo = Math.max(menor * escala, LADO_MINIMO);
    const x = MARGEN_IZQUIERDO + (ANCHO_UTIL - anchoDibujo) / 2;
    const y = MARGEN_SUPERIOR;
    // El alto del lienzo se ajusta al de la pieza, para que una pieza alargada
    // no quede rodeada de espacio vacío.
    const altoLienzo = MARGEN_SUPERIOR + altoDibujo + 20;

    const textoMayor = `${formatearNumero(mayor)} mm`;
    const textoMenor = `${formatearNumero(menor)} mm`;
    const textoEspesor = espesor > 0 ? `Espesor: ${formatearNumero(espesor)} mm` : 'Espesor sin indicar';
    const descripcion = `Esquema de la pieza: ${textoMayor} de dimensión mayor, ${textoMenor} de dimensión menor. ${textoEspesor}.`;

    if (compacto) {
        const margen = 4;
        return (
            <figure className="esquema esquema--compacto">
                <svg
                    viewBox={`0 0 ${ANCHO_UTIL + margen * 2} ${altoDibujo + margen * 2}`}
                    role="img"
                    aria-label={descripcion}
                    className="esquema__dibujo"
                >
                    <rect x={margen + (ANCHO_UTIL - anchoDibujo) / 2} y={margen} width={anchoDibujo} height={altoDibujo}
                          className="esquema__pieza" rx="1" />
                </svg>
            </figure>
        );
    }

    const yCotaMayor = y - 14;
    const xCotaMenor = x + anchoDibujo + 14;

    return (
        <figure className="esquema">
            <svg
                viewBox={`0 0 ${ANCHO_LIENZO} ${altoLienzo}`}
                role="img"
                aria-label={descripcion}
                className="esquema__dibujo"
            >
                <defs>
                    <marker id={idFlecha} viewBox="0 0 10 10" refX="5" refY="5"
                            markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M0,1 L9,5 L0,9 z" fill="currentColor" />
                    </marker>
                </defs>

                <rect x={x} y={y} width={anchoDibujo} height={altoDibujo}
                      className="esquema__pieza" rx="1" />

                {/* Cota de la dimensión mayor */}
                <line x1={x} y1={yCotaMayor} x2={x + anchoDibujo} y2={yCotaMayor}
                      className="esquema__cota" markerStart={`url(#${idFlecha})`} markerEnd={`url(#${idFlecha})`} />
                <line x1={x} y1={y - 20} x2={x} y2={y - 2} className="esquema__referencia" />
                <line x1={x + anchoDibujo} y1={y - 20} x2={x + anchoDibujo} y2={y - 2} className="esquema__referencia" />
                <text x={x + anchoDibujo / 2} y={yCotaMayor - 6} textAnchor="middle" className="esquema__texto">
                    {textoMayor}
                </text>

                {/* Cota de la dimensión menor */}
                <line x1={xCotaMenor} y1={y} x2={xCotaMenor} y2={y + altoDibujo}
                      className="esquema__cota" markerStart={`url(#${idFlecha})`} markerEnd={`url(#${idFlecha})`} />
                <line x1={x + anchoDibujo + 2} y1={y} x2={x + anchoDibujo + 20} y2={y} className="esquema__referencia" />
                <line x1={x + anchoDibujo + 2} y1={y + altoDibujo} x2={x + anchoDibujo + 20} y2={y + altoDibujo}
                      className="esquema__referencia" />
                <text x={xCotaMenor + 6} y={y + altoDibujo / 2 + 4} className="esquema__texto">
                    {textoMenor}
                </text>
            </svg>
            <figcaption className="esquema__pie">{textoEspesor}</figcaption>
        </figure>
    );
}