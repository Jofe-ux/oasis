# Backend Django

Hecho: etapa 1 (modelos, usuarios con rol, acceso) y etapa 2 (reglas de cobro e inventario en
`oasis/cobro.py` y `oasis/servicios.py`) y etapa 3 (las 29 rutas de la API en `oasis/views_api.py`) y etapa 4 (web pública en `oasis/views_publico.py`) y etapa 5 (panel en `../frontend`, servido en `/panel`) (ver `../MIGRACION.md`). El contrato está en `../docs/api.md`.

## Preparar
    cd backend
    python -m venv .venv
    .venv\Scripts\python -m pip install -r requirements-dev.txt
    .venv\Scripts\python manage.py migrate

## Ejecutar y probar
El panel hay que compilarlo una vez (carpeta `frontend`: `npm install` y `npm run build`).
    .venv\Scripts\python manage.py runserver 8100   # abre http://127.0.0.1:8100
    .venv\Scripts\python -m pytest

## Variables de entorno
| Variable | Para qué |
|---|---|
| `DATA_DIR` | Carpeta de la base de datos y las fotos (en Render, el disco) |
| `SECRET_KEY` | Obligatoria con `DEBUG=0` |
| `DEBUG` | `1` por defecto; poner `0` en producción |
| `ALLOWED_HOSTS` | Dominios permitidos, separados por coma |
| `CODIGO_INSTALACION` | Código para crear la primera cuenta desde internet (12+ caracteres) |
| `CONFIAR_PROXY` | `1` detrás de un proxy; Render lo activa solo |

## Seguridad de la sesión
- Cookie `oasis`: HttpOnly, SameSite=Strict, 12 horas.
- Las peticiones con sesión iniciada deben llevar el encabezado `X-CSRFToken` (el valor de la
  cookie `csrftoken`, que entrega `GET /api/yo`). Entrar y crear la primera cuenta no lo piden.
- Solo se acepta JSON; cualquier otro formato responde 415.

## Casos de referencia del cobro
`oasis/tests/casos_cobro.json` son 1.000 casos (600 de tiempo y 400 de tarifa) que se calcularon con la versión
anterior en Node y se guardaron tal cual. Python y el panel de React tienen que dar lo mismo. El generador vive en
la etiqueta `v1-node` de Git (`scripts/casos-cobro.js`). No edites el archivo a mano.

## Respaldo y restauración
- Descargar: botón del panel, o `GET /api/respaldo` (solo administrador).
- Restaurar en una instalación vacía: `python manage.py restaurar archivo.respaldo.json`.
- Esquema de la API: `python manage.py spectacular --file esquema.yml`.
