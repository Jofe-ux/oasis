# Oasis: web y sistema de control

## Encender
Requiere Node.js 24 o más nuevo. En esta carpeta:

    npm start

- Web: http://localhost:3000
- Panel: http://localhost:3000/panel

La primera vez, el panel pide crear la cuenta del dueño.

## Primeros pasos en el panel
1. Configuración → Billar: agregar las mesas, su precio y cómo se cobra el tiempo.
2. Configuración → Piscina, Eventos y Pagos.
3. Inventario: cargar bebidas y comidas con su stock.
4. Página web: logo, fotos, horarios y preguntas frecuentes.
5. Usuarios: crear una cuenta de cajero para quien atiende.

## Datos y respaldo
Todo se guarda en la carpeta `datos/` (no se sube a GitHub). En el panel,
Usuarios > Descargar respaldo baja un archivo con todo. Para recuperarlo, con el
sistema apagado y sin carpeta `datos/`:

    node restaurar.js oasis-AAAA-MM-DD.respaldo.json

## Publicar en Render
1. Entrar a https://render.com con la cuenta de GitHub.
2. New > Blueprint y elegir el repositorio `oasis`. Render lee `render.yaml`.
3. Confirmar el plan (starter con disco de 1 GB, de pago) y desplegar.
4. En el servicio, Environment, copiar el valor de `CODIGO_INSTALACION`.
5. Abrir `https://<tu-servicio>.onrender.com/panel` y crear la cuenta del dueño con ese código.

Los datos de tu computadora no se suben solos: en Render se empieza de cero.

## Dominio (más adelante)
En Render: Settings > Custom Domains > agregar el dominio. En Cloudflare, crear el
registro CNAME que Render indique, en modo "DNS only" hasta que Render lo verifique.

## Guardar mejoras
    git add -A
    git commit -m "Describe el cambio"
    git push

Cada `git push` a `main` vuelve a desplegar en Render. Conviene hacerlo cuando el
local esté cerrado.

## Pruebas
    npm test
