import { useEffect, useState } from 'react';
import { interpretarError } from '../../api/cliente.js';
import { actualizarCuenta, actualizarEmpresa, cambiarContrasena, obtenerPerfil } from '../../api/perfil.js';
import useSesion from '../../autenticacion/useSesion.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import CampoTexto from '../../componentes/CampoTexto.jsx';
import ResumenErrores from '../../componentes/ResumenErrores.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { formatearFecha } from '../../utilidades/formato.js';

// Mismos patrones y límites que el registro (CU-01), que la API vuelve a comprobar.
const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PATRON_TELEFONO = /^[0-9+()\-\s]{6,20}$/;

/** Validación común de la longitud de los campos de texto. */
function comprobarLongitudes(valores, longitudes, errores) {
    for (const [campo, maximo] of Object.entries(longitudes)) {
        if (!errores[campo] && valores[campo].trim().length > maximo) {
            errores[campo] = `Admite un máximo de ${maximo} caracteres.`;
        }
    }
}

/** Política de la contraseña del registro (apartado 5.2.4). */
function errorDeContrasena(password) {
    if (!password) return 'Indique la nueva contraseña.';
    if (password.length < 8 || password.length > 100) return 'Debe tener entre 8 y 100 caracteres.';
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
        return 'Debe contener al menos una mayúscula, una minúscula y un número.';
    }
    return null;
}

/**
 * Perfil de la empresa (CU-12).
 *
 * Reúne tres operaciones independientes, cada una con su propio formulario,
 * de modo que el error en una no impida ni deshaga las demás:
 *
 * - El domicilio y el contacto comercial, que la empresa mantiene al día
 *   porque la localidad interviene en la búsqueda por proximidad (RD-07) y el
 *   contacto es el canal que se revela al formalizar una reserva (RD-06).
 * - La persona responsable y el correo de acceso, con confirmación de la
 *   contraseña cuando cambia el correo, que es una credencial.
 * - La contraseña.
 *
 * El identificador fiscal y la razón social se muestran, pero no se ofrecen
 * para su modificación: son la identidad de la empresa que el administrador
 * contrasta al verificarla (CU-10).
 */
export default function PaginaPerfil() {
    useTituloDocumento('Mi empresa');

    const [perfil, setPerfil] = useState(null);
    const [errorCarga, setErrorCarga] = useState(null);

    useEffect(() => {
        let vigente = true;
        obtenerPerfil()
            .then((datos) => { if (vigente) setPerfil(datos); })
            .catch((error) => { if (vigente) setErrorCarga(interpretarError(error)); });
        return () => { vigente = false; };
    }, []);

    if (errorCarga) {
        return (
            <>
                <h1>Mi empresa</h1>
                <AvisoError error={errorCarga} />
            </>
        );
    }

    if (!perfil) {
        return (
            <>
                <h1>Mi empresa</h1>
                <p role="status">Cargando…</p>
            </>
        );
    }

    return (
        <>
            <h1>Mi empresa</h1>
            <p className="texto-suave">
                Mantenga al día el domicilio y el contacto de su empresa: la localidad se emplea en las
                búsquedas por proximidad y el contacto comercial es el que reciben las empresas que reservan
                su material.
            </p>

            <div className="perfil">
                <section className="tarjeta" aria-labelledby="titulo-identidad">
                    <h2 id="titulo-identidad" className="tarjeta__titulo">Identidad de la empresa</h2>
                    <dl className="datos">
                        <dt>Razón social</dt><dd>{perfil.razonSocial}</dd>
                        <dt>NIF</dt><dd>{perfil.nif}</dd>
                        <dt>Estado</dt><dd>{perfil.verificada ? 'Verificada' : 'Pendiente de verificación'}</dd>
                        <dt>Alta</dt><dd>{formatearFecha(perfil.fechaAlta)}</dd>
                        <dt>Opera como</dt><dd>{perfil.roles.join(' y ').toLowerCase()}</dd>
                    </dl>
                    <p className="texto-suave">
                        La razón social y el NIF identifican a la empresa verificada por el administrador y no
                        pueden modificarse.
                    </p>
                </section>

                <FormularioEmpresa perfil={perfil} onGuardado={setPerfil} />
                <FormularioCuenta perfil={perfil} onGuardado={setPerfil} />
                <FormularioContrasena />
            </div>
        </>
    );
}

const ETIQUETAS_EMPRESA = {
    direccion: 'Dirección',
    localidad: 'Localidad',
    emailContacto: 'Correo de contacto comercial',
    telefonoContacto: 'Teléfono de contacto comercial'
};

/** Domicilio y contacto comercial. */
function FormularioEmpresa({ perfil, onGuardado }) {
    const [valores, setValores] = useState({
        direccion: perfil.direccion,
        localidad: perfil.localidad,
        emailContacto: perfil.emailContacto,
        telefonoContacto: perfil.telefonoContacto ?? ''
    });
    const [errores, setErrores] = useState({});
    const [errorGeneral, setErrorGeneral] = useState(null);
    const [guardado, setGuardado] = useState(false);
    const [enviando, setEnviando] = useState(false);

    const cambiar = (campo) => (valor) => {
        setGuardado(false);
        setValores((previos) => ({ ...previos, [campo]: valor }));
    };

    function validar() {
        const encontrados = {};
        if (!valores.direccion.trim()) encontrados.direccion = 'Indique la dirección de la empresa.';
        if (!valores.localidad.trim()) encontrados.localidad = 'Indique la localidad de la empresa.';
        if (!valores.emailContacto.trim()) encontrados.emailContacto = 'Indique el correo de contacto comercial.';
        comprobarLongitudes(valores, { direccion: 200, localidad: 100, emailContacto: 150 }, encontrados);
        if (!encontrados.emailContacto && !PATRON_CORREO.test(valores.emailContacto.trim())) {
            encontrados.emailContacto = 'El correo no tiene un formato válido.';
        }
        if (valores.telefonoContacto.trim() && !PATRON_TELEFONO.test(valores.telefonoContacto.trim())) {
            encontrados.telefonoContacto = 'El teléfono no tiene un formato válido.';
        }
        return encontrados;
    }

    async function enviar(evento) {
        evento.preventDefault();
        setErrorGeneral(null);
        setGuardado(false);
        const encontrados = validar();
        setErrores(encontrados);
        if (Object.keys(encontrados).length > 0) return;

        setEnviando(true);
        try {
            onGuardado(await actualizarEmpresa({
                direccion: valores.direccion.trim(),
                localidad: valores.localidad.trim(),
                emailContacto: valores.emailContacto.trim(),
                telefonoContacto: valores.telefonoContacto.trim() || null
            }));
            setGuardado(true);
        } catch (error) {
            const interpretado = interpretarError(error);
            setErrores(interpretado.errores);
            if (Object.keys(interpretado.errores).length === 0) setErrorGeneral(interpretado);
        } finally {
            setEnviando(false);
        }
    }

    return (
        <section className="tarjeta" aria-labelledby="titulo-contacto">
            <h2 id="titulo-contacto" className="tarjeta__titulo">Domicilio y contacto comercial</h2>
            <ResumenErrores errores={errores} etiquetas={ETIQUETAS_EMPRESA} />
            <AvisoError error={errorGeneral} />
            {guardado && (
                <div className="aviso aviso--exito" role="status">
                    <p>Datos guardados. Ya figuran en el catálogo y en sus reservas en curso.</p>
                </div>
            )}

            <form className="formulario" onSubmit={enviar} noValidate>
                <div className="formulario__fila">
                    <CampoTexto id="direccion" etiqueta={ETIQUETAS_EMPRESA.direccion} valor={valores.direccion}
                                onChange={cambiar('direccion')} error={errores.direccion} maxLength={200}
                                autoComplete="street-address" obligatorio />
                    <CampoTexto id="localidad" etiqueta={ETIQUETAS_EMPRESA.localidad} valor={valores.localidad}
                                onChange={cambiar('localidad')} error={errores.localidad} maxLength={100}
                                autoComplete="address-level2" obligatorio />
                </div>
                <div className="formulario__fila">
                    <CampoTexto id="emailContacto" etiqueta={ETIQUETAS_EMPRESA.emailContacto} tipo="email"
                                valor={valores.emailContacto} onChange={cambiar('emailContacto')} error={errores.emailContacto}
                                maxLength={150} obligatorio
                                ayuda="Se facilita a la otra parte de cada reserva. Se recomienda un buzón de la empresa, no personal." />
                    <CampoTexto id="telefonoContacto" etiqueta={ETIQUETAS_EMPRESA.telefonoContacto} tipo="tel"
                                valor={valores.telefonoContacto} onChange={cambiar('telefonoContacto')}
                                error={errores.telefonoContacto} maxLength={20} autoComplete="tel" ayuda="Opcional." />
                </div>
                <div className="formulario__acciones">
                    <button type="submit" className="boton boton--principal" disabled={enviando}>
                        {enviando ? 'Guardando…' : 'Guardar domicilio y contacto'}
                    </button>
                </div>
            </form>
        </section>
    );
}

const ETIQUETAS_CUENTA = {
    nombreResponsable: 'Persona responsable',
    email: 'Correo de acceso',
    passwordCuenta: 'Contraseña actual'
};

/** Persona responsable y correo de acceso. */
function FormularioCuenta({ perfil, onGuardado }) {
    const { actualizarSesion } = useSesion();
    const [valores, setValores] = useState({
        nombreResponsable: perfil.nombreResponsable,
        email: perfil.email,
        passwordCuenta: ''
    });
    const [errores, setErrores] = useState({});
    const [errorGeneral, setErrorGeneral] = useState(null);
    const [guardado, setGuardado] = useState(false);
    const [enviando, setEnviando] = useState(false);

    // La contraseña solo se pide cuando cambia el correo de acceso.
    const cambiaCorreo = valores.email.trim().toLowerCase() !== perfil.email;

    const cambiar = (campo) => (valor) => {
        setGuardado(false);
        setValores((previos) => ({ ...previos, [campo]: valor }));
    };

    function validar() {
        const encontrados = {};
        if (!valores.nombreResponsable.trim()) {
            encontrados.nombreResponsable = 'Indique el nombre de la persona responsable.';
        }
        if (!valores.email.trim()) encontrados.email = 'Indique el correo de acceso.';
        comprobarLongitudes(valores, { nombreResponsable: 100, email: 150 }, encontrados);
        if (!encontrados.email && !PATRON_CORREO.test(valores.email.trim())) {
            encontrados.email = 'El correo no tiene un formato válido.';
        }
        if (cambiaCorreo && !valores.passwordCuenta) {
            encontrados.passwordCuenta = 'Para cambiar el correo de acceso, indique su contraseña actual.';
        }
        return encontrados;
    }

    async function enviar(evento) {
        evento.preventDefault();
        setErrorGeneral(null);
        setGuardado(false);
        const encontrados = validar();
        setErrores(encontrados);
        if (Object.keys(encontrados).length > 0) return;

        setEnviando(true);
        try {
            const actualizado = await actualizarCuenta({
                nombreResponsable: valores.nombreResponsable.trim(),
                email: valores.email.trim(),
                passwordActual: cambiaCorreo ? valores.passwordCuenta : null
            });
            onGuardado(actualizado);
            actualizarSesion({ nombre: actualizado.nombreResponsable });
            setValores((previos) => ({ ...previos, passwordCuenta: '' }));
            setGuardado(true);
        } catch (error) {
            const interpretado = interpretarError(error);
            setErrores(interpretado.errores);
            if (Object.keys(interpretado.errores).length === 0) setErrorGeneral(interpretado);
            setValores((previos) => ({ ...previos, passwordCuenta: '' }));
        } finally {
            setEnviando(false);
        }
    }

    return (
        <section className="tarjeta" aria-labelledby="titulo-cuenta">
            <h2 id="titulo-cuenta" className="tarjeta__titulo">Persona responsable y acceso</h2>
            <ResumenErrores errores={errores} etiquetas={ETIQUETAS_CUENTA} />
            <AvisoError error={errorGeneral} />
            {guardado && (
                <div className="aviso aviso--exito" role="status">
                    <p>Datos de acceso guardados. Si ha cambiado el correo, úselo la próxima vez que acceda.</p>
                </div>
            )}

            <form className="formulario" onSubmit={enviar} noValidate>
                <div className="formulario__fila">
                    <CampoTexto id="nombreResponsable" etiqueta={ETIQUETAS_CUENTA.nombreResponsable}
                                valor={valores.nombreResponsable} onChange={cambiar('nombreResponsable')}
                                error={errores.nombreResponsable} maxLength={100} autoComplete="name" obligatorio />
                    <CampoTexto id="email" etiqueta={ETIQUETAS_CUENTA.email} tipo="email" valor={valores.email}
                                onChange={cambiar('email')} error={errores.email} maxLength={150} autoComplete="username"
                                obligatorio ayuda="Es el correo con el que se accede a la plataforma. No se muestra a otras empresas." />
                </div>
                {cambiaCorreo && (
                    <CampoTexto id="passwordCuenta" etiqueta={ETIQUETAS_CUENTA.passwordCuenta} tipo="password"
                                valor={valores.passwordCuenta} onChange={cambiar('passwordCuenta')} error={errores.passwordCuenta}
                                autoComplete="current-password" obligatorio
                                ayuda="El correo de acceso es una credencial: para cambiarlo, confirme su contraseña." />
                )}
                <div className="formulario__acciones">
                    <button type="submit" className="boton boton--principal" disabled={enviando}>
                        {enviando ? 'Guardando…' : 'Guardar datos de acceso'}
                    </button>
                </div>
            </form>
        </section>
    );
}

const ETIQUETAS_CONTRASENA = {
    passwordActual: 'Contraseña actual',
    passwordNueva: 'Nueva contraseña',
    confirmacion: 'Repita la nueva contraseña'
};

const VALORES_CONTRASENA = { passwordActual: '', passwordNueva: '', confirmacion: '' };

/** Cambio de contraseña. */
function FormularioContrasena() {
    const [valores, setValores] = useState(VALORES_CONTRASENA);
    const [errores, setErrores] = useState({});
    const [errorGeneral, setErrorGeneral] = useState(null);
    const [guardado, setGuardado] = useState(false);
    const [enviando, setEnviando] = useState(false);

    const cambiar = (campo) => (valor) => {
        setGuardado(false);
        setValores((previos) => ({ ...previos, [campo]: valor }));
    };

    function validar() {
        const encontrados = {};
        if (!valores.passwordActual) encontrados.passwordActual = 'Indique su contraseña actual.';
        const errorNueva = errorDeContrasena(valores.passwordNueva);
        if (errorNueva) encontrados.passwordNueva = errorNueva;
        else if (valores.passwordNueva === valores.passwordActual) {
            encontrados.passwordNueva = 'Debe ser distinta de la actual.';
        }
        if (!encontrados.passwordNueva && valores.confirmacion !== valores.passwordNueva) {
            encontrados.confirmacion = 'Las contraseñas no coinciden.';
        }
        return encontrados;
    }

    async function enviar(evento) {
        evento.preventDefault();
        setErrorGeneral(null);
        setGuardado(false);
        const encontrados = validar();
        setErrores(encontrados);
        if (Object.keys(encontrados).length > 0) return;

        setEnviando(true);
        try {
            await cambiarContrasena({
                passwordActual: valores.passwordActual,
                passwordNueva: valores.passwordNueva
            });
            setGuardado(true);
        } catch (error) {
            const interpretado = interpretarError(error);
            setErrores(interpretado.errores);
            if (Object.keys(interpretado.errores).length === 0) setErrorGeneral(interpretado);
        } finally {
            // Las contraseñas no se conservan en el formulario tras el envío.
            setValores(VALORES_CONTRASENA);
            setEnviando(false);
        }
    }

    return (
        <section className="tarjeta" aria-labelledby="titulo-contrasena">
            <h2 id="titulo-contrasena" className="tarjeta__titulo">Contraseña</h2>
            <ResumenErrores errores={errores} etiquetas={ETIQUETAS_CONTRASENA} />
            <AvisoError error={errorGeneral} />
            {guardado && (
                <div className="aviso aviso--exito" role="status">
                    <p>
                        Contraseña cambiada. Úsela la próxima vez que acceda. Las sesiones abiertas en otros
                        dispositivos seguirán activas hasta que caduquen.
                    </p>
                </div>
            )}

            <form className="formulario" onSubmit={enviar} noValidate>
                <CampoTexto id="passwordActual" etiqueta={ETIQUETAS_CONTRASENA.passwordActual} tipo="password"
                            valor={valores.passwordActual} onChange={cambiar('passwordActual')} error={errores.passwordActual}
                            autoComplete="current-password" obligatorio />
                <div className="formulario__fila">
                    <CampoTexto id="passwordNueva" etiqueta={ETIQUETAS_CONTRASENA.passwordNueva} tipo="password"
                                valor={valores.passwordNueva} onChange={cambiar('passwordNueva')} error={errores.passwordNueva}
                                autoComplete="new-password" obligatorio
                                ayuda="Al menos 8 caracteres, con una mayúscula, una minúscula y un número." />
                    <CampoTexto id="confirmacion" etiqueta={ETIQUETAS_CONTRASENA.confirmacion} tipo="password"
                                valor={valores.confirmacion} onChange={cambiar('confirmacion')} error={errores.confirmacion}
                                autoComplete="new-password" obligatorio />
                </div>
                <div className="formulario__acciones">
                    <button type="submit" className="boton boton--principal" disabled={enviando}>
                        {enviando ? 'Cambiando…' : 'Cambiar la contraseña'}
                    </button>
                </div>
            </form>
        </section>
    );
}