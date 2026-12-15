# Carga inicial de la base del stack

El contenedor de MySQL importa los archivos `.sql` de esta carpeta, en orden alfabético, solo la
primera vez que arranca (cuando el volumen `mysql_datos` está vacío). Después los ignora.

Aquí se coloca el volcado de la base homologada, por ejemplo `bdinvestigacion_actualizacion_13Dic2026.sql`.
Se importa sobre la base `DB_NAME` del `.env`, así que no debe traer `CREATE DATABASE` ni `USE`.

Los `.sql` de esta carpeta no se suben a Git porque traen el hash de la contraseña de `Admin`.
Hay que cambiar esa contraseña en cuanto el stack esté arriba (ver README.md).

Para volver a cargar la base desde cero (borra todos los datos del stack):

```
docker compose down
docker volume rm portal-investigacion_mysql_datos
docker compose up -d
```
