# Imagen de la interfaz de MetalFlow (contenedor metalflow-web, apartado 4.4.2).
#
# Se construye desde la carpeta metalflow-web:
#
#   docker build metalflow-web
#
# La primera etapa compila la aplicación de React con Node.js; la segunda
# parte de la imagen de Nginx y recibe únicamente los archivos estáticos
# resultantes. Node.js, las dependencias de desarrollo y el código fuente no
# llegan a la imagen final.

# ---------------------------------------------------------------------------
# Etapa 1: compilación
# ---------------------------------------------------------------------------
FROM node:24-alpine AS compilacion
WORKDIR /app

# Las dependencias se instalan antes de copiar el código, de modo que Docker
# reutiliza este paso mientras no cambien. npm ci instala exactamente las
# versiones registradas en package-lock.json.
COPY package.json package-lock.json .npmrc ./
RUN npm ci

COPY . .
RUN npm run build

# ---------------------------------------------------------------------------
# Etapa 2: servidor web
# ---------------------------------------------------------------------------
FROM nginx:stable-alpine AS ejecucion

# OpenSSL genera el certificado al arrancar el contenedor.
RUN apk add --no-cache openssl

# Configuración propia en lugar de la predeterminada de la imagen.
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Guion que la imagen de Nginx ejecuta antes de iniciar el servidor.
COPY generar-certificado.sh /docker-entrypoint.d/40-generar-certificado.sh
RUN chmod +x /docker-entrypoint.d/40-generar-certificado.sh

COPY --from=compilacion /app/dist /usr/share/nginx/html

# Puerto 80 (redirección) y 443 (aplicación). Son los únicos que el
# despliegue publica al exterior.
EXPOSE 80 443