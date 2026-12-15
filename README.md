# Proyecto-Investigacion_Backend

API REST del portal "Investigación y Desarrollo Tecnológico" del ITS de Lerdo.
Conecta el frontend en React con la base de datos MySQL `bdinvestigacion` y permite
que un administrador cree, edite y elimine proyectos sin entrar a phpMyAdmin.

- **Tecnología:** Node.js 20 o superior, Express, MySQL 8 o superior.
- **Base de datos:** la tabla `proyecto` original con las columnas nuevas `TIPO` e `ICONO`, más las tablas `usuario` (administradores), `participante` y `proyecto_participante` (catálogo de participantes).

## Estructura

```
Dockerfile             Imagen de la API para Docker
docker-compose.yml     Stack del portal: Nginx, API y MySQL 8.4 (ver Despliegue con Docker)
.env.produccion.example  Plantilla del .env del stack
database/
  inicial/             Volcado que el contenedor de MySQL importa la primera vez (los .sql no van en Git)
  00_crear_bd.sql      Crea la base bdinvestigacion
  01_proyecto.sql      Volcado original de la tabla proyecto (39 registros), sin modificar
  02_usuario.sql       Tabla nueva de administradores
  03_icono_proyecto.sql  Agrega la columna ICONO a la tabla proyecto
  04_tipo_y_participantes.sql  Columna TIPO, clave única y catálogo de participantes
  05_quitar_participantes_texto.sql  Quita la columna de texto PARTICIPANTES (después de homologar)
  homologacion_nombres.json  Equivalencias de nombres que la homologación no reconoce sola
src/
  server.js            Arranque: comprueba la conexión y levanta la API
  app.js               Configuración de Express y rutas
  config/              Variables de entorno y conexión a MySQL
  controllers/         Lógica de proyectos, inicio de sesión y administradores
  middlewares/         Verificación de sesión y manejo de errores
  routes/              Definición de rutas
  utils/validaciones.js  Reglas del correo institucional y de la contraseña
  utils/iconosProyecto.js  Iconos que se pueden asignar a un proyecto
  utils/homologacion.js  Reglas para limpiar textos y homologar nombres de participantes
  utils/reglasProyecto.js  Validación de los campos de un proyecto (CRUD y carga masiva)
  utils/catalogoParticipantes.js  Catálogo de participantes y su relación con los proyectos
  utils/plantillaCarga.js  Genera la plantilla de Excel y lee el archivo de carga masiva
  scripts/crearAdmin.js  Alta del primer administrador desde la terminal
  scripts/homologar.js   Homologa los proyectos registrados y llena el catálogo de participantes
```

## Instalación

1. Instalar dependencias:

   ```
   npm install
   ```

2. Crear la base de datos. Si ya existe `bdinvestigacion` con la tabla `proyecto`,
   se empieza en el archivo 02:

   ```
   mysql -u root -p < database/00_crear_bd.sql
   mysql -u root -p bdinvestigacion < database/01_proyecto.sql
   mysql -u root -p bdinvestigacion < database/02_usuario.sql
   mysql -u root -p bdinvestigacion < database/03_icono_proyecto.sql
   mysql -u root -p bdinvestigacion < database/04_tipo_y_participantes.sql
   ```

   Después se pasan los participantes al catálogo y se quita la columna de texto:

   ```
   npm run homologar              (vista previa en database/reporte_homologacion.md)
   npm run homologar -- --aplicar
   mysql -u root -p bdinvestigacion < database/05_quitar_participantes_texto.sql
   ```

   Cada archivo se importa una sola vez. También se pueden importar desde phpMyAdmin en el mismo orden.

3. Copiar `.env.example` como `.env` y llenar usuario y contraseña de MySQL y `JWT_SECRET`.

4. Crear el primer administrador:

   ```
   npm run crear-admin -- <correo institucional> <contraseña>
   ```

   El mismo comando cambia la contraseña de un usuario existente. Después, los demás
   administradores se dan de alta desde el panel de la página.

5. Iniciar la API:

   ```
   npm run dev      (desarrollo, se reinicia al guardar cambios)
   npm start        (producción)
   ```

## Ramas

- `dev`: entorno de desarrollo. Aquí se hacen y se prueban todos los cambios.
- `main`: versión publicada. Solo recibe cambios ya probados desde `dev` (merge o pull request),
  y es la rama que se descarga en el servidor.

## Despliegue con Docker

El portal completo corre como un solo stack de Docker Compose con tres contenedores en una red
bridge propia (`portal`). Ninguno necesita Node, PHP ni MySQL instalados en el servidor.

| Contenedor | Imagen | Función | Puerto publicado |
|---|---|---|---|
| `pi-nginx` | se construye desde `Proyecto-Investigacion_Frontend` (`nginx:1.27-alpine`) | Sirve el frontend compilado y reenvía `/api` a la API | `PUERTO_PORTAL` (8084) |
| `pi-backend` | se construye desde este repositorio (`node:20-alpine`) | API en Express | ninguno, solo dentro de la red |
| `pi-mysql` | `mysql:8.4` | Base `bdinvestigacion` | `127.0.0.1:PUERTO_MYSQL` (3307), solo desde el propio servidor |

Volúmenes:

- `mysql_datos` (volumen de Docker): los datos de MySQL. Sobrevive a `docker compose down` y a
  las actualizaciones; solo se pierde con `docker volume rm`.
- `./src` → `/app/src`: el código de la API, montado desde este repositorio en solo lectura.
- `./database/inicial` → `/docker-entrypoint-initdb.d`: el volcado que MySQL importa la primera vez.

El navegador solo habla con Nginx, por HTTP. Como el portal y la API salen por el mismo puerto, el
frontend usa `/api` sin dirección fija y no hay peticiones entre orígenes distintos.

Las imágenes de la API y de Nginx se construyen en el propio servidor con `docker compose build`
(necesita acceso a Docker Hub y a npm); MySQL usa la imagen oficial `mysql:8.4`.

### Red y exposición

El stack corre en el servidor de contenedores del instituto, donde se administra con Portainer: se levanta
con `docker compose` y aparece en Portainer como el stack `portal-investigacion`.

- El portal solo se publica en la intranet del instituto, por HTTP, en `PUERTO_PORTAL` (8084).
  Dentro del stack, Nginx escucha en el 80, la API en el 3000 y MySQL en el 3306.
- El cortafuegos del instituto no publica el portal hacia Internet. Desde fuera solo admite SSH
  (puerto 22) al servidor, para su configuración y administración.
- Hacia Internet solo hay salida: el navegador descarga las fuentes Inter y Raleway y los iconos
  Material Symbols de Google Fonts, y el servidor descarga las imágenes de Docker Hub y los paquetes
  de npm al construir.

### Primera instalación

1. Clonar los dos repositorios del GitLab del instituto en la misma carpeta, en la rama `main`:

   ```
   git clone -b main <url del grupo en GitLab>/Proyecto-Investigacion_Backend.git
   git clone -b main <url del grupo en GitLab>/Proyecto-Investigacion_Frontend.git
   ```

   Si el frontend queda en otra ruta, se indica en `RUTA_FRONTEND` del `.env`.

2. En `Proyecto-Investigacion_Backend`, copiar `.env.produccion.example` como `.env` y llenar
   `MYSQL_ROOT_PASSWORD`, `DB_PASSWORD`, `JWT_SECRET` y `CORS_ORIGIN`. El `.env` real no va en Git;
   el responsable del proyecto lo entrega por un canal privado.

3. Copiar el volcado de la base homologada (por ejemplo `bdinvestigacion_actualizacion_13Dic2026.sql`)
   a `database/inicial/`. No va en Git porque trae el hash de la contraseña de `Admin`.

4. Construir y levantar:

   ```
   docker compose up -d --build
   ```

   La primera vez MySQL crea la base y el usuario de `DB_USER`, e importa el volcado; tarda alrededor
   de un minuto. La API espera a que MySQL esté lista y Nginx espera a la API.

5. Comprobar:

   ```
   docker compose ps                 (los tres contenedores "running"; pi-mysql y pi-backend "healthy")
   docker compose logs api           (debe decir "Conectado a la base de datos")
   ```

   Abrir `http://<servidor>:8084` y `http://<servidor>:8084/api/salud`.

6. Cambiar de inmediato la contraseña de `Admin`, que viene del volcado de desarrollo:

   ```
   docker exec pi-backend npm run crear-admin -- Admin '<contraseña nueva>'
   ```

### Actualizar después de un cambio

Los cambios se prueban en `dev` y se pasan a `main`. En el servidor:

```
git pull                                   (en el repositorio que cambió)
docker compose restart api                 (solo cambió src/ del backend)
docker compose up -d --build api           (cambió package.json o el Dockerfile del backend)
docker compose up -d --build nginx         (cambió el frontend)
docker compose up -d --force-recreate      (solo cambió el .env)
```

Ninguno de estos comandos toca los datos de `mysql_datos`.

### Administrar la base

MySQL no se publica hacia la red: su puerto solo existe en `127.0.0.1` del servidor. Desde otra
computadora, incluso fuera del instituto, se llega por el SSH del servidor (lo administra TI) con un
túnel, y el cliente (Workbench, DBeaver) se conecta a `localhost:3307`:

```
ssh -L 3307:127.0.0.1:3307 <usuario>@<servidor>
```

Respaldo de la base desde el servidor:

```
docker exec pi-mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" bdinvestigacion' > respaldo.sql
```

### Desarrollo local sin Docker

`npm run dev` sigue funcionando igual con el MySQL de la PC y el `.env` de desarrollo (ver Instalación).
Para probar el stack completo en la PC con Docker Desktop:

```
docker compose --env-file .env.produccion up -d --build
```

y abrir `http://localhost:8084`. Se detiene con `docker compose down`.

## Rutas

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/salud` | Público | Comprueba que la API responde |
| GET | `/api/proyectos` | Público | Lista de proyectos |
| GET | `/api/proyectos/:id` | Público | Un proyecto |
| POST | `/api/auth/login` | Público | Inicio de sesión de administrador |
| GET | `/api/auth/perfil` | Administrador | Comprueba que la sesión sigue vigente |
| POST | `/api/proyectos` | Administrador | Crea un proyecto |
| PUT | `/api/proyectos/:id` | Administrador | Actualiza un proyecto |
| DELETE | `/api/proyectos/:id` | Administrador | Elimina un proyecto |
| GET | `/api/carga-masiva/plantilla` | Administrador | Descarga la plantilla de Excel para la carga masiva |
| POST | `/api/carga-masiva/validar` | Administrador | Revisa un .xlsx (campo `archivo`) sin guardar nada |
| POST | `/api/carga-masiva/importar` | Administrador | Revisa y guarda todos los proyectos del .xlsx, o ninguno si hay errores |
| GET | `/api/usuarios` | Administrador | Lista de administradores |
| POST | `/api/usuarios` | Administrador | Da de alta un administrador |
| PUT | `/api/usuarios/:id/password` | Administrador | Cambia la contraseña de un administrador |
| DELETE | `/api/usuarios/:id` | Administrador | Elimina un administrador |

### Filtros de la lista

- `?tipo=interno` o `?tipo=externo` filtra por la columna `TIPO`.
- `?q=texto` busca en clave, proyecto, objetivo y nombres de participantes.

Al agregar la columna `TIPO`, los proyectos existentes se clasificaron por su clave
(CONACYT o CONAHCYT es externo), la misma regla que usaba el `index.php` original.

### Formato de un proyecto

```json
{
  "id": 1,
  "clave": "CONACYT 214582",
  "tipo": "externo",
  "proyecto": "Título del proyecto",
  "objetivo": "Objetivo del proyecto",
  "participantes": ["Nombre Uno", "Nombre Dos"],
  "icono": "vinculacion"
}
```

Para crear o actualizar se envían `clave`, `tipo` (`interno` o `externo`) y `proyecto` (obligatorios),
`objetivo` y `participantes` (opcionales; lista de nombres en orden) e `icono` (opcional: uno de
`src/utils/iconosProyecto.js`, o vacío para usar el icono del área de la clave). Límites: clave 100
caracteres (única), proyecto 1000, objetivo 1000, 150 por nombre y 30 participantes.

Los datos se homologan al guardar (`src/utils/homologacion.js`): se quitan comillas externas y
espacios sobrantes, y cada participante se compara con el catálogo; si ya existe escrito de otra
forma se guarda su nombre oficial. La respuesta incluye `avisos` con cada corrección.

### Sesión de administrador

`POST /api/auth/login` recibe `{ "usuario": "...", "password": "..." }` y responde
`{ "token": "...", "id": 1, "usuario": "..." }`. Las rutas de administrador exigen el encabezado:

```
Authorization: Bearer <token>
```

El token expira según `JWT_EXPIRA` (8 horas por defecto).

### Administradores

`POST /api/usuarios` recibe `{ "usuario": "correo", "password": "..." }`.

- **Correo:** debe ser institucional, es decir, terminar en `@itslerdo.edu.mx`
  (configurable con `DOMINIO_CORREO` en `.env`). Se guarda en minúsculas.
- **Contraseña:** mínimo 8 caracteres con al menos una mayúscula, una minúscula,
  un número y un símbolo. La misma regla aplica al cambiarla y en `crear-admin`.
- Un administrador no puede eliminar su propia cuenta, así que siempre queda al menos uno.
- Si una cuenta se elimina, su sesión deja de funcionar de inmediato.
- La cuenta inicial `Admin` se conserva aunque no sea un correo; la regla del correo
  aplica a las cuentas nuevas.
- `Admin` es la cuenta de respaldo (`CUENTA_RESPALDO` en `src/utils/validaciones.js`): puede
  cambiar la contraseña de cualquier administrador, pero solo ella misma cambia la suya y nadie
  la puede eliminar desde el panel (403). `GET /api/usuarios` la marca con `"respaldo": true`.
- Si nadie recuerda la contraseña de `Admin`, se restablece en el servidor sin conocer la anterior:
  `docker exec pi-backend npm run crear-admin -- Admin '<contraseña nueva>'`.

### Errores

Las respuestas de error tienen la forma `{ "mensaje": "..." }`. Los errores de
validación (400) incluyen además `errores` con un mensaje por campo.
