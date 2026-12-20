# Contrato de la API

Es la referencia de la API de Django (la misma que tenía la versión en Node, etiqueta `v1-node`). El esquema OpenAPI sale de `python manage.py spectacular`. Una prueba comprueba que las rutas del código son exactamente las de este documento.

## Reglas generales
- Todas las rutas empiezan con `/api/`.
- Los POST llevan `Content-Type: application/json`; si no, responden 415.
- Sesión: cookie `oasis` (HttpOnly, SameSite=Strict, 12 horas, `Secure` detrás de HTTPS).
- Errores: `{ "error": "texto en español" }` con estado 400, 401 (sin sesión), 403 (sin permiso), 409 (conflicto, hay que actualizar la pantalla), 413, 415 o 429.
- Tiempos: milisegundos desde 1970 (`Date.now()`). Días: texto `AAAA-MM-DD` en hora de Bolivia (`America/La_Paz`).
- Dinero: número con hasta 2 decimales, redondeado a centavos.
- Roles: `cajero` puede hacer lo de cajero; `admin` puede todo lo de cajero y además lo marcado como admin.

## Objetos
**Usuario:** `{ id, usuario, nombre, rol: "admin" | "cajero" }`

**Cuenta** (mesa de billar o ingreso a la piscina abierto):
`{ id, tipo: "billar" | "piscina", mesa: número | null, nombre, personas, precio, multiplicador, regla: { bloque, minimo, tolerancia }, inicio, desde: número | null, acumulado, consumos: [Línea] }`
- `desde` es `null` mientras está en pausa; `acumulado` son los milisegundos ya jugados antes de la pausa.
- `precio` y `regla` quedan fijados al abrir la cuenta.
- `multiplicador` = personas en piscina por persona, 1 en los demás casos.

**Línea** (producto vendido o consumido): `{ producto: id, nombre, precio, costo, cantidad }`. El precio y el costo son los del momento.

**Producto:** `{ id, nombre, categoria, precio, costo, stock, minimo, activo: boolean }`

**Reserva:** `{ id, fecha, paquete, bloquea_piscina: boolean, cliente, telefono, total, pagado, nota }`

**Cobro:** `{ id, cuando, dia, servicio: "Billar" | "Piscina" | "Venta" | "Eventos", detalle, tiempo, productos, total, costo, metodo, usuario }`
- El cajero no recibe el campo `costo`.

**Configuración:** secciones `negocio`, `apariencia`, `nosotros`, `servicios`, `galeria`, `horarios`, `preguntas`, `billar`, `piscina`, `paquetes`, `metodosPago`, `mostrarPrecios`. Valores iniciales en `backend/oasis/config_inicial.py`, reglas de validación en `backend/oasis/validar_config.py`.

## Rutas

### Públicas
**GET `/api/publico`** → configuración sin `metodosPago`, con `billar.mesas` reducido a `[{nombre, precio}]`, más `ocupadas: [fechas]` (reservas desde hoy) y `hoy`.

**GET `/api/yo`** → `{ usuario | null, sinUsuarios: boolean, pideCodigo: boolean }`

**POST `/api/primer-usuario`** `{ usuario, nombre, clave, codigo? }` → `{ usuario }` y cookie.
- Solo si no existe ningún usuario (si no, 403).
- Fuera de la propia computadora exige `codigo` igual a `CODIGO_INSTALACION` (12 caracteres o más); máximo 10 fallos por minuto.
- Usuario: 3 a 30 letras, números, `.`, `_` o `-`. Contraseña: 8 a 100 caracteres.

**POST `/api/entrar`** `{ usuario, clave }` → `{ usuario }` y cookie. 401 si falla. Máximo 5 fallos por minuto por equipo y usuario, y 20 por usuario.

**POST `/api/salir`** → `{}` y borra la cookie.

### Cajero
**GET `/api/estado`** → `{ ahora, hoy, config, cuentas: [Cuenta], productos: [Producto], reservas: [Reserva], alquilada: cliente | null }`
- `reservas`: las de hoy en adelante y las que aún tienen saldo.
- `alquilada`: cliente que tiene hoy una reserva que bloquea la piscina.

**POST `/api/billar/abrir`** `{ mesa }` → `{}`. 409 si la mesa está ocupada. El precio es la tarifa especial vigente a esa hora o el de la mesa.

**POST `/api/piscina/abrir`** `{ nombre, personas }` → `{}`. 409 si hoy la piscina está alquilada. `multiplicador` = personas si el modo es `persona`.

**POST `/api/cuenta/pausar`** `{ id }` → `{}`. Alterna pausa y reanudación.

**POST `/api/cuenta/mover`** `{ id, mesa }` → `{}`. Solo billar y a una mesa libre; conserva la tarifa.

**POST `/api/cuenta/consumo`** `{ id, producto, cantidad }` → `{}`. Descuenta stock; 400 si no alcanza.

**POST `/api/cuenta/quitar-consumo`** `{ id, indice }` → `{}`. Devuelve el stock.

**POST `/api/cuenta/cobrar`** `{ id, metodo, hasta }` → `{}`
- `hasta`: momento en que se mostró el total al cliente; se acepta hasta 5 minutos antes, si no se usa la hora actual.
- Crea un Cobro (servicio Billar o Piscina) y borra la cuenta.

**POST `/api/cuenta/anular`** `{ id }` → `{}`. Devuelve el stock. El cajero solo puede si pasaron 5 minutos o menos de tiempo jugado; después, 403.

**POST `/api/ventas`** `{ items: [{producto, cantidad}], metodo }` → `{}`. Todo o nada: si una línea falla, no se descuenta nada.

**POST `/api/reservas`** `{ fecha, paquete, cliente, telefono, total, adelanto, nota, metodo }` → `{}`
- Fecha desde hoy, una reserva por día (409 si ya existe).
- Si el paquete bloquea la piscina y es hoy, 409 mientras haya gente en la piscina.
- Si hay adelanto, crea un Cobro de servicio Eventos.

**POST `/api/reservas/pagar`** `{ id, monto, metodo }` → `{}`. El monto no puede superar el saldo.

**GET `/api/reporte?desde=&hasta=`** → `[Cobro]`, del más nuevo al más viejo. El cajero siempre recibe solo hoy y sin `costo`.

### Administrador
**POST `/api/productos`** `{ id?, nombre, categoria, precio, costo, minimo, activo, stock? }` → `{}`. Sin `id` crea el producto (con `stock` inicial); con `id` lo edita.

**POST `/api/productos/stock`** `{ id, cantidad, motivo }` → `{}`. Cantidad positiva o negativa; no puede dejar el stock bajo cero.

**GET `/api/movimientos`** → últimos 100 `{ id, producto_id, producto, cantidad, motivo, usuario, cuando }`.

**POST `/api/reservas/anular`** `{ id }` → `{}`. Lo ya cobrado queda en caja.

**POST `/api/config`** `{ seccion, valor }` → `{}`. Guarda una sección validada. En `billar`, no se pueden repetir mesas ni quitar una mesa ocupada (409).

**POST `/api/foto`** `{ datos: "data:image/(jpeg|png|webp);base64,..." }` → `{ url: "/fotos/xxxx.ext" }`. Máximo 4 MB, se verifica el tipo real del archivo.

**GET `/api/respaldo`** → descarga `oasis-AAAA-MM-DD.respaldo.json` con `{ oasis: 2, creado, datos: [...], fotos: { nombre: base64 } }`. Se restaura con `python manage.py restaurar` en una instalación vacía.

**GET `/api/usuarios`** → `[Usuario]`

**POST `/api/usuarios`** `{ usuario, nombre, rol, clave }` → `{}`

**POST `/api/usuarios/clave`** `{ id, clave }` → `{}`. Cierra las sesiones de ese usuario.

**POST `/api/usuarios/borrar`** `{ id }` → `{}`. No se puede borrar la propia cuenta.

## Otras rutas del servidor (no son API)
- `/` (web pública) y `/panel` (panel de React): páginas.
- `/fotos/<archivo>`: fotos subidas, caché larga.
- `/img/...`, `/web.js`, `/web.css`, `/panel/assets/...`: archivos estáticos.
