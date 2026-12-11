import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { autenticar } from '../../api/autenticacion.js';
import { interpretarError } from '../../api/cliente.js';
import useSesion from '../../autenticacion/useSesion.js';
import AvisoError from '../../componentes/AvisoError.jsx';
import CabeceraPublica from '../../componentes/CabeceraPublica.jsx';
import CampoTexto from '../../componentes/CampoTexto.jsx';
import ResumenErrores from '../../componentes/ResumenErrores.jsx';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';
import { rolRequeridoPara } from '../../navegacion.js';

const ETIQUETAS = {
    email: 'Correo electrónico',
    password: 'Contraseña'
};

const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validar({ email, password }) {
    const errores = {};
    if (!email.trim()) errores.email = 'Indique su correo electrónico.';
    else if (!PATRON_CORREO.test(email.trim())) errores.email = 'El correo no tiene un formato válido.';
    if (!password) errores.password = 'Indique su contraseña.';
    return errores;
}

/**
 * Pantalla de acceso (CU-02).
 *
 * Ante credenciales incorrectas o una cuenta desactivada, la API responde con
 * un mensaje único que no permite distinguir ambos supuestos (CU-02, E1 y E2),
 * y la pantalla lo muestra tal cual, sin añadir información que la API no ha
 * revelado.
 *
 * La pantalla comunica además dos situaciones de llegada: el alta recién
 * registrada (CU-01, paso 7) y la caducidad de la sesión anterior (CU-02, E3).
 *
 * Tras autenticarse, el usuario regresa a la página que había solicitado,
 * siempre que su cuenta disponga del rol que esa página exige. La página de
 * origen puede proceder de otra cuenta, como ocurre cuando se cierra la sesión
 * desde una sección y accede después un usuario con otros roles: en tal caso
 * se le dirige al panel principal.
 */
export default function PaginaAcceso() {
    useTituloDocumento('Acceso');

    const { autenticado, tieneRol, iniciarSesion, motivoCierre, descartarMotivoCierre } = useSesion();
    const ubicacion = useLocation();

    const [valores, setValores] = useState({ email: '', password: '' });
    const [errores, setErrores] = useState({});
    const [errorGeneral, setErrorGeneral] = useState(null);
    const [enviando, setEnviando] = useState(false);

    const desde = ubicacion.state?.desde ?? '/';
    const altaRegistrada = ubicacion.state?.altaRegistrada ?? null;

    // Una vez iniciada la sesión, la propia pantalla redirige al destino.
    if (autenticado) {
        const rol = rolRequeridoPara(desde);
        const destino = !rol || tieneRol(rol) ? desde : '/';
        return <Navigate to={destino} replace />;
    }

    const cambiar = (campo) => (valor) => setValores((previos) => ({ ...previos, [campo]: valor }));

    async function enviar(evento) {
        evento.preventDefault();
        setErrorGeneral(null);
        descartarMotivoCierre();

        const encontrados = validar(valores);
        setErrores(encontrados);
        if (Object.keys(encontrados).length > 0) return;

        setEnviando(true);
        try {
            const respuesta = await autenticar({ email: valores.email.trim(), password: valores.password });
            iniciarSesion(respuesta);
        } catch (error) {
            const interpretado = interpretarError(error);
            setErrores(interpretado.errores);
            if (Object.keys(interpretado.errores).length === 0) setErrorGeneral(interpretado);
            setValores((previos) => ({ ...previos, password: '' }));
        } finally {
            setEnviando(false);
        }
    }

    return (
        <div className="pagina-publica">
            <CabeceraPublica />
            <main id="contenido" className="pagina-publica__contenido pagina-publica__contenido--estrecho">
                <div className="tarjeta">
                    <h1>Acceso</h1>

                    {altaRegistrada && (
                        <div className="aviso aviso--exito" role="status">
                            <p className="aviso__titulo">Alta registrada</p>
                            <p>{altaRegistrada}</p>
                        </div>
                    )}

                    {motivoCierre === 'caducada' && (
                        <div className="aviso aviso--atencion" role="status">
                            <p>Su sesión ha caducado. Inicie sesión de nuevo para continuar.</p>
                        </div>
                    )}

                    <ResumenErrores errores={errores} etiquetas={ETIQUETAS} />
                    <AvisoError error={errorGeneral} />

                    <form className="formulario" onSubmit={enviar} noValidate>
                        <CampoTexto
                            id="email"
                            etiqueta={ETIQUETAS.email}
                            tipo="email"
                            valor={valores.email}
                            onChange={cambiar('email')}
                            error={errores.email}
                            autoComplete="username"
                            obligatorio
                        />
                        <CampoTexto
                            id="password"
                            etiqueta={ETIQUETAS.password}
                            tipo="password"
                            valor={valores.password}
                            onChange={cambiar('password')}
                            error={errores.password}
                            autoComplete="current-password"
                            obligatorio
                        />
                        <button type="submit" className="boton boton--principal boton--ancho" disabled={enviando}>
                            {enviando ? 'Accediendo…' : 'Acceder'}
                        </button>
                    </form>

                    <p className="pie-formulario">
                        ¿Su empresa aún no está registrada? <Link to="/registro">Registrar empresa</Link>
                    </p>
                </div>
            </main>
        </div>
    );
}