namespace MetalFlow.Aplicacion.Dtos;

/// <summary>
/// Incidencia de una fila rechazada (CU-03 E1, CU-05): identifica la fila, el
/// campo, el valor original y el motivo, de modo que la empresa pueda
/// localizar y corregir el dato en su archivo de origen.
/// </summary>
public class IncidenciaCargaDto
{
    /// <summary>Número de fila tal como figura en la hoja de cálculo.</summary>
    public int NumeroFila { get; set; }

    public string Campo { get; set; } = null!;
    public string? ValorOriginal { get; set; }

    /// <summary>
    /// Categoría del error: Obligatorio, Formato, Rango, MaterialNoReconocido
    /// o ClasificacionNoValida.
    /// </summary>
    public string TipoError { get; set; } = null!;

    public string Mensaje { get; set; } = null!;
}