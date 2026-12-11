import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import ProveedorSesion from './autenticacion/ProveedorSesion.jsx';
import { enrutador } from './rutas.jsx';
import './estilos/global.css';
import './estilos/catalogo.css';
import './estilos/reservas.css';
import './estilos/anuncios.css';
import './estilos/administracion.css';
import './estilos/perfil.css';
import './estilos/accesibilidad.css';

createRoot(document.getElementById('raiz')).render(
    <StrictMode>
        <ProveedorSesion>
            <RouterProvider router={enrutador} />
        </ProveedorSesion>
    </StrictMode>
);