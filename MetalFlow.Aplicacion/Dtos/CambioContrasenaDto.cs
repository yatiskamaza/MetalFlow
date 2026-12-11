using System.ComponentModel.DataAnnotations;

namespace MetalFlow.Aplicacion.Dtos;

/// <summary>
/// Datos de entrada del cambio de contraseña (CU-12). La nueva contraseña se
/// somete a la misma política de longitud y composición que el registro
/// (apartado 5.2.4).
/// </summary>
public class CambioContrasenaDto
{
    [Required(ErrorMessage = "Indique su contraseña actual.")]
    public string PasswordActual { get; set; } = null!;

    [Required(ErrorMessage = "La nueva contraseña es obligatoria.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "La contraseña debe tener al menos 8 caracteres.")]
    [RegularExpression(@"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$", ErrorMessage = "La contraseña debe contener al menos una mayúscula, una minúscula y un número.")]
    public string PasswordNueva { get; set; } = null!;
}