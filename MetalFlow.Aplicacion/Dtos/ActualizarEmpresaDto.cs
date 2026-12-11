using System.ComponentModel.DataAnnotations;

namespace MetalFlow.Aplicacion.Dtos;

/// <summary>
/// Datos de entrada de la actualización del domicilio y el contacto comercial
/// de la empresa (CU-12). Aplica las mismas restricciones que el registro
/// (RegistroEmpresaDto) sobre los campos que admiten modificación.
/// </summary>
public class ActualizarEmpresaDto
{
    [Required(ErrorMessage = "La dirección es obligatoria.")]
    [StringLength(200)]
    public string Direccion { get; set; } = null!;

    [Required(ErrorMessage = "La localidad es obligatoria.")]
    [StringLength(100)]
    public string Localidad { get; set; } = null!;

    [Required(ErrorMessage = "El correo de contacto comercial es obligatorio.")]
    [EmailAddress(ErrorMessage = "El correo de contacto no tiene un formato válido.")]
    [StringLength(150)]
    public string EmailContacto { get; set; } = null!;

    [Phone(ErrorMessage = "El teléfono no tiene un formato válido.")]
    [StringLength(20)]
    public string? TelefonoContacto { get; set; }
}