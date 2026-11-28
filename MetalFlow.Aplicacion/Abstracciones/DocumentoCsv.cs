namespace MetalFlow.Aplicacion.Abstracciones;

/// <summary>
/// Resultado de la interpretación sintáctica de un archivo CSV: los nombres de
/// columna tal como figuran en la cabecera y las filas de datos no vacías.
/// </summary>
public sealed record DocumentoCsv(IReadOnlyList<string> Cabeceras, IReadOnlyList<FilaCsv> Filas);