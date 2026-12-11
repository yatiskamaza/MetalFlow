using MetalFlow.API.Extensiones;
using MetalFlow.Aplicacion.Dtos;
using MetalFlow.Aplicacion.Excepciones;
using MetalFlow.Aplicacion.Servicios;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MetalFlow.API.Controllers;

/// <summary>
/// Gestión del perfil de la empresa por la propia empresa (CU-12), conforme al
/// contrato recogido en la Tabla 19.
///
/// Los extremos quedan abiertos a ambos roles de empresa y cerrados al
/// administrador, que carece de empresa. No reciben identificador alguno en la
/// ruta: la cuenta se obtiene del token, de modo que la autorización por
/// pertenencia resulta implícita y ninguna empresa puede actuar sobre el
/// perfil de otra.
/// </summary>
[ApiController]
[Route("api/v1/perfil")]
[Produces("application/json")]
[Authorize(Roles = "Proveedor,Comprador")]
public class PerfilController : ControllerBase
{
    private readonly ServicioIdentidad _identidad;

    public PerfilController(ServicioIdentidad identidad) => _identidad = identidad;

    /// <summary>Datos de la empresa y de su cuenta de acceso.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(PerfilDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Obtener(CancellationToken ct)
        => Ok(await _identidad.ObtenerPerfilAsync(UsuarioId(), ct));

    /// <summary>
    /// Actualiza el domicilio y el contacto comercial. El identificador fiscal
    /// y la razón social no admiten modificación.
    /// </summary>
    [HttpPut("empresa")]
    [ProducesResponseType(typeof(PerfilDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> ActualizarEmpresa(
        [FromBody] ActualizarEmpresaDto datos, CancellationToken ct)
        => Ok(await _identidad.ActualizarEmpresaAsync(UsuarioId(), datos, ct));

    /// <summary>
    /// Actualiza la persona responsable y el correo de acceso. El cambio de
    /// correo exige la contraseña vigente.
    /// </summary>
    [HttpPut("cuenta")]
    [ProducesResponseType(typeof(PerfilDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ActualizarCuenta(
        [FromBody] ActualizarCuentaDto datos, CancellationToken ct)
        => Ok(await _identidad.ActualizarCuentaAsync(UsuarioId(), datos, ct));

    /// <summary>Sustituye la contraseña, previa confirmación de la vigente.</summary>
    [HttpPut("contrasena")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> CambiarContrasena(
        [FromBody] CambioContrasenaDto datos, CancellationToken ct)
    {
        await _identidad.CambiarContrasenaAsync(UsuarioId(), datos, ct);
        return NoContent();
    }

    private Guid UsuarioId() => User.ObtenerUsuarioId() ?? throw new ExcepcionAccesoDenegado();
}