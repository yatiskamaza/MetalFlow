namespace MetalFlow.Aplicacion.Abstracciones;

/// <summary>
/// Fila de datos de un archivo CSV. El número de fila es el que la empresa ve
/// en su hoja de cálculo: la cabecera ocupa la fila 1 y el primer registro, la
/// fila 2. Los valores se conservan como texto, sin interpretar.
/// </summary>
public sealed record FilaCsv(int NumeroFila, IReadOnlyList<string> Valores);