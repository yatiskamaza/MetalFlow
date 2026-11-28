namespace MetalFlow.Dominio.Entidades;

/// <summary>
/// Registro de una ejecución del proceso micro-ETL (RF-02).
/// Materializa la trazabilidad del origen de los datos exigida por RD-04.
/// </summary>
public class CargaInventario
{
    /// <summary>Límites que hacen viable el procesamiento síncrono (CT-02).</summary>
    public const int MaximoFilas = 5000;
    public const long MaximoBytes = 2 * 1024 * 1024;

    public Guid Id { get; private set; }

    public Guid EmpresaId { get; private set; }
    public Empresa Empresa { get; private set; } = null!;

    public string NombreArchivo { get; private set; } = null!;
    public DateTime FechaCarga { get; private set; }
    public int FilasTotales { get; private set; }
    public int FilasValidas { get; private set; }
    public int FilasRechazadas { get; private set; }

    private readonly List<IncidenciaCarga> _incidencias = new();
    public IReadOnlyCollection<IncidenciaCarga> Incidencias => _incidencias.AsReadOnly();

    public ICollection<ItemInventario> ItemsGenerados { get; private set; } = new List<ItemInventario>();

    private CargaInventario() { }

    public CargaInventario(Guid empresaId, string nombreArchivo)
    {
        Id = Guid.NewGuid();
        EmpresaId = empresaId;
        NombreArchivo = nombreArchivo;
        FechaCarga = DateTime.UtcNow;
    }

    public void RegistrarFilaValida()
    {
        FilasTotales++;
        FilasValidas++;
    }

    /// <summary>
    /// Registra una fila inconsistente sin interrumpir el procesamiento del
    /// resto, conforme al criterio de aceptación de RF-02.
    ///
    /// Una misma fila puede presentar varios campos erróneos. Se registra una
    /// incidencia por cada uno de ellos, de modo que la empresa pueda corregir
    /// el archivo de una sola vez, pero la fila se computa una única vez como
    /// rechazada: los recuentos del informe se refieren a filas, no a
    /// incidencias.
    /// </summary>
    public void RegistrarFilaRechazada(
        int numeroFila,
        IReadOnlyCollection<(string Campo, string? ValorOriginal, string TipoError, string Mensaje)> errores)
    {
        if (errores.Count == 0)
            throw new ArgumentException(
                "Una fila rechazada ha de presentar al menos una incidencia.", nameof(errores));

        FilasTotales++;
        FilasRechazadas++;

        foreach (var error in errores)
            _incidencias.Add(new IncidenciaCarga(
                Id, numeroFila, error.Campo, error.ValorOriginal, error.TipoError, error.Mensaje));
    }

    public decimal TasaExito() =>
        FilasTotales == 0 ? 0 : Math.Round((decimal)FilasValidas / FilasTotales * 100, 1);
}
