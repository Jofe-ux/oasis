# Backend Django (migración en curso)

Hecho: etapa 1 (modelos, usuarios con rol, acceso) y etapa 2 (reglas de cobro e inventario en
`oasis/cobro.py` y `oasis/servicios.py`). La API de esas operaciones llega en la etapa 3 (ver `../MIGRACION.md`). El contrato está en `../docs/api.md`.

## Preparar
    cd backend
    python -m venv .venv
    .venv\Scripts\python -m pip install -r requirements-dev.txt
    .venv\Scripts\python manage.py migrate

## Ejecutar y probar
    .venv\Scripts\python manage.py runserver 8100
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
`oasis/tests/casos_cobro.json` lo genera la versión en Node: `node scripts/casos-cobro.js`
(desde la raíz). No lo edites a mano.
