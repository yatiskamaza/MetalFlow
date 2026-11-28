namespace MetalFlow.Aplicacion.Dtos;

/// <summary>
/// Informe de una carga masiva (CU-03, CU-05). Se devuelve en la propia
/// respuesta de la carga, conforme a CT-02, y puede consultarse de nuevo
/// mediante su identificador.
///
/// Los recuentos se refieren a filas de datos; una fila rechazada puede dar
/// lugar a varias incidencias, una por cada campo erróneo.
/// </summary>
public class InformeCargaDto
{
    public Guid Id { get; set; }
    public string NombreArchivo { get; set; } = null!;
    public DateTime FechaCarga { get; set; }

    public int FilasTotales { get; set; }
    public int FilasValidas { get; set; }
    public int FilasRechazadas { get; set; }

    /// <summary>Porcentaje de filas incorporadas al inventario.</summary>
    public decimal TasaExito { get; set; }

    /// <summary>Incidencias ordenadas por número de fila.</summary>
    public IReadOnlyList<IncidenciaCargaDto> Incidencias { get; set; } = [];
}