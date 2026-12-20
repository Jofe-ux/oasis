# Oasis

Sitio web y sistema de control del negocio Oasis (Trinidad, Beni): billar con cronómetro por mesa, piscina por hora,
alquiler del salón de eventos, ventas, inventario, reservas y caja. Todo se configura desde el panel.

- **Backend:** Django 6 y Django REST Framework, SQLite en disco (`backend/`).
- **Panel:** React 19, TypeScript, Vite, TanStack Query y Recharts (`frontend/`).
- **Web pública:** plantillas de Django (`backend/oasis/templates`).
- Una sola aplicación: Django sirve la web, la API y el panel compilado.

## Ejecutar en tu computadora
```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
```
La primera vez prepara Python y compila el panel; después solo arranca. Abre `http://127.0.0.1:8100` (web) y
`http://127.0.0.1:8100/panel` (panel). Si no hay usuarios, el panel pide crear la cuenta del dueño.

Los datos quedan en `backend/datos/` (no se suben a Git). Para cambiar la carpeta, define `DATA_DIR`.

## Pruebas
```powershell
cd backend; .venv\Scripts\python -m pytest
cd ..\frontend; npm test
cd ..\e2e; npm install; npm test      # recorridos completos en un navegador real
```

## Traer los datos de la versión anterior (Node)
```powershell
cd backend
.venv\Scripts\python manage.py importar_legacy ..\datos
```
Importa usuarios (con sus contraseñas de antes), configuración, productos, cobros y reservas, y compara los totales
al centavo. Solo funciona en una instalación vacía. El código de esa versión sigue disponible en la etiqueta `v1-node` de Git.

## Publicar en Render
`render.yaml` define el servicio (Python, disco de 1 GB, un solo proceso). Pasos: Render, New, Blueprint, elegir este
repositorio. El código para crear la primera cuenta desde internet es la variable `CODIGO_INSTALACION`
(Render la genera y se ve en Environment). Un dominio propio se agrega en la variable `ALLOWED_HOSTS`.

## Más documentación
- `MIGRACION.md`: cómo y por qué se pasó de Node a Django y React.
- `docs/api.md`: contrato de la API. El esquema OpenAPI se genera con `python manage.py spectacular`.
- `backend/README.md` y `frontend/README.md`: detalles de cada parte.
