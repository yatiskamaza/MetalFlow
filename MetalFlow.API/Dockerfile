# Imagen de la API de MetalFlow (contenedor metalflow-api, apartado 4.4.2).
#
# Se construye desde la raíz del repositorio, pues la API depende de los otros
# tres proyectos de la solución:
#
#   docker build -f MetalFlow.API/Dockerfile .
#
# La construcción se divide en dos etapas. La primera compila y publica la
# aplicación con el SDK completo; la segunda parte de la imagen del entorno
# de ejecución, que carece de compilador y de herramientas de desarrollo, y
# recibe únicamente el resultado publicado. La imagen final es así más ligera
# y expone una superficie de ataque menor.

# ---------------------------------------------------------------------------
# Etapa 1: compilación
# ---------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS compilacion
WORKDIR /src

# Los archivos de proyecto se copian y restauran antes que el código fuente.
# Docker reutiliza cada paso mientras sus archivos de entrada no cambien, de
# modo que una modificación del código no obliga a descargar de nuevo los
# paquetes: solo se repite la restauración cuando cambian las dependencias.
COPY MetalFlow.Dominio/MetalFlow.Dominio.csproj MetalFlow.Dominio/
COPY MetalFlow.Aplicacion/MetalFlow.Aplicacion.csproj MetalFlow.Aplicacion/
COPY MetalFlow.Infraestructura/MetalFlow.Infraestructura.csproj MetalFlow.Infraestructura/
COPY MetalFlow.API/MetalFlow.API.csproj MetalFlow.API/
RUN dotnet restore MetalFlow.API/MetalFlow.API.csproj

COPY MetalFlow.Dominio/ MetalFlow.Dominio/
COPY MetalFlow.Aplicacion/ MetalFlow.Aplicacion/
COPY MetalFlow.Infraestructura/ MetalFlow.Infraestructura/
COPY MetalFlow.API/ MetalFlow.API/
RUN dotnet publish MetalFlow.API/MetalFlow.API.csproj \
    --configuration Release \
    --no-restore \
    --output /app/publicacion

# ---------------------------------------------------------------------------
# Etapa 2: ejecución
# ---------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS ejecucion
WORKDIR /app
COPY --from=compilacion /app/publicacion .

# La aplicación se ejecuta con el usuario sin privilegios que incorpora la
# imagen, y no como administrador del contenedor: una vulnerabilidad que
# permitiera ejecutar código quedaría limitada a los permisos de ese usuario.
USER $APP_UID

# Puerto en el que escucha la API dentro de la red interna del despliegue.
# No se publica al exterior: solo el proxy inverso accede a él.
EXPOSE 8080

ENTRYPOINT ["dotnet", "MetalFlow.API.dll"]