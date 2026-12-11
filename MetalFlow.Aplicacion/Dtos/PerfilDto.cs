namespace MetalFlow.Aplicacion.Dtos;

/// <summary>
/// Datos de la empresa y de su cuenta de acceso, tal como los consulta la
/// propia empresa (CU-12).
///
/// A diferencia de las respuestas destinadas a otras empresas, incorpora el
/// correo de acceso, que la empresa necesita conocer para gestionarlo. No
/// incorpora, en ningún caso, la contraseña ni su derivación.
/// </summary>
public class PerfilDto
{
    // --- Identidad de la empresa: no modificable (CU-10) ---
    public string Nif { get; set; } = null!;
    public string RazonSocial { get; set; } = null!;
    public bool Verificada { get; set; }
    public DateTime FechaAlta { get; set; }

    // --- Domicilio y contacto comercial: modificables ---
    public string Direccion { get; set; } = null!;
    public string Localidad { get; set; } = null!;
    public string EmailContacto { get; set; } = null!;
    public string? TelefonoContacto { get; set; }

    // --- Cuenta de acceso ---
    public string NombreResponsable { get; set; } = null!;
    public string Email { get; set; } = null!;
    public IReadOnlyList<string> Roles { get; set; } = [];
}