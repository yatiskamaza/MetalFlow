using System.ComponentModel.DataAnnotations;
using MetalFlow.API.Extensiones;
using MetalFlow.Aplicacion.Dtos;
using MetalFlow.Aplicacion.Servicios;
using MetalFlow.Dominio.Entidades;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MetalFlow.API.Controllers;

/// <summary>
/// Carga masiva de inventario mediante archivo CSV (CU-03) y consulta del
/// historial de cargas y de su informe (CU-05), conforme al contrato recogido
/// en la Tabla 19. Materializa el requisito RF-02.
///
/// Los tres extremos exigen rol de proveedor. El servicio comprueba además que
/// la empresa está verificada al cargar y, al consultar un informe, que la
/// carga le pertenece.
/// </summary>
[ApiController]
[Route("api/v1/cargas")]
[Produces("application/json")]
[Authorize(Roles = "Proveedor")]
public class CargasController : ControllerBase
{
    /// <summary>
    /// Límite de la petición completa. Supera en 1 MB el tamaño máximo del
    /// archivo (CT-02) para dar cabida a la codificación del formulario, de
    /// modo que un archivo que exceda ligeramente el máximo llegue al servicio
    /// y reciba un mensaje explicativo, y no el rechazo genérico del servidor.
    /// </summary>
    private const long LimiteDePeticion = CargaInventario.MaximoBytes + 1024 * 1024;

    private readonly ServicioMicroETL _etl;

    public CargasController(ServicioMicroETL etl) => _etl = etl;

    /// <summary>
    /// Envío de un archivo CSV. La respuesta incorpora el informe de la carga:
    /// el recuento de filas válidas y rechazadas y el detalle de cada
    /// incidencia (CT-02).
    ///
    /// Un archivo inadmisible —extensión, tamaño, número de filas, cabecera o
    /// codificación— se rechaza con código 400 sin procesar fila alguna. Las
    /// filas inconsistentes, en cambio, no impiden la carga: se registran en
    /// el informe y las restantes se incorporan al inventario.
    /// </summary>
    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(LimiteDePeticion)]
    [RequestFormLimits(MultipartBodyLengthLimit = LimiteDePeticion)]
    [ProducesResponseType(typeof(InformeCargaDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Cargar(
        [Required(ErrorMessage = "Debe adjuntarse un archivo CSV en el campo «archivo».")]
        IFormFile archivo,
        CancellationToken ct)
    {
        await using var contenido = archivo.OpenReadStream();

        var informe = await _etl.CargarAsync(
            User.ObtenerEmpresaId(), archivo.FileName, archivo.Length, contenido, ct);

        return CreatedAtAction(nameof(ObtenerInforme), new { id = informe.Id }, informe);
    }

    /// <summary>
    /// Historial de las cargas de la empresa solicitante (CU-05), con sus
    /// recuentos y sin el detalle de las incidencias.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<ResumenCargaDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Listar(CancellationToken ct)
    {
        var cargas = await _etl.ListarPropiasAsync(User.ObtenerEmpresaId(), ct);
        return Ok(cargas);
    }

    /// <summary>Informe de una carga propia (CU-05).</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(InformeCargaDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ObtenerInforme(Guid id, CancellationToken ct)
    {
        var informe = await _etl.ObtenerInformeAsync(id, User.ObtenerEmpresaId(), ct);
        return Ok(informe);
    }
}
