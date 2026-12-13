# Proyecto-Investigacion_Backend

API REST del portal "Investigación y Desarrollo Tecnológico" del ITS de Lerdo.
Conecta el frontend en React con la base de datos MySQL `bdinvestigacion` y permite
que un administrador cree, edite y elimine proyectos sin entrar a phpMyAdmin.

- **Tecnología:** Node.js 20 o superior, Express, MySQL.
- **Base de datos:** la tabla `proyecto` original con las columnas nuevas `TIPO` e `ICONO`, más las tablas `usuario` (administradores), `participante` y `proyecto_participante` (catálogo de participantes).

## Estructura

```
Dockerfile             Imagen de la API para Docker
docker-compose.yml     Contenedor de la API (puerto 3000, .env, comprobación de salud)
database/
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

## Despliegue con Docker

La API se puede ejecutar en un contenedor sin instalar Node en el servidor. Los archivos son
`Dockerfile` (imagen `node:20-alpine` con las dependencias de producción), `.dockerignore` y
`docker-compose.yml` (puerto 3000, reinicio automático y comprobación de salud en `/api/salud`).

1. Crear `.env` junto a `docker-compose.yml`. La plantilla de producción (`.env.produccion`) no está
   en el repositorio: el responsable del proyecto la entrega por un canal privado y se renombra a `.env`.
   Valores de producción:

   ```
   DB_HOST=<servidor MySQL del instituto>
   DB_USER=ubdinvestigacion
   DB_PASSWORD=<contraseña>
   DB_NAME=bdinvestigacion
   JWT_SECRET=<texto largo y aleatorio, exclusivo de producción>
   JWT_EXPIRA=8h
   CORS_ORIGIN=<dirección del portal, por ejemplo http://proyectotest.itslerdo.edu.mx>
   DOMINIO_CORREO=itslerdo.edu.mx
   HOST_IP=localhost
   ```

   Si MySQL corre en la misma máquina que Docker, usar `DB_HOST=host.docker.internal`.
   El `.env` no se copia a la imagen: Docker lo lee al arrancar el contenedor.

2. Construir y levantar:

   ```
   docker compose up -d --build
   ```

   Si el servidor no tiene acceso a internet para descargar `node:20-alpine` y los paquetes de npm,
   se construye la imagen en otra máquina, se exporta con
   `docker save proyecto-investigacion-api:latest -o pi-api.tar` y en el servidor se carga con
   `docker load -i pi-api.tar` antes de `docker compose up -d`.

   Si el puerto 3000 del servidor ya está ocupado, se cambia solo el de la izquierda en
   `docker-compose.yml` (por ejemplo `"3001:3000"`).

3. Comprobar:

   ```
   docker compose ps                 (debe decir "healthy")
   docker compose logs api           (debe decir "Conectado a la base de datos")
   ```

4. Crear el primer administrador dentro del contenedor:

   ```
   docker exec pi-backend npm run crear-admin -- <correo institucional> <contraseña>
   ```

Requisitos de red: el contenedor debe alcanzar MySQL por el puerto 3306, y el usuario de MySQL
debe tener permiso de conexión desde la IP del host de Docker. El proxy, si lo hay, debe dejar
pasar GET, POST, PUT y DELETE, la cabecera `Authorization` y archivos de hasta 2 MB.

Para actualizar después de un cambio en el código: `git pull` y otra vez `docker compose up -d --build`.
Si solo cambia el `.env`, basta con `docker compose up -d --force-recreate`.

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
