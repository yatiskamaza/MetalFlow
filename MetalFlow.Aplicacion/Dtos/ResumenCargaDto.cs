namespace MetalFlow.Aplicacion.Dtos;

/// <summary>
/// Entrada del historial de cargas de una empresa (CU-05, paso 1). Recoge los
/// recuentos de la carga, pero no el detalle de sus incidencias, que se
/// obtiene al consultar la carga concreta (InformeCargaDto).
/// </summary>
public class ResumenCargaDto
{
    public Guid Id { get; set; }
    public string NombreArchivo { get; set; } = null!;
    public DateTime FechaCarga { get; set; }

    public int FilasTotales { get; set; }
    public int FilasValidas { get; set; }
    public int FilasRechazadas { get; set; }

    /// <summary>Porcentaje de filas incorporadas al inventario.</summary>
    public decimal TasaExito { get; set; }
}