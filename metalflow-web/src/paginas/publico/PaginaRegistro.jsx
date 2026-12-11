import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { registrarEmpresa } from '../../api/autenticacion.js';
import { interpretarError } from '../../api/cliente.js';
import useSesion from '../../autenticacion/useSesion.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import CabeceraPublica from '../../componentes/CabeceraPublica.jsx';
import CampoTexto from '../../componentes/CampoTexto.jsx';
import ResumenErrores from '../../componentes/ResumenErrores.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';

const ETIQUETAS = {
    razonSocial: 'Razón social',
    nif: 'Identificador fiscal (NIF, NIE o CIF)',
    direccion: 'Dirección',
    localidad: 'Localidad',
    emailContacto: 'Correo de contacto comercial',
    telefonoContacto: 'Teléfono de contacto comercial',
    nombreResponsable: 'Nombre de la persona responsable',
    email: 'Correo electrónico de acceso',
    password: 'Contraseña',
    confirmacion: 'Repita la contraseña',
    roles: 'Modalidad de operación'
};

const VALORES_INICIALES = {
    razonSocial: '',
    nif: '',
    direccion: '',
    localidad: '',
    emailContacto: '',
    telefonoContacto: '',
    nombreResponsable: '',
    email: '',
    password: '',
    confirmacion: '',
    operaComoProveedora: false,
    operaComoCompradora: false
};

// Las reglas reproducen las del objeto de entrada de la API (RegistroEmpresaDto),
// de modo que el usuario conozca los errores antes del envío (CU-01, E3 y E4).
// La API las vuelve a aplicar: esta validación es una ayuda, no un control.
const PATRON_IDENTIFICADOR_FISCAL =
    /^([0-9]{8}[A-Za-z]|[XYZxyz][0-9]{7}[A-Za-z]|[ABCDEFGHJNPQRSUVWabcdefghjnpqrsuvw][0-9]{7}[0-9A-Ja-j])$/;
const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PATRON_TELEFONO = /^[0-9+()\-\s]{6,20}$/;

const LONGITUDES = {
    razonSocial: 150,
    direccion: 200,
    localidad: 100,
    emailContacto: 150,
    nombreResponsable: 100,
    email: 150
};

function validar(v) {
    const errores = {};
    const obligatorio = (campo, mensaje) => {
        if (!v[campo].trim()) errores[campo] = mensaje;
    };

    obligatorio('razonSocial', 'Indique la razón social de la empresa.');
    obligatorio('nif', 'Indique el identificador fiscal.');
    obligatorio('direccion', 'Indique la dirección de la empresa.');
    obligatorio('localidad', 'Indique la localidad de la empresa.');
    obligatorio('emailContacto', 'Indique el correo de contacto comercial.');
    obligatorio('nombreResponsable', 'Indique el nombre de la persona responsable.');
    obligatorio('email', 'Indique el correo electrónico de acceso.');

    for (const [campo, maximo] of Object.entries(LONGITUDES)) {
        if (!errores[campo] && v[campo].trim().length > maximo) {
            errores[campo] = `Admite un máximo de ${maximo} caracteres.`;
        }
    }

    if (!errores.nif && !PATRON_IDENTIFICADOR_FISCAL.test(v.nif.trim())) {
        errores.nif = 'No tiene un formato válido de NIF, NIE o CIF.';
    }
    if (!errores.emailContacto && !PATRON_CORREO.test(v.emailContacto.trim())) {
        errores.emailContacto = 'El correo no tiene un formato válido.';
    }
    if (!errores.email && !PATRON_CORREO.test(v.email.trim())) {
        errores.email = 'El correo no tiene un formato válido.';
    }
    if (v.telefonoContacto.trim() && !PATRON_TELEFONO.test(v.telefonoContacto.trim())) {
        errores.telefonoContacto = 'El teléfono no tiene un formato válido.';
    }

    if (!v.password) {
        errores.password = 'Indique una contraseña.';
    } else if (v.password.length < 8 || v.password.length > 100) {
        errores.password = 'Debe tener entre 8 y 100 caracteres.';
    } else if (!/[a-z]/.test(v.password) || !/[A-Z]/.test(v.password) || !/\d/.test(v.password)) {
        errores.password = 'Debe contener al menos una mayúscula, una minúscula y un número.';
    }

    if (!errores.password && v.confirmacion !== v.password) {
        errores.confirmacion = 'Las contraseñas no coinciden.';
    }

    if (!v.operaComoProveedora && !v.operaComoCompradora) {
        errores.roles = 'Seleccione al menos una modalidad: proveedora, compradora o ambas.';
    }

    return errores;
}

/**
 * Registro de empresa (CU-01).
 *
 * El formulario distingue los datos de la empresa, que identifican a la
 * persona jurídica y su contacto comercial, de los de la cuenta de acceso, que
 * funcionan exclusivamente como credencial. La separación responde al
 * principio de minimización (apartado 4.8): el contacto comercial se revela a
 * la otra empresa solo tras una reserva, y el correo de acceso nunca.
 *
 * Una empresa puede operar como proveedora, como compradora o con ambos roles
 * (apartado 4.5.2). El alta queda pendiente de verificación (CU-10).
 */
export default function PaginaRegistro() {
    useTituloDocumento('Registro de empresa');

    const { autenticado } = useSesion();
    const navegar = useNavigate();

    const [valores, setValores] = useState(VALORES_INICIALES);
    const [errores, setErrores] = useState({});
    const [errorGeneral, setErrorGeneral] = useState(null);
    const [enviando, setEnviando] = useState(false);

    if (autenticado) return <Navigate to="/" replace />;

    const cambiar = (campo) => (valor) => setValores((previos) => ({ ...previos, [campo]: valor }));

    async function enviar(evento) {
        evento.preventDefault();
        setErrorGeneral(null);

        const encontrados = validar(valores);
        setErrores(encontrados);
        if (Object.keys(encontrados).length > 0) return;

        const datos = {
            razonSocial: valores.razonSocial.trim(),
            nif: valores.nif.trim().toUpperCase(),
            direccion: valores.direccion.trim(),
            localidad: valores.localidad.trim(),
            emailContacto: valores.emailContacto.trim(),
            telefonoContacto: valores.telefonoContacto.trim() || null,
            nombreResponsable: valores.nombreResponsable.trim(),
            email: valores.email.trim(),
            password: valores.password,
            operaComoProveedora: valores.operaComoProveedora,
            operaComoCompradora: valores.operaComoCompradora
        };

        setEnviando(true);
        try {
            const resultado = await registrarEmpresa(datos);
            navegar('/acceso', { replace: true, state: { altaRegistrada: resultado.mensaje } });
        } catch (error) {
            const interpretado = interpretarError(error);
            setErrores(interpretado.errores);
            if (Object.keys(interpretado.errores).length === 0) setErrorGeneral(interpretado);
        } finally {
            setEnviando(false);
        }
    }

    const campo = (id, propiedades = {}) => (
        <CampoTexto
            id={id}
            etiqueta={ETIQUETAS[id]}
            valor={valores[id]}
            onChange={cambiar(id)}
            error={errores[id]}
            {...propiedades}
        />
    );

    return (
        <div className="pagina-publica">
            <CabeceraPublica />
            <main id="contenido" className="pagina-publica__contenido">
                <div className="tarjeta">
                    <h1>Registro de empresa</h1>
                    <p className="texto-suave">
                        El alta queda pendiente de verificación por el administrador de la plataforma, que
                        contrastará los datos identificativos de la empresa. Hasta entonces podrá acceder, pero no
                        incorporar material, publicar anuncios ni formalizar reservas.
                    </p>

                    <ResumenErrores errores={errores} etiquetas={ETIQUETAS} />
                    <AvisoError error={errorGeneral} />

                    <form className="formulario" onSubmit={enviar} noValidate>
                        <fieldset>
                            <legend>Datos de la empresa</legend>
                            {campo('razonSocial', { obligatorio: true, autoComplete: 'organization', maxLength: 150 })}
                            <div className="formulario__fila">
                                {campo('nif', {
                                    obligatorio: true,
                                    ayuda: 'Por ejemplo, B09123456.',
                                    autoCapitalize: 'characters',
                                    maxLength: 9
                                })}
                                {campo('localidad', { obligatorio: true, autoComplete: 'address-level2', maxLength: 100 })}
                            </div>
                            {campo('direccion', { obligatorio: true, autoComplete: 'street-address', maxLength: 200 })}
                            <div className="formulario__fila">
                                {campo('emailContacto', {
                                    tipo: 'email',
                                    obligatorio: true,
                                    ayuda: 'Se recomienda un buzón de la empresa (por ejemplo, ventas@) y no uno personal.',
                                    maxLength: 150
                                })}
                                {campo('telefonoContacto', { tipo: 'tel', autoComplete: 'tel', maxLength: 20 })}
                            </div>
                        </fieldset>

                        <fieldset>
                            <legend>Cuenta de acceso</legend>
                            {campo('nombreResponsable', { obligatorio: true, autoComplete: 'name', maxLength: 100 })}
                            {campo('email', {
                                tipo: 'email',
                                obligatorio: true,
                                autoComplete: 'username',
                                ayuda: 'Se emplea únicamente para acceder a la plataforma y no se muestra a otras empresas.',
                                maxLength: 150
                            })}
                            <div className="formulario__fila">
                                {campo('password', {
                                    tipo: 'password',
                                    obligatorio: true,
                                    autoComplete: 'new-password',
                                    ayuda: 'Al menos 8 caracteres, con una mayúscula, una minúscula y un número.',
                                    maxLength: 100
                                })}
                                {campo('confirmacion', { tipo: 'password', obligatorio: true, autoComplete: 'new-password', maxLength: 100 })}
                            </div>
                        </fieldset>

                        <fieldset
                            id="roles"
                            tabIndex={-1}
                            aria-describedby={errores.roles ? 'roles-error' : undefined}
                            aria-invalid={errores.roles ? 'true' : undefined}
                        >
                            <legend>
                                {ETIQUETAS.roles}
                                <span className="campo__obligatorio" aria-hidden="true"> *</span>
                                <span className="solo-lector"> (obligatorio)</span>
                            </legend>
                            <label className="casilla">
                                <input
                                    type="checkbox"
                                    checked={valores.operaComoProveedora}
                                    onChange={(evento) => cambiar('operaComoProveedora')(evento.target.checked)}
                                />
                                <span><strong>Proveedora:</strong> publica sus excedentes en el catálogo.</span>
                            </label>
                            <label className="casilla">
                                <input
                                    type="checkbox"
                                    checked={valores.operaComoCompradora}
                                    onChange={(evento) => cambiar('operaComoCompradora')(evento.target.checked)}
                                />
                                <span><strong>Compradora:</strong> busca y reserva material de otras empresas.</span>
                            </label>
                            {errores.roles && <span id="roles-error" className="campo__error">{errores.roles}</span>}
                        </fieldset>

                        <p className="campo__ayuda">
                            Los datos se tratan para prestar el servicio de la plataforma. La razón social y la
                            localidad son visibles para las empresas usuarias; los datos de contacto comercial solo
                            se facilitan a la otra parte de una reserva formalizada, y el identificador fiscal, la
                            dirección y el correo de acceso únicamente al administrador. Una vez registrada, la
                            empresa puede consultar y rectificar sus datos desde «Mi empresa»; el ejercicio de los
                            demás derechos y la solicitud de baja se dirigen al administrador de la plataforma.
                        </p>

                        <button type="submit" className="boton boton--principal" disabled={enviando}>
                            {enviando ? 'Enviando…' : 'Registrar empresa'}
                        </button>
                    </form>

                    <p className="pie-formulario">
                        ¿Ya tiene cuenta? <Link to="/acceso">Acceder</Link>
                    </p>
                </div>
            </main>
        </div>
    );
}