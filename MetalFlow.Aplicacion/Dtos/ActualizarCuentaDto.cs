using System.ComponentModel.DataAnnotations;

namespace MetalFlow.Aplicacion.Dtos;

/// <summary>
/// Datos de entrada de la actualización de la cuenta de acceso (CU-12): la
/// persona responsable y el correo con el que se accede.
/// </summary>
public class ActualizarCuentaDto
{
    [Required(ErrorMessage = "El nombre de la persona responsable es obligatorio.")]
    [StringLength(100)]
    public string NombreResponsable { get; set; } = null!;

    [Required(ErrorMessage = "El correo de acceso es obligatorio.")]
    [EmailAddress(ErrorMessage = "El correo de acceso no tiene un formato válido.")]
    [StringLength(150)]
    public string Email { get; set; } = null!;

    /// <summary>
    /// Contraseña vigente. Solo se exige cuando cambia el correo de acceso,
    /// que es una credencial: de este modo no puede sustituirlo quien
    /// encuentre una sesión abierta sin conocer la contraseña.
    /// </summary>
    public string? PasswordActual { get; set; }
}