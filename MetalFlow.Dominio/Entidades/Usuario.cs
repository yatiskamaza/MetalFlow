using MetalFlow.Dominio.Enumeraciones;

namespace MetalFlow.Dominio.Entidades;

/// <summary>
/// Cuenta de acceso al sistema. Entidad de autenticación única: concentra las
/// credenciales de todas las cuentas, tanto las vinculadas a una empresa (1:1)
/// como la del administrador de la plataforma, que carece de empresa asociada
/// y se aprovisiona en el arranque de la aplicación (InicializadorDeDatos).
///
/// La condición de que solo la cuenta del administrador carezca de empresa
/// implica dos tablas y no admite restricción declarativa. La garantizan los
/// dos únicos puntos en que se crean cuentas: el registro de empresas (CU-01),
/// que asocia siempre la cuenta a la empresa creada en la misma operación, y
/// el aprovisionamiento de la cuenta del administrador.
/// </summary>
public class Usuario
{
    public Guid Id { get; private set; }

    /// <summary>
    /// Nulo únicamente en la cuenta de administrador. La unicidad de este campo
    /// garantiza de forma declarativa que una empresa no tenga más de una cuenta.
    /// </summary>
    public Guid? EmpresaId { get; private set; }
    public Empresa? Empresa { get; private set; }

    public string Email { get; private set; } = null!;
    public string PasswordHash { get; private set; } = null!;
    public string Nombre { get; private set; } = null!;
    public bool Activo { get; private set; }
    public DateTime FechaAlta { get; private set; }

    private readonly List<UsuarioRol> _roles = new();
    public IReadOnlyCollection<UsuarioRol> Roles => _roles.AsReadOnly();

    private Usuario() { }

    public Usuario(string email, string passwordHash, string nombre, Guid? empresaId)
    {
        Id = Guid.NewGuid();
        Email = email.Trim().ToLowerInvariant();
        PasswordHash = passwordHash;
        Nombre = nombre.Trim();
        EmpresaId = empresaId;
        Activo = true;
        FechaAlta = DateTime.UtcNow;
    }

    public void AsignarRol(Rol rol)
    {
        if (_roles.Any(r => r.Rol == rol)) return;
        _roles.Add(new UsuarioRol(Id, rol));
    }

    public bool TieneRol(Rol rol) => _roles.Any(r => r.Rol == rol);

    public bool EsAdministrador() => TieneRol(Rol.Administrador);

    /// <summary>
    /// Inhabilita la cuenta, impidiendo su autenticación (CU-11). Dado que el
    /// modelo asigna una única cuenta por empresa, la operación inhabilita
    /// materialmente a la entidad.
    /// </summary>
    public void Desactivar()
    {
        if (!Activo)
            throw new InvalidOperationException("La cuenta ya se encuentra desactivada.");

        Activo = false;
    }

    /// <summary>
    /// Restituye la capacidad de acceso de la cuenta (CU-11). No restaura la
    /// disponibilidad del material retirado como consecuencia de la
    /// inhabilitación, que corresponde republicar a la propia empresa.
    /// </summary>
    public void Reactivar()
    {
        if (Activo)
            throw new InvalidOperationException("La cuenta ya se encuentra activa.");

        Activo = true;
    }

    /// <summary>
    /// Sustituye el nombre de la persona responsable de la cuenta (CU-12),
    /// como ocurre cuando la persona que la atendía deja la empresa.
    /// </summary>
    public void CambiarNombre(string nombre)
    {
        if (string.IsNullOrWhiteSpace(nombre))
            throw new ArgumentException("El nombre de la persona responsable es obligatorio.", nameof(nombre));

        Nombre = nombre.Trim();
    }

    /// <summary>
    /// Sustituye el correo de acceso (CU-12). La unicidad del nuevo correo la
    /// comprueba el servicio y la garantiza el índice único de la base de
    /// datos; la confirmación de la contraseña vigente, el servicio.
    /// </summary>
    public void CambiarEmail(string email)
    {
        if (string.IsNullOrWhiteSpace(email))
            throw new ArgumentException("El correo de acceso es obligatorio.", nameof(email));

        Email = email.Trim().ToLowerInvariant();
    }

    /// <summary>
    /// Sustituye la contraseña (CU-12). La entidad recibe la contraseña ya
    /// derivada: el dominio no conoce el algoritmo de derivación, que reside
    /// en la infraestructura (apartado 4.2).
    /// </summary>
    public void CambiarContrasena(string passwordHash)
    {
        if (string.IsNullOrWhiteSpace(passwordHash))
            throw new ArgumentException("La contraseña derivada es obligatoria.", nameof(passwordHash));

        PasswordHash = passwordHash;
    }
}