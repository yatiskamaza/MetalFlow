#!/bin/sh
# Generación del certificado TLS del contenedor metalflow-web.
#
# La imagen oficial de Nginx ejecuta los guiones de /docker-entrypoint.d antes
# de iniciar el servidor. Este guion genera un certificado autofirmado si no
# existe ya uno en el volumen de certificados.
#
# El certificado y su clave privada se crean en cada instalación y no forman
# parte ni del repositorio ni de la imagen, por lo que no se comparten entre
# despliegues. Se conservan en un volumen para que sobrevivan a la
# recreación del contenedor y el navegador no deba aceptar uno nuevo en cada
# arranque.

set -eu

DIRECTORIO=/etc/nginx/certificados
CERTIFICADO="$DIRECTORIO/metalflow.crt"
CLAVE="$DIRECTORIO/metalflow.key"

if [ -s "$CERTIFICADO" ] && [ -s "$CLAVE" ]; then
    echo "generar-certificado: se emplea el certificado existente."
    exit 0
fi

echo "generar-certificado: generando un certificado autofirmado para localhost."
mkdir -p "$DIRECTORIO"
openssl req -x509 -nodes \
    -newkey rsa:2048 \
    -days 365 \
    -keyout "$CLAVE" \
    -out "$CERTIFICADO" \
    -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
chmod 600 "$CLAVE"