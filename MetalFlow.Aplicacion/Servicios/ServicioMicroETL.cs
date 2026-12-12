using MetalFlow.Aplicacion.Abstracciones;
using MetalFlow.Aplicacion.Dtos;
using MetalFlow.Aplicacion.Excepciones;
using MetalFlow.Dominio.Entidades;
using MetalFlow.Dominio.Enumeraciones;
using MetalFlow.Dominio.Repositorios;

namespace MetalFlow.Aplicacion.Servicios;

/// <summary>
/// Orquesta la carga masiva de inventario mediante archivo CSV (CU-03) y la
/// consulta del historial de cargas y de su informe (CU-05), que materializan
/// el requisito RF-02.
///
/// El proceso se articula en las tres fases del modelo ETL. La extracción
/// interpreta el archivo y comprueba su admisibilidad antes de procesar fila
/// alguna (CU-03, E2). La transformación valida y normaliza cada fila de
/// forma independiente, de modo que una fila inconsistente se registra como
/// incidencia sin interrumpir las restantes (CU-03, E1). La carga persiste en
/// una única transacción el registro de la carga, sus incidencias y los
/// ítems válidos, que se confirman o se revierten en bloque (CU-03, E3).
/// </summary>
public class ServicioMicroETL
{
    // -----------------------------------------------------------------------
    // Estructura del archivo
    // -----------------------------------------------------------------------

    private const string ColumnaMaterial = "material";
    private const string ColumnaLargo = "largo";
    private const string ColumnaAncho = "ancho";
    private const string ColumnaEspesor = "espesor";
    private const string ColumnaUnidad = "unidad";
    private const string ColumnaCantidad = "cantidad";
    private const string ColumnaClasificacion = "clasificacion";
    private const string ColumnaPeso = "peso_kg";
    private const string ColumnaUbicacion = "ubicacion";

    private static readonly string[] ColumnasObligatorias =
    {
        ColumnaMaterial, ColumnaLargo, ColumnaAncho, ColumnaEspesor,
        ColumnaCantidad, ColumnaClasificacion
    };

    /// <summary>
    /// Correspondencia entre la forma simplificada de cada cabecera y la
    /// columna que representa. La simplificación hace indiferentes las
    /// mayúsculas, las tildes, los espacios y los signos: «Clasificación»,
    /// «PESO (kg)» y «peso_kg» se reconocen sin necesidad de que la empresa
    /// adapte la cabecera de su exportación.
    /// </summary>
    private static readonly Dictionary<string, string> ColumnasPorClave = new()
    {
        ["material"] = ColumnaMaterial,
        ["largo"] = ColumnaLargo,
        ["ancho"] = ColumnaAncho,
        ["espesor"] = ColumnaEspesor,
        ["unidad"] = ColumnaUnidad,
        ["cantidad"] = ColumnaCantidad,
        ["clasificacion"] = ColumnaClasificacion,
        ["pesokg"] = ColumnaPeso,
        ["peso"] = ColumnaPeso,
        ["ubicacion"] = ColumnaUbicacion
    };

    // -----------------------------------------------------------------------
    // Límites de los valores. Coinciden con los del alta manual
    // (CrearItemInventarioDto) y con la precisión de las columnas de la base
    // de datos, de modo que ambas vías de incorporación admitan exactamente
    // los mismos datos.
    // -----------------------------------------------------------------------

    private const decimal DimensionMinimaMm = 0.01m;
    private const decimal DimensionMaximaMm = 99999.99m;
    private const decimal PesoMinimoKg = 0.01m;
    private const decimal PesoMaximoKg = 9999999.99m;
    private const int LongitudMaximaUbicacion = 100;

    // Longitudes de las columnas de INCIDENCIA_CARGA
    private const int LongitudMaximaValor = 255;
    private const int LongitudMaximaMensaje = 255;
    private const int LongitudMaximaNombreArchivo = 255;

    // -----------------------------------------------------------------------
    // Categorías de incidencia
    // -----------------------------------------------------------------------

    private const string ErrorObligatorio = "Obligatorio";
    private const string ErrorFormato = "Formato";
    private const string ErrorRango = "Rango";
    private const string ErrorMaterial = "MaterialNoReconocido";
    private const string ErrorClasificacion = "ClasificacionNoValida";

    private readonly IUnitOfWork _unidadDeTrabajo;
    private readonly ILectorCsv _lector;
    private readonly ServicioNormalizacion _normalizacion;

    public ServicioMicroETL(
        IUnitOfWork unidadDeTrabajo, ILectorCsv lector, ServicioNormalizacion normalizacion)
    {
        _unidadDeTrabajo = unidadDeTrabajo;
        _lector = lector;
        _normalizacion = normalizacion;
    }

    /// <summary>
    /// CU-03. Procesa el archivo y devuelve el informe de la carga.
    ///
    /// Todas las filas se validan y transforman en memoria antes de abrir la
    /// transacción, que se limita a la persistencia del resultado. El efecto
    /// es el mismo que el de validar dentro de ella —todo el resultado se
    /// confirma o se revierte en bloque—, pero la transacción no permanece
    /// abierta mientras se procesan hasta cinco mil filas.
    /// </summary>
    public async Task<InformeCargaDto> CargarAsync(
        Guid empresaId, string nombreArchivo, long tamano, Stream contenido,
        CancellationToken ct = default)
    {
        await ComprobarEmpresaVerificadaAsync(empresaId, ct);

        // --- Extracción: admisibilidad del archivo (CU-03, E2) ---
        ComprobarArchivo(nombreArchivo, tamano);
        var bytes = await LeerContenidoAsync(contenido, ct);
        var documento = _lector.Leer(bytes);
        var columnas = ResolverColumnas(documento.Cabeceras);
        ComprobarNumeroDeFilas(documento.Filas.Count);

        // --- Transformación: validación y normalización fila a fila ---
        // El catálogo se consulta una sola vez para todo el archivo.
        var catalogo = await _unidadDeTrabajo.Materiales.ListarAsync(ct);
        var carga = new CargaInventario(empresaId, NormalizarNombreArchivo(nombreArchivo));
        var items = new List<ItemInventario>();

        foreach (var fila in documento.Filas)
        {
            var errores = new List<(string Campo, string? ValorOriginal, string TipoError, string Mensaje)>();
            var item = InterpretarFila(fila, columnas, catalogo, empresaId, carga.Id, errores);

            if (item is null)
            {
                carga.RegistrarFilaRechazada(fila.NumeroFila, errores);
            }
            else
            {
                items.Add(item);
                carga.RegistrarFilaValida();
            }
        }

        // --- Carga: persistencia atómica (CU-03, E3) ---
        await _unidadDeTrabajo.IniciarTransaccionAsync(ct);

        try
        {
            // La carga se incorpora al contexto una vez registradas sus
            // incidencias, y no antes. Al incorporar una entidad, el marco de
            // persistencia marca como nuevas todas las que le son alcanzables;
            // en cambio, las que se añadiesen después a su colección se
            // descubrirían en la confirmación, y al tener ya asignado su
            // identificador se tratarían como registros existentes que
            // actualizar en lugar de insertar.
            await _unidadDeTrabajo.Cargas.AgregarAsync(carga, ct);
            await _unidadDeTrabajo.Items.AgregarRangoAsync(items, ct);
            await _unidadDeTrabajo.ConfirmarAsync(ct);
        }
        catch
        {
            await _unidadDeTrabajo.RevertirAsync(ct);
            throw;
        }

        return Proyectar(carga);
    }

    /// <summary>
    /// CU-05, paso 1. Historial de las cargas de la empresa, de la más
    /// reciente a la más antigua. Cada entrada incorpora sus recuentos, pero
    /// no el detalle de las incidencias, que se obtiene al consultar la carga
    /// concreta: un historial extenso arrastraría en otro caso miles de
    /// incidencias que la empresa no ha solicitado.
    /// </summary>
    public async Task<IReadOnlyList<ResumenCargaDto>> ListarPropiasAsync(
        Guid empresaId, CancellationToken ct = default)
    {
        var cargas = await _unidadDeTrabajo.Cargas.BuscarAsync(c => c.EmpresaId == empresaId, ct);

        return cargas
            .OrderByDescending(c => c.FechaCarga)
            .Select(c => new ResumenCargaDto
            {
                Id = c.Id,
                NombreArchivo = c.NombreArchivo,
                FechaCarga = c.FechaCarga,
                FilasTotales = c.FilasTotales,
                FilasValidas = c.FilasValidas,
                FilasRechazadas = c.FilasRechazadas,
                TasaExito = c.TasaExito()
            })
            .ToList();
    }

    /// <summary>
    /// CU-05, pasos 2 a 4. Informe de una carga propia. La comprobación de pertenencia
    /// impide que una empresa consulte las cargas de otra alterando el
    /// identificador de la petición (Tabla 23, A01).
    /// </summary>
    public async Task<InformeCargaDto> ObtenerInformeAsync(
        Guid cargaId, Guid empresaId, CancellationToken ct = default)
    {
        var carga = await _unidadDeTrabajo.Cargas.ObtenerUnoAsync(
            c => c.Id == cargaId, ct, c => c.Incidencias)
            ?? throw new ExcepcionNoEncontrado("La carga solicitada no existe.");

        if (carga.EmpresaId != empresaId)
            throw new ExcepcionAccesoDenegado();

        return Proyectar(carga);
    }

    // -----------------------------------------------------------------------
    // Extracción
    // -----------------------------------------------------------------------

    /// <summary>
    /// Comprobaciones previas sobre el archivo declarado. El tipo se acredita
    /// por la extensión y, de forma efectiva, por su interpretación posterior
    /// como CSV: el tipo de contenido que declara el navegador no resulta
    /// fiable, pues varía según el sistema operativo y las aplicaciones
    /// instaladas.
    /// </summary>
    private static void ComprobarArchivo(string nombreArchivo, long tamano)
    {
        if (!string.Equals(Path.GetExtension(nombreArchivo), ".csv", StringComparison.OrdinalIgnoreCase))
            throw new ExcepcionDeNegocio("Solo se admiten archivos con extensión .csv.");

        if (tamano == 0)
            throw new ExcepcionDeNegocio("El archivo está vacío.");

        if (tamano > CargaInventario.MaximoBytes)
            throw new ExcepcionDeNegocio("El archivo supera el tamaño máximo admitido de 2 MB.");
    }

    /// <summary>
    /// Lee el contenido del archivo imponiendo el límite de tamaño sobre los
    /// bytes efectivamente recibidos, y no solo sobre el tamaño declarado.
    /// </summary>
    private static async Task<byte[]> LeerContenidoAsync(Stream contenido, CancellationToken ct)
    {
        using var memoria = new MemoryStream();
        var bufer = new byte[81920];
        int leidos;

        while ((leidos = await contenido.ReadAsync(bufer, ct)) > 0)
        {
            if (memoria.Length + leidos > CargaInventario.MaximoBytes)
                throw new ExcepcionDeNegocio("El archivo supera el tamaño máximo admitido de 2 MB.");

            memoria.Write(bufer, 0, leidos);
        }

        return memoria.ToArray();
    }

    /// <summary>
    /// Localiza cada columna por su nombre, no por su posición: el orden es
    /// libre y las columnas no reconocidas se ignoran, pues las exportaciones
    /// de las herramientas de gestión incorporan habitualmente campos ajenos
    /// al inventario. La ausencia de una columna obligatoria rechaza el
    /// archivo antes de procesarlo, porque todas sus filas resultarían
    /// rechazadas por el mismo motivo.
    /// </summary>
    private static Dictionary<string, int> ResolverColumnas(IReadOnlyList<string> cabeceras)
    {
        var posiciones = new Dictionary<string, int>();

        for (var i = 0; i < cabeceras.Count; i++)
        {
            var clave = ServicioNormalizacion.Simplificar(cabeceras[i]);
            if (!ColumnasPorClave.TryGetValue(clave, out var columna)) continue;

            if (!posiciones.TryAdd(columna, i))
                throw new ExcepcionDeNegocio(
                    $"La columna «{columna}» figura más de una vez en la cabecera.");
        }

        var ausentes = ColumnasObligatorias.Where(c => !posiciones.ContainsKey(c)).ToList();

        if (ausentes.Count > 0)
            throw new ExcepcionDeNegocio(
                $"Faltan columnas obligatorias en la cabecera: {string.Join(", ", ausentes)}. " +
                "Columnas admitidas: material, largo, ancho, espesor, unidad, cantidad, " +
                "clasificacion, peso_kg y ubicacion.");

        return posiciones;
    }

    private static void ComprobarNumeroDeFilas(int filas)
    {
        if (filas == 0)
            throw new ExcepcionDeNegocio("El archivo no contiene filas de datos.");

        if (filas > CargaInventario.MaximoFilas)
            throw new ExcepcionDeNegocio(
                $"El archivo contiene {filas} filas de datos y el máximo admitido es " +
                $"de {CargaInventario.MaximoFilas}.");
    }

    // -----------------------------------------------------------------------
    // Transformación
    // -----------------------------------------------------------------------

    /// <summary>
    /// Valida y normaliza una fila. Se examinan todos sus campos aunque el
    /// primero ya resulte erróneo, de modo que el informe recoja de una vez
    /// todas las correcciones que la fila requiere.
    /// </summary>
    /// <returns>El ítem resultante, o nulo si la fila presenta incidencias.</returns>
    private ItemInventario? InterpretarFila(
        FilaCsv fila, Dictionary<string, int> columnas, IReadOnlyList<Material> catalogo,
        Guid empresaId, Guid cargaId,
        List<(string Campo, string? ValorOriginal, string TipoError, string Mensaje)> errores)
    {
        string Valor(string columna) =>
            columnas.TryGetValue(columna, out var i) && i < fila.Valores.Count
                ? fila.Valores[i].Trim()
                : string.Empty;

        void Registrar(string campo, string? valor, string tipo, string mensaje) =>
            errores.Add((campo, Recortar(valor, LongitudMaximaValor), tipo,
                         Recortar(mensaje, LongitudMaximaMensaje)!));

        // Material (RD-03)
        var textoMaterial = Valor(ColumnaMaterial);
        int? materialId = null;

        if (textoMaterial.Length == 0)
        {
            Registrar(ColumnaMaterial, null, ErrorObligatorio,
                "La designación del material es obligatoria.");
        }
        else
        {
            materialId = _normalizacion.ResolverMaterial(textoMaterial, catalogo);

            if (materialId is null)
                Registrar(ColumnaMaterial, textoMaterial, ErrorMaterial,
                    "La designación no corresponde a ningún material del catálogo normalizado.");
        }

        // Unidad de las dimensiones
        var textoUnidad = Valor(ColumnaUnidad);
        var unidadValida = _normalizacion.IntentarObtenerFactor(textoUnidad, out var factor);

        if (!unidadValida)
            Registrar(ColumnaUnidad, textoUnidad, ErrorFormato,
                "La unidad ha de ser mm, cm o m. Si se omite, se entiende expresada en mm.");

        // Dimensiones (RF-04)
        var largo = LeerDimension(ColumnaLargo, "El largo", Valor(ColumnaLargo), factor, unidadValida, Registrar);
        var ancho = LeerDimension(ColumnaAncho, "El ancho", Valor(ColumnaAncho), factor, unidadValida, Registrar);
        var espesor = LeerDimension(ColumnaEspesor, "El espesor", Valor(ColumnaEspesor), factor, unidadValida, Registrar);

        // Cantidad
        var textoCantidad = Valor(ColumnaCantidad);
        int? cantidad = null;

        if (textoCantidad.Length == 0)
            Registrar(ColumnaCantidad, null, ErrorObligatorio, "La cantidad es obligatoria.");
        else if (!_normalizacion.IntentarLeerEntero(textoCantidad, out var unidades))
            Registrar(ColumnaCantidad, textoCantidad, ErrorFormato,
                "La cantidad ha de ser un número entero.");
        else if (unidades < 1)
            Registrar(ColumnaCantidad, textoCantidad, ErrorRango,
                "La cantidad ha de ser de al menos una unidad.");
        else
            cantidad = unidades;

        // Clasificación regulatoria (RD-01)
        var textoClasificacion = Valor(ColumnaClasificacion);
        ClasificacionRegulatoria? clasificacion = null;

        if (textoClasificacion.Length == 0)
        {
            Registrar(ColumnaClasificacion, null, ErrorObligatorio,
                "La clasificación regulatoria es obligatoria.");
        }
        else
        {
            clasificacion = _normalizacion.ResolverClasificacion(textoClasificacion);

            if (clasificacion is null)
                Registrar(ColumnaClasificacion, textoClasificacion, ErrorClasificacion,
                    "La clasificación ha de ser «excedente» o «subproducto».");
        }

        // Peso (opcional)
        var textoPeso = Valor(ColumnaPeso);
        decimal? peso = null;

        if (textoPeso.Length > 0)
        {
            if (!_normalizacion.IntentarLeerDecimal(textoPeso, out var kilos))
                Registrar(ColumnaPeso, textoPeso, ErrorFormato,
                    "El peso no es un número válido. Use la coma o el punto como separador " +
                    "decimal, sin separador de millares.");
            else if (kilos <= 0)
                Registrar(ColumnaPeso, textoPeso, ErrorRango,
                    "El peso, de indicarse, ha de ser un valor positivo en kilogramos.");
            else
            {
                // Los límites se comprueban sobre el valor ya redondeado, como en las
                // dimensiones: un peso positivo que el redondeo reduciría a cero se
                // rechaza, en lugar de registrarse como 0,00 kg.
                var redondeado = Math.Round(kilos, 2, MidpointRounding.AwayFromZero);

                if (redondeado < PesoMinimoKg || redondeado > PesoMaximoKg)
                    Registrar(ColumnaPeso, textoPeso, ErrorRango,
                        "El peso, de indicarse, ha de estar comprendido entre 0,01 y 9.999.999,99 kg.");
                else
                    peso = redondeado;
            }
        }

        // Ubicación (opcional)
        var ubicacion = Valor(ColumnaUbicacion);

        if (ubicacion.Length > LongitudMaximaUbicacion)
            Registrar(ColumnaUbicacion, ubicacion, ErrorRango,
                $"La ubicación no puede superar los {LongitudMaximaUbicacion} caracteres.");

        if (errores.Count > 0) return null;

        // La entidad valida de nuevo sus invariantes y fija la orientación de
        // las dimensiones. Su rechazo no debería producirse tras las
        // comprobaciones anteriores, pero de producirse se registra como
        // incidencia de la fila y no interrumpe la carga.
        try
        {
            return new ItemInventario(
                empresaId, materialId!.Value, largo!.Value, ancho!.Value, espesor!.Value,
                cantidad!.Value, clasificacion!.Value, peso,
                ubicacion.Length == 0 ? null : ubicacion, cargaId);
        }
        catch (ArgumentException ex)
        {
            Registrar("fila", null, ErrorRango, ex.Message);
            return null;
        }
    }

    /// <summary>
    /// Interpreta una dimensión y la convierte a milímetros (RD-03). Si la
    /// unidad de la fila no es válida, se comprueba el formato del número pero
    /// no su rango, que carece de sentido sin una unidad conocida.
    /// </summary>
    private decimal? LeerDimension(
        string columna, string denominacion, string texto, decimal factor, bool unidadValida,
        Action<string, string?, string, string> registrar)
    {
        if (texto.Length == 0)
        {
            registrar(columna, null, ErrorObligatorio, $"{denominacion} es obligatorio.");
            return null;
        }

        if (!_normalizacion.IntentarLeerDecimal(texto, out var valor))
        {
            registrar(columna, texto, ErrorFormato,
                $"{denominacion} no es un número válido. Use la coma o el punto como " +
                "separador decimal, sin separador de millares.");
            return null;
        }

        if (!unidadValida) return null;

        if (valor <= 0)
        {
            registrar(columna, texto, ErrorRango, $"{denominacion} ha de ser un valor positivo.");
            return null;
        }

        var milimetros = Math.Round(valor * factor, 2, MidpointRounding.AwayFromZero);

        if (milimetros < DimensionMinimaMm || milimetros > DimensionMaximaMm)
        {
            registrar(columna, texto, ErrorRango,
                $"{denominacion} ha de estar comprendido entre 0,01 y 99.999,99 mm.");
            return null;
        }

        return milimetros;
    }

    // -----------------------------------------------------------------------
    // Auxiliares
    // -----------------------------------------------------------------------

    private async Task ComprobarEmpresaVerificadaAsync(Guid empresaId, CancellationToken ct)
    {
        var empresa = await _unidadDeTrabajo.Empresas.ObtenerPorIdAsync(empresaId, ct)
            ?? throw new ExcepcionAccesoDenegado();

        // RD-02: la operativa queda condicionada a la verificación previa de
        // la condición profesional de la empresa (CU-10).
        if (!empresa.Verificada)
            throw new ExcepcionDeNegocio(
                "La empresa se encuentra pendiente de verificación y no puede " +
                "incorporar material al catálogo.");
    }

    /// <summary>
    /// Conserva únicamente el nombre del archivo, sin la ruta que algunos
    /// navegadores incorporan, y lo ajusta a la longitud de la columna.
    /// </summary>
    private static string NormalizarNombreArchivo(string nombreArchivo)
        => Recortar(Path.GetFileName(nombreArchivo), LongitudMaximaNombreArchivo)!;

    private static string? Recortar(string? texto, int longitud)
        => texto is null || texto.Length <= longitud ? texto : texto[..longitud];

    private static InformeCargaDto Proyectar(CargaInventario carga) => new()
    {
        Id = carga.Id,
        NombreArchivo = carga.NombreArchivo,
        FechaCarga = carga.FechaCarga,
        FilasTotales = carga.FilasTotales,
        FilasValidas = carga.FilasValidas,
        FilasRechazadas = carga.FilasRechazadas,
        TasaExito = carga.TasaExito(),
        Incidencias = carga.Incidencias
            .OrderBy(i => i.NumeroFila)
            .Select(i => new IncidenciaCargaDto
            {
                NumeroFila = i.NumeroFila,
                Campo = i.Campo,
                ValorOriginal = i.ValorOriginal,
                TipoError = i.TipoError,
                Mensaje = i.Mensaje
            })
            .ToList()
    };
}