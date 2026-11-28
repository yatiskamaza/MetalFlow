namespace MetalFlow.Aplicacion.Abstracciones;

/// <summary>
/// Interpretación sintáctica de un archivo CSV (RF-02, CT-02).
///
/// La interfaz se declara en la capa de aplicación y se implementa en la de
/// infraestructura sobre una biblioteca concreta, conforme al mismo criterio
/// de inversión de dependencias aplicado a la derivación de contraseñas y a la
/// emisión de tokens. El lector se limita a la sintaxis del archivo
/// —codificación, separador y división en campos—; la interpretación de cada
/// valor corresponde al proceso micro-ETL.
/// </summary>
public interface ILectorCsv
{
    /// <summary>
    /// Interpreta el contenido íntegro del archivo. La primera fila se trata
    /// como cabecera y las filas vacías se omiten conservando la numeración,
    /// de modo que el número de fila de cada registro coincida con el que la
    /// empresa ve en su hoja de cálculo.
    /// </summary>
    /// <exception cref="Excepciones.ExcepcionDeNegocio">
    /// Si el archivo carece de cabecera o no puede interpretarse como CSV.
    /// </exception>
    DocumentoCsv Leer(byte[] contenido);
}