using System.Globalization;
using System.Text;
using CsvHelper;
using CsvHelper.Configuration;
using MetalFlow.Aplicacion.Abstracciones;
using MetalFlow.Aplicacion.Excepciones;

namespace MetalFlow.Infraestructura.ServiciosTecnicos;

/// <summary>
/// Implementación del lector de archivos CSV sobre la biblioteca CsvHelper
/// (Tabla 14), seleccionada para el análisis sintáctico del micro-ETL.
///
/// Resuelve las dos variaciones de formato que introduce la hoja de cálculo
/// según su configuración: la codificación de caracteres y el separador de
/// campos. Ambas se determinan a partir del propio archivo, sin exigir a la
/// empresa que las declare.
/// </summary>
public class LectorCsv : ILectorCsv
{
    /// <summary>
    /// Decodificador UTF-8 que rechaza las secuencias no válidas en lugar de
    /// sustituirlas, lo que permite advertir que el archivo no está codificado
    /// en UTF-8.
    /// </summary>
    private static readonly Encoding Utf8Estricto =
        new UTF8Encoding(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);

    private static readonly Encoding Windows1252;

    static LectorCsv()
    {
        // Las páginas de códigos heredadas no están disponibles por defecto en
        // .NET y han de registrarse antes de su primer uso.
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        Windows1252 = Encoding.GetEncoding(1252);
    }

    public DocumentoCsv Leer(byte[] contenido)
    {
        var texto = Decodificar(contenido);

        var configuracion = new CsvConfiguration(CultureInfo.InvariantCulture)
        {
            Delimiter = DetectarSeparador(texto),

            // Las filas vacías se entregan para conservar la numeración y se
            // descartan a continuación (véase más abajo).
            IgnoreBlankLines = false,

            // Un entrecomillado irregular en un campo no invalida el archivo:
            // el valor se conserva tal como figura y, si resulta incorrecto, la
            // validación de la fila lo registra como incidencia.
            BadDataFound = null
        };

        using var lector = new StringReader(texto);
        using var analizador = new CsvParser(lector, configuracion);

        string[]? cabeceras = null;
        var filas = new List<FilaCsv>();
        var numeroFila = 0;

        try
        {
            while (analizador.Read())
            {
                numeroFila++;
                var valores = analizador.Record ?? [];

                if (cabeceras is null)
                {
                    if (EsVacia(valores))
                        throw new ExcepcionDeNegocio(
                            "La primera fila del archivo ha de contener la cabecera con los " +
                            "nombres de las columnas.");

                    cabeceras = valores;
                    continue;
                }

                // Una hoja de cálculo exporta las filas en blanco como filas
                // de campos vacíos. Se omiten sin registrar incidencia, pero
                // computan en la numeración.
                if (EsVacia(valores)) continue;

                filas.Add(new FilaCsv(numeroFila, valores));
            }
        }
        catch (CsvHelperException)
        {
            throw new ExcepcionDeNegocio(
                "El archivo no tiene un formato CSV interpretable.");
        }

        if (cabeceras is null)
            throw new ExcepcionDeNegocio("El archivo está vacío.");

        return new DocumentoCsv(cabeceras, filas);
    }

    /// <summary>
    /// Determina la codificación del archivo. La hoja de cálculo en español
    /// guarda en UTF-8 con la opción «CSV UTF-8» y en Windows-1252 con la
    /// opción «CSV (delimitado por comas)», sin que el archivo declare cuál
    /// ha empleado. Se procede del siguiente modo:
    ///
    /// 1. Si el archivo comienza con la marca de orden de bytes de UTF-8, se
    ///    decodifica como tal.
    /// 2. En otro caso se intenta la decodificación estricta en UTF-8. Un texto
    ///    en Windows-1252 con caracteres acentuados produce secuencias no
    ///    válidas en UTF-8, de modo que el intento fracasa.
    /// 3. Si fracasa, se decodifica en Windows-1252.
    ///
    /// El orden no es indiferente: un archivo UTF-8 con caracteres acentuados
    /// se decodificaría sin error en Windows-1252, pero con los caracteres
    /// alterados, mientras que lo contrario no sucede.
    ///
    /// Los archivos en UTF-16, que la hoja de cálculo produce con la opción
    /// «Texto Unicode», se rechazan expresamente: dicha opción separa los
    /// campos con tabuladores y no constituye un CSV.
    /// </summary>
    private static string Decodificar(byte[] contenido)
    {
        if (contenido.Length >= 2 &&
            ((contenido[0] == 0xFF && contenido[1] == 0xFE) ||
             (contenido[0] == 0xFE && contenido[1] == 0xFF)))
            throw new ExcepcionDeNegocio(
                "El archivo está codificado en UTF-16. Guárdelo como «CSV UTF-8» o como " +
                "«CSV (delimitado por comas)».");

        var conMarcaUtf8 = contenido.Length >= 3 &&
            contenido[0] == 0xEF && contenido[1] == 0xBB && contenido[2] == 0xBF;

        try
        {
            return conMarcaUtf8
                ? Utf8Estricto.GetString(contenido, 3, contenido.Length - 3)
                : Utf8Estricto.GetString(contenido);
        }
        catch (DecoderFallbackException)
        {
            // Un archivo que declara ser UTF-8 y contiene secuencias no
            // válidas está dañado: reinterpretarlo en otra codificación
            // alteraría su contenido sin advertirlo.
            if (conMarcaUtf8)
                throw new ExcepcionDeNegocio(
                    "El archivo declara la codificación UTF-8 pero contiene caracteres no válidos.");

            return Windows1252.GetString(contenido);
        }
    }

    /// <summary>
    /// Determina el separador de campos a partir de la cabecera. La hoja de
    /// cálculo con configuración regional española separa los campos con punto
    /// y coma, por emplear la coma como separador decimal; con otras
    /// configuraciones emplea la coma.
    ///
    /// Se examina la cabecera, y no el archivo completo, porque los nombres de
    /// columna no contienen comas decimales: en ella, el separador es el único
    /// de los dos signos que aparece. Se descartan los signos situados entre
    /// comillas, que forman parte del nombre y no separan campos.
    /// </summary>
    private static string DetectarSeparador(string texto)
    {
        var puntosYComas = 0;
        var comas = 0;
        var entreComillas = false;

        foreach (var caracter in texto)
        {
            if ((caracter is '\r' or '\n') && !entreComillas) break;

            switch (caracter)
            {
                case '"': entreComillas = !entreComillas; break;
                case ';' when !entreComillas: puntosYComas++; break;
                case ',' when !entreComillas: comas++; break;
            }
        }

        return puntosYComas > 0 && puntosYComas >= comas ? ";" : ",";
    }

    private static bool EsVacia(string[] valores)
        => valores.All(string.IsNullOrWhiteSpace);
}
