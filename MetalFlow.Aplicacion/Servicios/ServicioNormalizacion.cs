using System.Globalization;
using System.Text;
using MetalFlow.Dominio.Entidades;
using MetalFlow.Dominio.Enumeraciones;

namespace MetalFlow.Aplicacion.Servicios;

/// <summary>
/// Normalización de los valores procedentes de la carga masiva (RF-02, RD-03).
///
/// Traduce a la representación del sistema los valores que cada empresa
/// expresa según su propia práctica: la designación de la aleación, la unidad
/// de las dimensiones, el separador decimal y la clasificación regulatoria.
/// Ninguna de sus operaciones adivina: un valor que no admite una
/// interpretación inequívoca se rechaza, y el proceso micro-ETL lo registra
/// como incidencia de la fila.
///
/// El servicio carece de estado y no accede a la base de datos: recibe el
/// catálogo de materiales ya consultado, de modo que una carga de miles de
/// filas no multiplique las consultas.
/// </summary>
public class ServicioNormalizacion
{
    /// <summary>
    /// Sinónimos habituales en el sector de las designaciones del catálogo
    /// normalizado, expresados como alias y designación de destino.
    ///
    /// Se recogen tres familias de equivalencias: la designación abreviada de
    /// uso común en taller (304, 5754), el número de material europeo de la
    /// norma EN 10027-2 (1.4301) y la designación simbólica o la antigua
    /// designación nacional (X5CrNi18-10, AlMg3, St37-2). Las equivalencias se
    /// limitan a las que son exactas: 316 no equivale a 316L, por diferir en
    /// el contenido máximo de carbono, y St52-3 se corresponde con S355J2 y no
    /// con S355JR, por lo que ninguna de ellas se incluye.
    ///
    /// El diccionario reside en el código y no en la base de datos. La
    /// alternativa de una tabla de sinónimos permitiría ampliarlos sin
    /// desplegar una nueva versión, pero introduciría en el modelo una entidad
    /// que no responde a requisito alguno; se identifica como línea futura.
    /// </summary>
    private static readonly (string Alias, string Designacion)[] Sinonimos =
    {
        // Acero al carbono (EN 10025-2)
        ("S235", "S235JR"), ("1.0038", "S235JR"), ("St37-2", "S235JR"),
        ("S275", "S275JR"), ("1.0044", "S275JR"), ("St44-2", "S275JR"),
        ("S355", "S355JR"), ("1.0045", "S355JR"),

        // Acero inoxidable (EN 10088-2)
        ("304", "AISI 304"), ("1.4301", "AISI 304"), ("X5CrNi18-10", "AISI 304"),
        ("Inox 304", "AISI 304"),
        ("316L", "AISI 316L"), ("1.4404", "AISI 316L"), ("X2CrNiMo17-12-2", "AISI 316L"),
        ("Inox 316L", "AISI 316L"),

        // Aluminio (EN 485-2)
        ("5754", "EN AW-5754"), ("AW-5754", "EN AW-5754"), ("AA5754", "EN AW-5754"),
        ("AlMg3", "EN AW-5754"),
        ("6082", "EN AW-6082"), ("AW-6082", "EN AW-6082"), ("AA6082", "EN AW-6082"),
        ("AlSi1MgMn", "EN AW-6082")
    };

    /// <summary>Índice de los sinónimos por su forma simplificada.</summary>
    private static readonly Dictionary<string, string> IndiceDeSinonimos =
        Sinonimos.ToDictionary(s => ClaveDeDesignacion(s.Alias), s => s.Designacion);

    /// <summary>Factores de conversión a milímetros de las unidades admitidas.</summary>
    private static readonly Dictionary<string, decimal> FactoresAMilimetros = new()
    {
        ["mm"] = 1m,
        ["cm"] = 10m,
        ["m"] = 1000m
    };

    /// <summary>
    /// Resuelve la designación indicada en el archivo frente al catálogo
    /// normalizado. Se comprueba primero la designación tal como figura en el
    /// catálogo, con independencia de mayúsculas, espacios y guiones, y a
    /// continuación los sinónimos reconocidos.
    /// </summary>
    /// <returns>El identificador del material, o nulo si no se reconoce.</returns>
    public int? ResolverMaterial(string designacion, IReadOnlyList<Material> catalogo)
    {
        var clave = ClaveDeDesignacion(designacion);
        if (clave.Length == 0) return null;

        var directo = catalogo.FirstOrDefault(m => ClaveDeDesignacion(m.Designacion) == clave);
        if (directo is not null) return directo.Id;

        if (!IndiceDeSinonimos.TryGetValue(clave, out var destino)) return null;

        return catalogo.FirstOrDefault(m => m.Designacion == destino)?.Id;
    }

    /// <summary>
    /// Obtiene el factor de conversión a milímetros de la unidad indicada. La
    /// ausencia de unidad se interpreta como milímetros, unidad de referencia
    /// del sistema (RD-03).
    /// </summary>
    public bool IntentarObtenerFactor(string? unidad, out decimal factor)
    {
        if (string.IsNullOrWhiteSpace(unidad))
        {
            factor = 1m;
            return true;
        }

        return FactoresAMilimetros.TryGetValue(unidad.Trim().ToLowerInvariant(), out factor);
    }

    /// <summary>
    /// Interpreta un número decimal admitiendo indistintamente la coma o el
    /// punto como separador decimal, pues la hoja de cálculo emplea uno u otro
    /// según su configuración regional.
    ///
    /// No se admiten separadores de millares. Un valor con más de un
    /// separador, como 1.200,5, se rechaza en lugar de interpretarse, porque
    /// su lectura depende de una convención que el archivo no declara.
    /// </summary>
    public bool IntentarLeerDecimal(string texto, out decimal valor)
    {
        valor = 0m;
        var limpio = texto.Trim();
        var separadores = limpio.Count(c => c == ',' || c == '.');
        if (limpio.Length == 0 || separadores > 1) return false;

        return decimal.TryParse(
            limpio.Replace(',', '.'),
            NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint,
            CultureInfo.InvariantCulture,
            out valor);
    }

    /// <summary>Interpreta un número entero, sin admitir parte decimal.</summary>
    public bool IntentarLeerEntero(string texto, out int valor)
        => int.TryParse(texto.Trim(), NumberStyles.AllowLeadingSign,
                        CultureInfo.InvariantCulture, out valor);

    /// <summary>
    /// Interpreta la clasificación regulatoria (RD-01) con independencia de
    /// mayúsculas y tildes. No existe valor por defecto: la clasificación es
    /// una declaración de la empresa sobre la naturaleza jurídica del
    /// material, y el sistema no puede emitirla en su nombre.
    /// </summary>
    public ClasificacionRegulatoria? ResolverClasificacion(string texto)
        => Simplificar(texto) switch
        {
            "excedente" => ClasificacionRegulatoria.Excedente,
            "subproducto" => ClasificacionRegulatoria.Subproducto,
            _ => null
        };

    /// <summary>
    /// Reduce un texto a minúsculas sin tildes, conservando únicamente letras
    /// y dígitos. Se emplea para comparar nombres de columna y valores
    /// cerrados con tolerancia a las variaciones de escritura: «Peso (kg)»,
    /// «peso_kg» y «PESO KG» se reducen a la misma forma.
    /// </summary>
    public static string Simplificar(string texto)
    {
        var descompuesto = texto.Normalize(NormalizationForm.FormD);
        var resultado = new StringBuilder(descompuesto.Length);

        foreach (var caracter in descompuesto)
        {
            if (char.IsLetterOrDigit(caracter))
                resultado.Append(char.ToLowerInvariant(caracter));
        }

        return resultado.ToString();
    }

    /// <summary>
    /// Forma de comparación de una designación: en mayúsculas, sin espacios,
    /// guiones ni guiones bajos. El punto se conserva por formar parte del
    /// número de material (1.4301), y la coma se sustituye por punto, pues una
    /// hoja de cálculo con configuración regional española puede escribir
    /// 1,4301.
    /// </summary>
    private static string ClaveDeDesignacion(string designacion)
    {
        var resultado = new StringBuilder(designacion.Length);

        foreach (var caracter in designacion.Trim())
        {
            if (caracter is ' ' or '-' or '_') continue;
            resultado.Append(caracter == ',' ? '.' : char.ToUpperInvariant(caracter));
        }

        return resultado.ToString();
    }
}
