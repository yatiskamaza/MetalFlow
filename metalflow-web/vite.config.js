import process from 'node:process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Configuración de Vite para el cliente de MetalFlow.
 *
 * En desarrollo, el servidor de Vite redirige las peticiones dirigidas a
 * /api hacia la API de ASP.NET Core. El cliente emplea en todo momento rutas
 * relativas, de modo que en el despliegue contenedorizado la misma petición la
 * atiende el proxy inverso de Nginx (apartado 4.4.2). El código es, por tanto,
 * idéntico en ambos entornos y no requiere configurar CORS en la API.
 *
 * El destino puede modificarse mediante la variable METALFLOW_API sin editar
 * este archivo. Por defecto apunta al perfil https de launchSettings.json.
 */
const destinoApi = process.env.METALFLOW_API ?? 'https://localhost:7054';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: destinoApi,
        changeOrigin: true,
        // El certificado de desarrollo de .NET es autofirmado: el proxy de
        // Vite no lo reconoce aunque el sistema operativo confíe en él.
        secure: false
      }
    }
  }
});