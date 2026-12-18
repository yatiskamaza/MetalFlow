# MetalFlow

Prototipo de plataforma web B2B para la comercialización de excedentes y retales
geométricos en pymes metalúrgicas. Trabajo Final de Bàtxelor en Informática,
Universitat Carlemany.

## Estado actual

Fases F3 (backend), F4 (proceso micro-ETL), F5 (frontend) y F6
(contenedorización) completadas. Pendiente la fase F7, de pruebas formales.
Implementado:

- Estructura de la solución en cuatro proyectos conforme al diagrama de componentes.
- Modelo de dominio: 9 entidades y 4 enumeraciones.
- Contexto de persistencia con restricciones, índices y catálogo de materiales.
- Acceso a datos mediante los patrones Repository y Unit of Work.
- Autenticación con JSON Web Tokens y derivación de contraseñas con BCrypt (RF-01).
- Tratamiento homogéneo de errores mediante manejador global de excepciones.
- Gestión manual del inventario con autorización por pertenencia (RF-03),
  incluida la republicación de material retirado.
- Convención de orientación de las dimensiones: la dimensión mayor del plano se
  registra siempre como largo, regla que garantiza la entidad y una restricción
  de la base de datos.
- Consulta del catálogo normalizado de aleaciones (RD-03).
- Carga masiva del inventario mediante archivo CSV, con normalización de
  designaciones y unidades e informe de incidencias por fila (RF-02, CU-03,
  CU-05).
- Verificación de empresas por el administrador (CU-10, RD-02).
- Gestión de cuentas y supervisión de reservas por el administrador (CU-11).
- Publicación, modificación y retirada de anuncios (CU-06, RF-06).
- Motor de búsqueda paramétrica del catálogo, con paginación (RF-04, RNF-01).
- Flujo de reserva con control de concurrencia y expiración automática
  (RF-05, RD-06).
- Cliente web completo: registro de empresa, acceso con sesión por pestaña,
  navegación por rol, gestión del inventario, carga masiva, búsqueda y reservas,
  anuncios y administración.
- Despliegue contenedorizado en tres servicios (base de datos, API e interfaz
  web con proxy inverso), que arranca con un único comando en un entorno limpio
  (RNF-02, CT-07).

Pendiente: pruebas formales (F7).

## Estructura de la solución

```
MetalFlow.Dominio          Entidades y reglas de negocio. No depende de nadie.
MetalFlow.Aplicacion       Servicios de caso de uso, objetos de transferencia,
                           excepciones propias y abstracciones de los
                           servicios técnicos.
MetalFlow.Infraestructura  Persistencia (EF Core), repositorios y servicios
                           técnicos (hash, tokens y lectura de CSV).
MetalFlow.API              Controladores REST, manejador de errores,
                           declaración de la especificación y procesos de
                           ejecución periódica. Único punto de entrada.
                           Incluye el Dockerfile de la API.
metalflow-web              Cliente web (React, Vite). Consume la API mediante
                           rutas relativas. Incluye el Dockerfile de la
                           interfaz y la configuración de Nginx.
```

La dirección de las referencias entre proyectos materializa la inversión de
dependencias: el dominio declara las interfaces de repositorio y la capa de
aplicación las de los servicios técnicos, y es la infraestructura la que las
implementa.

Junto al repositorio genérico conviven dos repositorios especializados. El del
catálogo compone la consulta de búsqueda de forma diferida, de modo que el
filtrado se resuelva en el gestor y no en memoria. El de reservas recupera el
material bajo bloqueo exclusivo, mecanismo que el marco de persistencia no
permite expresar por sus medios ordinarios.

## Puesta en marcha

Existen dos modos de trabajo, que no deben combinarse a la vez:

- **Despliegue:** todo el sistema se ejecuta en contenedores, con un único
  comando. Es el modo para usar o evaluar MetalFlow.
- **Desarrollo:** solo la base de datos se ejecuta en un contenedor; la API y el
  cliente se ejecutan desde el entorno de programación.

Antes de pasar de un modo a otro, detenga el vigente con `docker compose down`.

### Requisitos previos

Para el despliegue basta con:

- **Docker Desktop**
    - En Windows: con backend WSL2.
    - En macOS con Apple Silicon: con la opción *Use Rosetta for x86_64/amd64
      emulation* activada en Settings → General. La imagen de SQL Server no
      dispone de variante para ARM64 y se ejecuta mediante emulación, lo que
      exige además la directiva `platform: linux/amd64` ya presente en el
      archivo de orquestación.
- **Git**

Para el desarrollo se necesita además:

- **.NET SDK 10**
- **Herramienta de línea de comandos de EF Core**:
  `dotnet tool install --global dotnet-ef`
- **Node.js 24** y npm

### Variables de entorno

Ambos modos parten del mismo archivo:

```bash
cp .env.example .env
```

Edite el archivo y defina sus propios valores. Tenga en cuenta que:

- Los valores se escriben tal cual, sin comillas, y no deben contener los
  caracteres `$` (Docker Compose lo interpreta como referencia a otra variable)
  ni `;` (separa los parámetros de la cadena de conexión).
- La contraseña de SQL Server debe cumplir la política de complejidad (8
  caracteres como mínimo, con mayúsculas, minúsculas, dígitos y símbolos). Si no
  la cumple, el contenedor arranca y se detiene sin llegar a crear la instancia.
- La clave de firma de los tokens debe tener al menos 32 caracteres. Puede
  generarla con `openssl rand -base64 48`.
- Debe definir el correo y la contraseña del administrador; esta última ha de
  tener al menos 12 caracteres.

Si falta alguna de las variables obligatorias, Docker Compose se detiene e
indica cuál.

### Modo despliegue

```bash
docker compose up -d --build
```

La primera ejecución construye las imágenes y descarga las bases, por lo que
puede tardar varios minutos; las siguientes son inmediatas, y entonces basta con
`docker compose up -d`. Bajo emulación Rosetta, la base de datos puede tardar
cerca de un minuto en estar lista: la API espera a que lo esté antes de arrancar.

En una base de datos vacía, la API crea el esquema y el catálogo de materiales y
aprovisiona la cuenta del administrador a partir de las variables del archivo
`.env`. Si la base de datos ya existe, no se modifica.

La aplicación queda disponible en **`https://localhost`**. El certificado se
genera en el primer arranque y es autofirmado, por lo que el navegador mostrará
un aviso la primera vez: debe aceptarse para continuar. En un despliegue con
dominio público se sustituiría por uno emitido por una autoridad de
certificación. El puerto 80 redirige al 443.

Solo la interfaz web es accesible desde el exterior. La API y la base de datos
se comunican por la red interna del despliegue y no publican ningún puerto.

Comprobaciones útiles:

```bash
docker compose ps                  # los tres servicios en ejecución
docker compose logs metalflow-api  # registro de arranque de la API
```

Para detener el sistema conservando los datos:

```bash
docker compose down
```

La opción `-v` elimina además los volúmenes, es decir, la base de datos y el
certificado. Úsela solo para partir de un entorno limpio.

### Modo desarrollo

#### 1. Levantar la base de datos

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d metalflow-db
docker compose ps          # debe figurar como healthy
```

El archivo `docker-compose.dev.yml` publica el puerto 1433 para que la API, que
se ejecuta fuera del contenedor, pueda alcanzar la base de datos. Conviene
esperar al estado `healthy` antes de arrancar la API, que de otro modo fallaría
al intentar aprovisionar la cuenta del administrador.

#### 2. Configurar los secretos de la aplicación

Durante el desarrollo, la API no lee el archivo `.env`: obtiene la configuración
sensible del gestor de secretos de usuario de .NET, que la almacena fuera del
directorio del proyecto. Defina los mismos valores del archivo `.env`:

```bash
dotnet user-secrets set "ConnectionStrings:MetalFlowDb" "Server=localhost,1433;Database=MetalFlowDb;User Id=sa;Password=SU_CONTRASENA;TrustServerCertificate=True" --project MetalFlow.API
dotnet user-secrets set "Jwt:Secret" 'SU_CLAVE_DE_FIRMA' --project MetalFlow.API
dotnet user-secrets set "Administrador:Email" 'SU_CORREO_DE_ADMINISTRADOR' --project MetalFlow.API
dotnet user-secrets set "Administrador:Password" 'SU_CONTRASENA_DE_ADMINISTRADOR' --project MetalFlow.API
```

Si alguna contraseña contiene el carácter `!`, entrecomíllela con comillas
simples al escribirla en la línea de comandos: en bash y zsh dicho carácter
activa la expansión del historial y altera el valor.

#### 3. Confiar el certificado de desarrollo

```bash
dotnet dev-certs https --trust
```

Necesario para acceder a la API por HTTPS en local. En macOS requiere
autorización expresa del sistema.

#### 4. Crear el esquema de la base de datos

```bash
dotnet ef database update \
  --project MetalFlow.Infraestructura \
  --startup-project MetalFlow.API
```

El repositorio incluye las migraciones, por lo que no es preciso generarlas. En
desarrollo no se aplican automáticamente al arrancar: así, ningún cambio del
esquema llega a la base de datos sin una decisión expresa.

#### 5. Ejecutar la API

```bash
dotnet run --project MetalFlow.API --launch-profile https
```

En el arranque se aprovisiona la cuenta del administrador a partir de las
credenciales del paso 2. La operación es idempotente: si la cuenta ya existe, no
se modifica. Se inicia asimismo el proceso periódico de expiración de reservas,
cuyo intervalo se configura en `appsettings.json` bajo
`Reservas:IntervaloExpiracionMinutos` y que por defecto se ejecuta cada quince
minutos.

Direcciones disponibles:

- Documentación interactiva: `https://localhost:7054/scalar/v1`
- Especificación OpenAPI: `https://localhost:7054/openapi/v1.json`
- Comprobación de estado: `https://localhost:7054/api/v1/estado`

La documentación interactiva solo se expone en desarrollo.

#### 6. Ejecutar el frontend

Con la API en marcha, desde la carpeta `metalflow-web`:

```bash
npm ci
npm run dev
```

El cliente queda disponible en `http://localhost:5173`. `npm ci` instala
exactamente las versiones del archivo de bloqueo, todas ellas fijadas sin rango;
basta con ejecutarlo la primera vez y tras cada cambio de dependencias.

El cliente se dirige siempre a rutas relativas (`/api/v1/...`). En desarrollo,
el servidor de Vite las reenvía a `https://localhost:7054`; en el despliegue las
atiende el proxy inverso de Nginx. Si la API escucha en otro puerto, indíquelo al
arrancar el cliente:

```bash
METALFLOW_API=https://localhost:PUERTO npm run dev
```

El análisis estático del código del cliente se ejecuta con `npm run lint`.

La sesión se conserva en el almacenamiento de sesión del navegador: sobrevive a
la recarga de la página, pero cada pestaña nueva exige iniciar sesión.

## Uso de la API

Salvo el registro y el acceso, todos los extremos exigen un token válido. La
documentación interactiva permite introducirlo una sola vez, al declarar la
especificación el esquema de autenticación correspondiente. En el despliegue, la
API solo es accesible a través de la interfaz web, bajo `https://localhost/api/v1`.

| Método | Ruta | Rol | Caso de uso |
|---|---|---|---|
| POST | `/api/v1/auth/registro` | público | CU-01 |
| POST | `/api/v1/auth/login` | público | CU-02 |
| GET | `/api/v1/materiales` | autenticado | RD-03 |
| GET | `/api/v1/items` | proveedor | CU-04 |
| GET | `/api/v1/items/{id}` | proveedor | CU-04 |
| POST | `/api/v1/items` | proveedor | CU-04 |
| PUT | `/api/v1/items/{id}` | proveedor | CU-04 |
| DELETE | `/api/v1/items/{id}` | proveedor | CU-04 |
| PATCH | `/api/v1/items/{id}/republicacion` | proveedor | CU-11 (FA1) |
| POST | `/api/v1/cargas` | proveedor | CU-03 |
| GET | `/api/v1/cargas` | proveedor | CU-05 |
| GET | `/api/v1/cargas/{id}` | proveedor | CU-05 |
| GET | `/api/v1/anuncios` | proveedor | CU-06 |
| POST | `/api/v1/anuncios` | proveedor | CU-06 |
| PUT | `/api/v1/anuncios/{id}` | proveedor | CU-06 |
| DELETE | `/api/v1/anuncios/{id}` | proveedor | CU-06 |
| GET | `/api/v1/catalogo` | comprador | CU-07 |
| GET | `/api/v1/catalogo/{id}` | comprador | CU-08 |
| POST | `/api/v1/reservas` | comprador | CU-09 |
| GET | `/api/v1/reservas` | comprador | CU-09 |
| GET | `/api/v1/reservas/recibidas` | proveedor | CU-09 |
| PATCH | `/api/v1/reservas/{id}/cancelacion` | ambas partes | CU-09 |
| PATCH | `/api/v1/reservas/{id}/confirmacion` | proveedor | CU-09 |
| GET | `/api/v1/empresas` | administrador | CU-10 |
| GET | `/api/v1/empresas/{id}` | administrador | CU-10 |
| PATCH | `/api/v1/empresas/{id}/verificacion` | administrador | CU-10 |
| GET | `/api/v1/usuarios` | administrador | CU-11 |
| PATCH | `/api/v1/usuarios/{id}/estado` | administrador | CU-11 |
| GET | `/api/v1/supervision/reservas` | administrador | CU-11 |

Conviene distinguir los extremos de inventario de los de catálogo. Los primeros
operan sobre el material propio de la empresa proveedora y quedan sujetos a la
autorización por pertenencia; los segundos exponen el material ofrecido por
terceros, con un conjunto de datos distinto que excluye toda información de
contacto hasta la formalización de una reserva.

### Carga masiva de inventario

El extremo `POST /api/v1/cargas` recibe un archivo CSV en el campo `archivo` de
un formulario `multipart/form-data`. El archivo se procesa de forma síncrona y la
respuesta incorpora el informe de la carga: filas válidas, filas rechazadas y el
detalle de cada incidencia. Las filas inconsistentes no impiden la carga; las
restantes se incorporan al inventario en una única transacción.

| Columna | Obligatoria | Contenido |
|---|---|---|
| `material` | Sí | Designación de la aleación; se admiten las denominaciones equivalentes habituales (p. ej., `304` o `1.4301` para AISI 304) |
| `largo`, `ancho`, `espesor` | Sí | Medidas de la pieza, con coma o punto decimal |
| `unidad` | No | `mm`, `cm` o `m`; sin indicar, milímetros |
| `cantidad` | Sí | Número entero de unidades |
| `clasificacion` | Sí | `excedente` o `subproducto`; sin valor por defecto (RD-01) |
| `peso_kg` | No | Peso total |
| `ubicacion` | No | Ubicación en el almacén |

- La primera fila contiene los nombres de las columnas. No se distinguen
  mayúsculas, tildes ni espacios, y las columnas adicionales se ignoran.
- El separador (coma o punto y coma) se detecta a partir de la cabecera.
- Se admiten las codificaciones UTF-8, con o sin marca de orden de bytes, y
  Windows-1252, que son las que produce la hoja de cálculo en español con las
  opciones «CSV UTF-8» y «CSV (delimitado por comas)». Los archivos en UTF-16 se
  rechazan.
- Límites: 2 MB y 5.000 filas de datos.
- Cada carga añade sus filas como piezas nuevas: si vuelve a cargar un archivo
  ya procesado, el material quedará duplicado.
- Las dos dimensiones del plano pueden figurar en cualquier orden: el sistema
  registra la mayor como largo.

### Catálogo y anuncios

El material disponible figura en el catálogo cuente o no con anuncio. El anuncio
aporta la información comercial (título, descripción y precio), que el catálogo
muestra únicamente cuando el material está disponible y el anuncio está activo.
Las transiciones de estado del material no modifican el anuncio: si una reserva
se cancela o expira, el material vuelve al catálogo con sus condiciones
comerciales. La republicación de material retirado, en cambio, desactiva el
anuncio, que ha de revisarse y reactivarse mediante su modificación
(`PUT /api/v1/anuncios/{id}`).

### Flujo completo de uso

1. Registrar una empresa proveedora y otra compradora.
2. Verificar ambas con el token del administrador
   (`PATCH /api/v1/empresas/{id}/verificacion`). Sin ello no pueden operar.
3. Dar de alta material con la proveedora, de forma individual
   (`POST /api/v1/items`) o mediante una carga masiva (`POST /api/v1/cargas`).
4. Opcionalmente, publicar un anuncio sobre dicho material
   (`POST /api/v1/anuncios`).
5. Buscarlo con la compradora (`GET /api/v1/catalogo`). El material propio
   queda excluido de los resultados.
6. Reservarlo (`POST /api/v1/reservas`). La respuesta incorpora los datos de
   contacto de ambas partes, que es el objeto de la operación.
7. Confirmar la reserva con la proveedora o cancelarla desde cualquiera de las
   dos. La confirmación retira el material por transmisión; la cancelación lo
   devuelve al catálogo.

### Comprobación del funcionamiento

Las comprobaciones se expresan sobre la API en modo desarrollo
(`https://localhost:7054`); en el despliegue, el mismo extremo se alcanza a
través de `https://localhost`.

1. `POST /api/v1/auth/login` con la contraseña alterada — devuelve 401 con un
   mensaje genérico.
2. Cualquier extremo sin token — devuelve 401:
   `curl -k -i https://localhost:7054/api/v1/items`
3. Un ítem perteneciente a otra empresa — devuelve 403, con independencia de
   que la cuenta solicitante ostente el rol requerido.
4. `POST /api/v1/reservas` sobre un ítem ya reservado — devuelve 409.
5. Dos solicitudes simultáneas sobre el mismo ítem — una devuelve 201 y la otra
   409, nunca ambas 201.
6. Cancelación de una reserva sobre material con anuncio — el material vuelve al
   catálogo con su precio.
7. Retirada y republicación de material con anuncio — el material vuelve al
   catálogo sin información comercial, y el anuncio figura como inactivo en
   `GET /api/v1/anuncios`.
8. Detalle de un ítem reservado (`GET /api/v1/catalogo/{id}`) — muestra el
   estado «Reservado» y ninguna información comercial.
9. `PATCH /api/v1/usuarios/{id}/estado` sobre la propia cuenta del
   administrador, con `activo: false` — devuelve 400.
10. Carga de `scripts/csv-prueba/carga-correcta.csv` — devuelve 201 sin filas
    rechazadas, con las designaciones normalizadas y las medidas en milímetros.
11. Carga de `scripts/csv-prueba/carga-con-errores.csv` — devuelve 201; las filas
    válidas se incorporan y cada fila inconsistente figura en el informe con su
    campo, su valor original y el motivo.
12. Carga de `scripts/csv-prueba/carga-demasiado-grande.csv` o
    `carga-utf16.csv` — devuelve 400 sin procesar fila alguna.
13. `GET /api/v1/cargas/{id}` sobre la carga de otra empresa — devuelve 403.

## Scripts

La carpeta `scripts/` contiene utilidades destinadas exclusivamente al entorno de
desarrollo:

- `generar-datos-prueba.sql` genera un catálogo sintético con dimensiones
  distribuidas conforme a los formatos habituales de la chapa comercial. Los
  registros reciben una ubicación con el prefijo `SINT-`, lo que permite
  identificarlos y eliminarlos.
- `medir-rendimiento.sql` compara el comportamiento de la búsqueda paramétrica
  con y sin el índice compuesto, mediante las estadísticas de entrada y salida
  del gestor.
- `csv-prueba/` reúne los archivos de prueba del micro-ETL: una carga correcta,
  una con filas inconsistentes y los casos de rechazo del archivo completo
  (tamaño, número de filas, columnas obligatorias, extensión y codificación).

Los datos sintéticos han de eliminarse antes de cualquier demostración:

```sql
DELETE FROM ITEM_INVENTARIO WHERE Ubicacion LIKE 'SINT-%';
```

## Gestión de la configuración sensible

Ningún secreto figura en los artefactos versionados, en ninguna forma. Las
credenciales se obtienen del gestor de secretos de usuario durante el desarrollo
y de variables de entorno en el despliegue contenedorizado, que Docker Compose
toma del archivo `.env`, excluido del control de versiones. Dicho archivo también
queda fuera de las imágenes: el `.dockerignore` lo excluye del contexto de
construcción. El archivo de configuración versionado contiene únicamente
parámetros no sensibles.

La cuenta del administrador no se incorpora como dato semilla de la migración,
precisamente para no versionar la derivación de su contraseña: se aprovisiona en
el arranque a partir de la configuración del entorno.

El certificado TLS del despliegue tampoco se versiona ni se incorpora a la
imagen: se genera en el primer arranque y se conserva en un volumen, de modo que
cada instalación dispone del suyo.

## Trazabilidad con la memoria

| Elemento del código | Requisito | Apartado |
|---|---|---|
| `ItemInventario` y su índice compuesto | RF-04, RNF-01 | 4.5.2 |
| `ItemInventario` (convención de orientación) | RF-03, RF-04 | 5.2.6, 5.4 |
| `Usuario` / `UsuarioRol` | RF-01, RD-02 | 4.5.2 |
| `ClasificacionRegulatoria` | RD-01 | 4.4.3 |
| `CargaInventario` / `IncidenciaCarga` | RF-02, RD-04 | 4.4.4 |
| `RepositorioEF` / `UnitOfWork` | CT-02, CT-06 | 4.2, 5.2.3 |
| `ServicioIdentidad` / `ProveedorJWT` | RF-01, CT-01 | 4.4.1, 5.2.4 |
| `ServicioHashBCrypt` | RNF-03, CT-08 | 4.7, 5.2.4 |
| `InicializadorDeDatos` | RD-02 | 4.5.2, 5.2.2 |
| `ManejadorGlobalDeExcepciones` | RNF-03 | 4.2, 4.7, 5.2.5 |
| `ServicioInventario` / `InventarioController` | RF-03, RD-01 | 4.4.1, 5.2.6 |
| `MaterialesController` | RD-03 | 5.2.6 |
| `ClaimsPrincipalExtensiones` | RNF-03, CT-09 | 4.7, 5.2.6 |
| `ServicioMicroETL` / `CargasController` | RF-02, CT-02 | 4.4.4, 5.3 |
| `LectorCsv` | RF-02 | 5.3.2 |
| `ServicioNormalizacion` | RD-03 | 5.3.3 |
| `ServicioAdministracion` / `EmpresasController` | RD-02 | 4.4.1, 5.2.8 |
| `ServicioAdministracion` / `UsuariosController` | RNF-03, RD-04 | 4.3.4, 5.2.9 |
| `ServicioAnuncios` / `AnunciosController` | RF-06 | 4.4.1, 5.2.10 |
| `RepositorioCatalogo` / `MotorBusqueda` | RF-04, RNF-01 | 4.4.1, 4.5.2, 5.4 |
| `RepositorioReservas` / `ServicioReservas` | RF-05, CT-06 | 4.4.4, 5.5 |
| `ServicioExpiracionReservas` / `ProcesoDeExpiracionDeReservas` | RF-05 | 4.4.1, 5.5.3 |
| `metalflow-web` | RF-01 a RF-06, RNF-04 | 4.6, 5.6 |
| `MetalFlow.API/Dockerfile` | RNF-02, CT-07 | 4.4.2, 5.7 |
| `metalflow-web/Dockerfile`, `nginx.conf` y `generar-certificado.sh` | RNF-02, RNF-03, CT-07 | 4.4.2, 4.7, 5.7 |
| `docker-compose.yml` | RNF-02, CT-07 | 4.4.2, 5.7 |
| `docker-compose.dev.yml` | RNF-02 | 5.7 |