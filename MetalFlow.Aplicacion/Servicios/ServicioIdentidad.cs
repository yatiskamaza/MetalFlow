using MetalFlow.Aplicacion.Abstracciones;
using MetalFlow.Aplicacion.Dtos;
using MetalFlow.Aplicacion.Excepciones;
using MetalFlow.Dominio.Entidades;
using MetalFlow.Dominio.Enumeraciones;
using MetalFlow.Dominio.Repositorios;

namespace MetalFlow.Aplicacion.Servicios;

/// <summary>
/// Orquesta los casos de uso CU-01 (registrar empresa), CU-02 (autenticarse)
/// y CU-12 (gestionar el perfil de la empresa), que materializan el requisito
/// RF-01.
///
/// El servicio coordina las entidades del dominio y las operaciones de
/// persistencia, pero no alberga reglas propias del dominio: la validez de las
/// entidades la garantizan sus propios constructores, conforme al criterio
/// expuesto en el apartado 5.2.1.
/// </summary>
public class ServicioIdentidad
{
    private readonly IUnitOfWork _unidadDeTrabajo;
    private readonly IServicioHash _hash;
    private readonly IProveedorTokens _tokens;

    public ServicioIdentidad(IUnitOfWork unidadDeTrabajo, IServicioHash hash, IProveedorTokens tokens)
    {
        _unidadDeTrabajo = unidadDeTrabajo;
        _hash = hash;
        _tokens = tokens;
    }

    /// <summary>
    /// CU-01. Da de alta la empresa y su única cuenta de acceso en una misma
    /// operación atómica: la relación uno a uno establecida en el apartado
    /// 4.5.2 exige que no pueda existir una empresa sin cuenta asociada.
    /// </summary>
    public async Task<RegistroCreadoDto> RegistrarEmpresaAsync(
        RegistroEmpresaDto datos, CancellationToken ct = default)
    {
        if (!datos.OperaComoProveedora && !datos.OperaComoCompradora)
            throw new ExcepcionDeNegocio(
                "Debe indicarse al menos un rol de operación: proveedora, compradora o ambos.");

        var nif = datos.Nif.Trim().ToUpperInvariant();
        var email = datos.Email.Trim().ToLowerInvariant();

        // E1 y E2 de CU-01. Los mensajes no revelan información adicional
        // sobre los registros existentes.
        if (await _unidadDeTrabajo.Empresas.ExisteAsync(e => e.Nif == nif, ct))
            throw new ExcepcionConflicto(
                "Ya existe una empresa registrada con ese identificador fiscal.");

        if (await _unidadDeTrabajo.Usuarios.ExisteAsync(u => u.Email == email, ct))
            throw new ExcepcionConflicto(
                "No es posible completar el alta con los datos proporcionados.");

        await _unidadDeTrabajo.IniciarTransaccionAsync(ct);

        try
        {
            var empresa = new Empresa(
                nif,
                datos.RazonSocial,
                datos.Direccion,
                datos.Localidad,
                datos.EmailContacto,
                datos.TelefonoContacto);

            var cuenta = new Usuario(
                email,
                _hash.Derivar(datos.Password),
                datos.NombreResponsable,
                empresa.Id);

            if (datos.OperaComoProveedora) cuenta.AsignarRol(Rol.Proveedor);
            if (datos.OperaComoCompradora) cuenta.AsignarRol(Rol.Comprador);

            await _unidadDeTrabajo.Empresas.AgregarAsync(empresa, ct);
            await _unidadDeTrabajo.Usuarios.AgregarAsync(cuenta, ct);

            await _unidadDeTrabajo.ConfirmarAsync(ct);

            return new RegistroCreadoDto
            {
                EmpresaId = empresa.Id,
                RazonSocial = empresa.RazonSocial,
                Verificada = empresa.Verificada,
                Mensaje = "Alta registrada. La empresa queda pendiente de verificación " +
                          "por parte del administrador antes de poder publicar o reservar material."
            };
        }
        catch
        {
            // E3 de CU-01: ante un fallo en la persistencia se revierte la
            // operación completa, de modo que no quede una empresa sin cuenta.
            await _unidadDeTrabajo.RevertirAsync(ct);
            throw;
        }
    }

    /// <summary>
    /// CU-02. Verifica las credenciales y emite el token de acceso.
    /// </summary>
    public async Task<RespuestaAutenticacionDto> AutenticarAsync(
        LoginDto credenciales, CancellationToken ct = default)
    {
        var email = credenciales.Email.Trim().ToLowerInvariant();

        // Se cargan explícitamente los roles y la empresa, necesarios para
        // componer las declaraciones del token.
        var cuenta = await _unidadDeTrabajo.Usuarios.ObtenerUnoAsync(
            u => u.Email == email, ct,
            u => u.Roles,
            u => u.Empresa!);

        // Un mismo mensaje para cuenta inexistente, contraseña incorrecta y
        // cuenta desactivada, con el fin de impedir la enumeración de usuarios.
        if (cuenta is null || !cuenta.Activo)
            throw new ExcepcionCredencialesInvalidas();

        if (!_hash.Verificar(credenciales.Password, cuenta.PasswordHash))
            throw new ExcepcionCredencialesInvalidas();

        var (token, expiracion) = _tokens.Emitir(cuenta);

        return new RespuestaAutenticacionDto
        {
            Token = token,
            Expiracion = expiracion,
            Nombre = cuenta.Nombre,
            RazonSocialEmpresa = cuenta.Empresa?.RazonSocial,
            EmpresaVerificada = cuenta.Empresa?.Verificada ?? false,
            Roles = cuenta.Roles.Select(r => r.Rol.ToString()).ToList()
        };
    }

    // -----------------------------------------------------------------------
    // CU-12. Gestión del perfil de la empresa
    // -----------------------------------------------------------------------

    /// <summary>
    /// Datos de la empresa y de la cuenta del solicitante. La cuenta se
    /// identifica a partir del token, de modo que cada empresa solo puede
    /// consultar y modificar su propio perfil.
    /// </summary>
    public async Task<PerfilDto> ObtenerPerfilAsync(Guid usuarioId, CancellationToken ct = default)
    {
        var cuenta = await _unidadDeTrabajo.Usuarios.ObtenerUnoAsync(
                u => u.Id == usuarioId, ct,
                u => u.Roles,
                u => u.Empresa!)
            ?? throw new ExcepcionNoEncontrado("La cuenta solicitada no existe.");

        // La cuenta del administrador carece de empresa y, por tanto, de
        // perfil que gestionar: sus credenciales proceden de la configuración
        // del despliegue (apartado 5.2.2).
        var empresa = cuenta.Empresa ?? throw new ExcepcionAccesoDenegado();

        return new PerfilDto
        {
            Nif = empresa.Nif,
            RazonSocial = empresa.RazonSocial,
            Verificada = empresa.Verificada,
            FechaAlta = empresa.FechaAlta,
            Direccion = empresa.Direccion,
            Localidad = empresa.Localidad,
            EmailContacto = empresa.EmailContacto,
            TelefonoContacto = empresa.TelefonoContacto,
            NombreResponsable = cuenta.Nombre,
            Email = cuenta.Email,
            Roles = cuenta.Roles.Select(r => r.Rol.ToString()).ToList()
        };
    }

    /// <summary>
    /// CU-12. Actualiza el domicilio y el contacto comercial de la empresa.
    ///
    /// El cambio no exige una nueva verificación: el administrador contrasta
    /// la identidad de la entidad, que no varía con su traslado, y someter un
    /// cambio de domicilio a verificación inhabilitaría a la empresa para
    /// operar por una circunstancia ordinaria de su actividad. Los nuevos
    /// datos se reflejan de inmediato en el catálogo y en las reservas en
    /// curso, que los obtienen de la propia empresa.
    /// </summary>
    public async Task<PerfilDto> ActualizarEmpresaAsync(
        Guid usuarioId, ActualizarEmpresaDto datos, CancellationToken ct = default)
    {
        var cuenta = await RecuperarCuentaDeEmpresaAsync(usuarioId, ct);

        var empresa = await _unidadDeTrabajo.Empresas.ObtenerPorIdAsync(cuenta.EmpresaId!.Value, ct)
            ?? throw new ExcepcionNoEncontrado("La empresa solicitada no existe.");

        empresa.ActualizarDatosDeContacto(
            datos.Direccion, datos.Localidad, datos.EmailContacto, datos.TelefonoContacto);

        _unidadDeTrabajo.Empresas.Actualizar(empresa);
        await _unidadDeTrabajo.ConfirmarAsync(ct);

        return await ObtenerPerfilAsync(usuarioId, ct);
    }

    /// <summary>
    /// CU-12. Actualiza la persona responsable y el correo de acceso.
    ///
    /// El correo de acceso es una credencial, por lo que su sustitución exige
    /// confirmar la contraseña vigente (E1). El nuevo correo ha de ser único
    /// (E2); el mensaje de rechazo no confirma la existencia de otra cuenta,
    /// con el mismo criterio que el registro (CU-01, E2).
    /// </summary>
    public async Task<PerfilDto> ActualizarCuentaAsync(
        Guid usuarioId, ActualizarCuentaDto datos, CancellationToken ct = default)
    {
        var cuenta = await RecuperarCuentaDeEmpresaAsync(usuarioId, ct);
        var email = datos.Email.Trim().ToLowerInvariant();

        if (email != cuenta.Email)
        {
            ComprobarContrasena(cuenta, datos.PasswordActual,
                "Para cambiar el correo de acceso, indique su contraseña actual.");

            if (await _unidadDeTrabajo.Usuarios.ExisteAsync(
                    u => u.Email == email && u.Id != usuarioId, ct))
                throw new ExcepcionConflicto("No es posible utilizar ese correo de acceso.");

            cuenta.CambiarEmail(email);
        }

        cuenta.CambiarNombre(datos.NombreResponsable);

        _unidadDeTrabajo.Usuarios.Actualizar(cuenta);
        await _unidadDeTrabajo.ConfirmarAsync(ct);

        return await ObtenerPerfilAsync(usuarioId, ct);
    }

    /// <summary>
    /// CU-12. Sustituye la contraseña, previa confirmación de la vigente.
    ///
    /// Los tokens emitidos con anterioridad conservan su validez hasta su
    /// caducidad, conforme a la limitación expuesta en el apartado 8.2: el
    /// cambio de contraseña impide los accesos futuros con la contraseña
    /// anterior, pero no cierra las sesiones ya abiertas.
    /// </summary>
    public async Task CambiarContrasenaAsync(
        Guid usuarioId, CambioContrasenaDto datos, CancellationToken ct = default)
    {
        var cuenta = await RecuperarCuentaDeEmpresaAsync(usuarioId, ct);

        ComprobarContrasena(cuenta, datos.PasswordActual, "Indique su contraseña actual.");

        if (datos.PasswordNueva == datos.PasswordActual)
            throw new ExcepcionDeNegocio("La nueva contraseña debe ser distinta de la actual.");

        cuenta.CambiarContrasena(_hash.Derivar(datos.PasswordNueva));

        _unidadDeTrabajo.Usuarios.Actualizar(cuenta);
        await _unidadDeTrabajo.ConfirmarAsync(ct);
    }

    /// <summary>
    /// Recupera, con seguimiento de cambios, la cuenta activa de una empresa.
    /// La cuenta del administrador, que carece de empresa, queda excluida.
    /// </summary>
    private async Task<Usuario> RecuperarCuentaDeEmpresaAsync(Guid usuarioId, CancellationToken ct)
    {
        var cuenta = await _unidadDeTrabajo.Usuarios.ObtenerPorIdAsync(usuarioId, ct)
            ?? throw new ExcepcionNoEncontrado("La cuenta solicitada no existe.");

        if (cuenta.EmpresaId is null || !cuenta.Activo)
            throw new ExcepcionAccesoDenegado();

        return cuenta;
    }

    /// <summary>
    /// Comprueba la contraseña vigente. Un error se comunica como solicitud no
    /// válida y no como fallo de autenticación: el usuario ya está
    /// autenticado, y un código 401 cerraría su sesión en la interfaz.
    /// </summary>
    private void ComprobarContrasena(Usuario cuenta, string? password, string mensajeSiFalta)
    {
        if (string.IsNullOrEmpty(password))
            throw new ExcepcionDeNegocio(mensajeSiFalta);

        if (!_hash.Verificar(password, cuenta.PasswordHash))
            throw new ExcepcionDeNegocio("La contraseña actual no es correcta.");
    }
}