namespace MetalFlow.Aplicacion.Dtos;

/// <summary>
/// Representación de un anuncio publicado para su revisión por el
/// administrador (CU-11, FA2).
///
/// Incorpora el contenido redactado por la empresa —título y descripción—,
/// que constituye el único texto libre que el catálogo muestra a todas las
/// empresas usuarias, junto con la empresa responsable y su correo de
/// contacto, por el que el administrador le comunica el motivo de una
/// eventual retirada.
/// </summary>
public class AnuncioSupervisionDto
{
    public Guid Id { get; set; }
    public string Titulo { get; set; } = null!;
    public string? Descripcion { get; set; }
    public decimal Precio { get; set; }
    public DateTime FechaPublicacion { get; set; }

    // Material anunciado.
    public Guid ItemId { get; set; }
    public string Designacion { get; set; } = null!;
    public decimal LargoMm { get; set; }
    public decimal AnchoMm { get; set; }
    public decimal EspesorMm { get; set; }

    /// <summary>
    /// Estado del material. Solo el anuncio de un ítem disponible figura en el
    /// catálogo (RN-4); el de un ítem reservado volverá a mostrarse si la
    /// reserva concluye sin confirmarse.
    /// </summary>
    public string EstadoItem { get; set; } = null!;

    // Empresa responsable del contenido.
    public Guid EmpresaId { get; set; }
    public string EmpresaProveedora { get; set; } = null!;
    public string EmailContactoProveedora { get; set; } = null!;
}