# Plan de migración: Node a Django + React/TypeScript

Meta: mismas funciones y mismas reglas de cobro que la versión actual, escritas en las
tecnologías que mantendrá el dueño del código. No se cambia ninguna regla de negocio
durante la migración: lo nuevo se agrega después.

## Cuándo empezar
Solo cuando el dueño del local haya visto la versión actual y confirmado precios, reglas
de cobro y textos. Migrar antes significa reescribir dos veces.

## Decisiones tomadas
| Tema | Decisión | Motivo |
|---|---|---|
| Estructura | Un repositorio con `backend/` y `frontend/` | Un solo `git push` despliega todo |
| Versión actual | Etiqueta `v1-node` en git; el código sigue en la raíz hasta la etapa 8 | Sirve de referencia y de vuelta atrás, y `npm start` no deja de funcionar |
| Base de datos | SQLite en disco al empezar; PostgreSQL si crece | Mismo costo que hoy, sin servicio extra |
| Transacciones | `ATOMIC_REQUESTS` y modo `IMMEDIATE` de SQLite | Evita descontar stock dos veces |
| API | Django REST Framework + `drf-spectacular` | Genera los tipos de TypeScript solos |
| Panel | React, TypeScript, Vite, TanStack Query, Tailwind, shadcn/ui, Recharts | Lo que ya dominas |
| Web pública | Plantillas de Django | Rápida y visible en Google |
| Entrega | Django sirve el panel ya compilado (WhiteNoise) | Un solo servicio en Render |
| Tareas del servidor | Comandos `manage.py` (respaldo, restauración, importar) | Sin colas ni servicios extra |

## Qué se conserva de la versión actual
- Las 4 pruebas de `test/sistema.test.js`: se reescriben en pytest con los mismos casos y deben dar los mismos números.
- Las reglas de `public/calculo.js`: fracción, mínimo, tolerancia y tarifas especiales que cruzan medianoche.
- El diseño de `public/web.css` y `public/panel.css`.
- Los textos de `lib/config-inicial.js`.
- La lista de rutas de `lib/api.js` como contrato de la API.

## Etapas
Cada etapa termina con algo que se puede probar y con su propio commit.
Tamaño: S = una sesión corta, M = una sesión larga, L = varias sesiones.

### Etapa 0: Preparación (S) — HECHA
- Etiqueta `v1-node` en git (no se movió el código: se moverá a `legacy/` en la etapa 8).
- Contrato de la API en `docs/api.md`, con sus 29 rutas.
- Datos de prueba inventados: `node scripts/generar-datos-prueba.js` crea `datos-prueba/` y `esperado.json` con los totales que debe reproducir el importador de la etapa 6. No se usa la base real para no publicar información del negocio.
- **Listo cuando:** `docs/api.md` cubre todas las rutas y `npm test` sigue pasando. Cumplido.

### Etapa 1: Base de Django (M) — HECHA
- Proyecto en `backend/`, con Python 3.12 o más nuevo y entorno virtual.
- Configuración por variables de entorno: `DATA_DIR`, `CODIGO_INSTALACION`, `TZ=America/La_Paz`, `SECRET_KEY`.
- Modelos: `Config` (JSON por sección), `Producto`, `Movimiento`, `Cuenta`, `Cobro`, `Reserva` y usuario con rol (`admin` o `cajero`).
- Inicio de sesión por cookie, creación de la primera cuenta con el código de instalación y freno de intentos (`django-axes` o propio).
- **Listo cuando:** se puede crear el administrador, entrar y salir desde `curl`, y hay pruebas de permisos. Cumplido: 25 pruebas en `backend/` y recorrido con `curl` verificado. Detalles en `backend/README.md`.

### Etapa 2: Reglas de cobro (M), la etapa más importante — HECHA
- Funciones puras en `backend/oasis/cobro.py`: `minutos_cobrados`, `importe_tiempo`, `precio_vigente`.
- Servicios: abrir, pausar, mover, agregar y quitar productos, cobrar y anular, todo dentro de transacciones.
- Inventario: cada venta o consumo descuenta stock y deja un `Movimiento`; una venta que falla a medias no descuenta nada.
- **Listo cuando:** pytest reproduce todos los casos de la versión actual, incluida la venta fallida a medias y la tarifa que cruza medianoche. Cumplido: 1.047 pruebas en `backend/`.
  - 1.000 de ellas comparan Python con la versión en Node (`scripts/casos-cobro.js` genera los casos).
  - **Diferencia conocida:** en 3 de 600 casos Python cobra 1 centavo más. Son importes que caen justo en medio centavo (por ejemplo 34,965): Node usa decimales binarios y bajaba el centavo; Python usa `Decimal` y sube, que es lo correcto.
  - Las pruebas con dos cajeros a la vez fallan si se quita el modo `IMMEDIATE` de SQLite, así que sí detectan el problema.
  - Las funciones están en `backend/oasis/cobro.py` y `backend/oasis/servicios.py`.

### Etapa 3: API completa (L) — HECHA
- Las ~30 rutas del contrato, con serializadores y permisos por rol.
- Validación de cada sección de configuración (la lógica de `lib/validar-config.js`).
- Fotos por `multipart/form-data`, verificadas con Pillow (tipo real, tamaño, nombre aleatorio).
- Reportes de caja: el cajero solo ve hoy y no ve costos ni ganancia.
- Respaldo descargable y comando `manage.py restaurar`.
- **Listo cuando:** el esquema OpenAPI se genera sin errores y las pruebas de la etapa 1 y 2 pasan por HTTP. Cumplido: 1.121 pruebas, y el esquema se genera con `--validate --fail-on-warn` (`python manage.py spectacular --file esquema.yml`).
  - Las 29 rutas de `docs/api.md` existen en el código, ni una más ni una menos (lo comprueba una prueba).
  - **Cambio respecto al plan:** las fotos siguen viajando como base64 en JSON, igual que en el contrato, y no por `multipart`. Se mantuvo para no cambiar el contrato; Pillow reabre y vuelve a guardar cada imagen (quita la ubicación GPS de la cámara).
  - El respaldo nuevo es de formato 2; el de la versión Node se importa en la etapa 6 (`importar_legacy`).
  - Esta etapa corrigió un fallo que habían dejado las pruebas de la etapa 2: cobrar con la hora que vio el cliente (`hasta`) daba error 500 en Django 6.

### Etapa 4: Web pública con plantillas (M) — HECHA
- La misma portada, servicios, galería, calendario, preguntas, horarios y mapa, leyendo la configuración.
- Animaciones de aparición con el mismo script pequeño; sin React aquí.
- **Listo cuando:** se ve igual que hoy en 1440 y 390 píxeles, y la portada ya llega con el texto en el HTML. Cumplido: 1.129 pruebas; revisada en el navegador a 1440 y 390 píxeles, sin desbordes ni errores en la consola.
  - La portada la arma el servidor (`oasis/views_publico.py` y `oasis/templates/oasis/portada.html`): texto, precios, fotos, preguntas y horarios ya vienen en el HTML. El texto del dueño se escapa, así que no puede inyectar código.
  - El script (`backend/publico/web.js`) quedó en lo que depende del navegador: calendario, «abierto ahora», menú, ampliar fotos y animaciones.
  - Las hojas de estilo, el script y las imágenes se sirven desde la raíz con WhiteNoise (carpeta `backend/publico/`).
  - Los enlaces `#seccion` ya funcionan solos, sin esperar al script.
  - El enlace «Ingreso del personal» apunta a `/panel`, que en Django llega en la etapa 5.

### Etapa 5: Panel en React y TypeScript (L) — HECHA
Orden de pantallas, de la más usada a la menos usada:
1. Entrar y crear primera cuenta.
2. Billar y Piscina (cronómetros con la hora del servidor, cobro, productos).
3. Ventas e Inventario.
4. Reservas.
5. Caja y reportes (gráficos con Recharts).
6. Configuración, Página web y Usuarios (formularios con borrador y "Guardar cambios").

Reglas: tipos generados desde OpenAPI, nada de `any`, un solo cliente de API, errores del servidor mostrados al usuario.
- **Listo cuando:** se hace el recorrido completo (abrir mesa, agregar bebida, cobrar, reservar, ver caja) solo desde el navegador. Cumplido: recorrido hecho en el navegador con datos de prueba (entrar, abrir mesa, agregar gaseosa, cobrar, reservar con adelanto y ver la caja con gráficos), sin errores en la consola.
  - Código en `frontend/`: React 19, TypeScript estricto, Vite, TanStack Query y Recharts. Se compila a `backend/publico/panel/` y Django lo sirve en `/panel`.
  - Los tipos salen del esquema OpenAPI (`npm run tipos`). La configuración, que el esquema describe como diccionario libre, se tipó a mano en `src/api/modelos.ts`.
  - El cobro en vivo del panel se probó contra los mismos 1.000 casos que Python y Node (`npm test`); usa enteros para dar los mismos centavos que el servidor.
  - **Cambio respecto al plan:** no se usó Tailwind ni shadcn. Se conservó la hoja de estilos del panel actual para que se vea igual y no haya que reaprender nada. Sí se usó Recharts, cargado solo al abrir Caja.
  - Pantallas de configuración con borrador: nada se envía hasta pulsar «Guardar cambios».

### Etapa 6: Pasar los datos reales (S) — HECHA
- Comando `manage.py importar_legacy ruta/oasis.db` que lee la base y las fotos de la versión actual.
- Se compara con `esperado.json`: cantidad de filas, total cobrado por día, servicio y forma de pago, ganancia en productos, stock y reservas.
- Las contraseñas se guardan como `sal:scrypt` y Django no las entiende: o se agrega un verificador propio, o cada usuario crea una contraseña nueva.
- **Listo cuando:** los totales de caja de los últimos días coinciden al centavo. Cumplido: `python manage.py importar_legacy ..\datos` importa y compara cantidades, sumas de cobros (total, costo, tiempo, productos), totales por día, stock y saldos de reservas; si algo no coincide, deshace todo.
  - Con los datos de prueba coincidió con `esperado.json` (total 1.460, ganancia 108, porServicio y stock). Con una copia de la base real (1 usuario, sin movimientos) importó bien.
  - **Contraseñas:** se escribió un verificador propio para el formato de Node (`oasis/hashers.py`). Nadie tiene que crear una contraseña nueva. Al primer inicio de sesión cada contraseña pasa al cifrado normal de Django.
  - Los usuarios se guardan en minúsculas, porque Node no distinguía mayúsculas. El original nunca se modifica: se lee una copia.

### Etapa 7: Publicación (M) — PREPARADA, falta tu cuenta de Render
- `render.yaml` nuevo: compilar el panel, `collectstatic`, `gunicorn`, disco en `/var/data`, comprobación de salud.
- Pasar primero a una demostración, luego a producción, y recién entonces conectar el dominio de Cloudflare.
- Respaldo semanal descargado y guardado fuera de Render.
- **Listo cuando:** el dueño usa una jornada completa en paralelo con su método actual sin diferencias.
  - Hecho: `render.yaml` (Python, un proceso, disco en `/var/data`), `build.sh` (instala dependencias y compila el panel; descarga Node si el servidor no lo trae) y ajustes de hosts y CSRF para Render.
  - Falta, y depende de ti: crear el servicio desde Render (Blueprint) con tu cuenta, revisar el primer despliegue y recién después conectar el dominio. El script `build.sh` y el arranque no se pudieron probar en Linux desde aquí.

### Etapa 8: Cierre (S) — HECHA
- Pruebas de punta a punta con Playwright de los 3 recorridos principales.
- Cabeceras de seguridad y registro de errores.
- Retirar `legacy/` solo después de dos semanas sin problemas.
  - Decisión del dueño: el código de Node ya se quitó del repositorio (no hubo carpeta `legacy/`). Sigue en la etiqueta `v1-node` de Git, y se puede ver con `git show v1-node:server.js` o recuperar con `git checkout v1-node`.
  - Hecho: 7 pruebas de punta a punta con Playwright (`e2e/`): primer día del dueño, cajero con sus restricciones, y reserva más edición de la web pública. Corren contra una base temporal. Encontraron un fallo real: «Salir» no volvía a la pantalla de entrada. Está corregido.
  - Hecho: cabeceras de seguridad (política CSP sin scripts en línea, `X-Frame-Options`, `nosniff`, `Referrer-Policy`) con pruebas. Cada recorrido falla si el navegador registra una violación de la política.
  - Sin hacer a propósito: HSTS y la redirección forzada a HTTPS, hasta tener el dominio definitivo.

## Riesgos y cómo se cubren
| Riesgo | Cobertura |
|---|---|
| Un cálculo de cobro cambia sin querer | Etapa 2 con los mismos casos de prueba que hoy |
| Se pierden datos al migrar | Etapa 6 compara totales; la versión actual sigue disponible |
| Dos cajeros descuentan el mismo stock | Transacciones inmediatas y pruebas con dos peticiones a la vez |
| El panel queda lento en la computadora del local | Medir en la etapa 5; la computadora solo abre el navegador |
| Se alarga y el dueño se queda sin sistema | La versión actual sigue funcionando todo el tiempo |

## Qué queda fuera de esta migración
Nuevas funciones (impresión de tickets, reportes por correo, pago por QR). Se agregan
después, sobre la base nueva.
