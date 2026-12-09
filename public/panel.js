// Panel: inicio de sesión, operación diaria (billar, piscina, ventas, inventario, reservas, caja).
const P = (function () {
  const app = document.getElementById('app');
  const dialogo = document.getElementById('dialogo');
  const P = { yo: null, estado: null, vista: 'billar', vistas: {}, acciones: {}, formularios: {}, carrito: new Map() };

  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bs = n => 'Bs ' + (Number.isInteger(n) ? n : Number(n).toFixed(2));
  const fecha = f => f.split('-').reverse().join('/');
  const hora = ms => new Date(ms).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
  const reloj = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return [s / 3600, s / 60 % 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':'); };
  const boton = (accion, id, texto, clase = 'sec') => `<button type="button" class="btn ${clase}" data-accion="${accion}" data-id="${id}">${texto}</button>`;
  const tabla = (cab, filas, vacio) => filas.length
    ? `<div class="tabla"><table><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div>`
    : `<p class="vacio">${vacio}</p>`;
  const opciones = (lista, elegido) => lista.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(elegido) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const metodos = () => `<label>Forma de pago<select name="metodo">${opciones(P.estado.config.metodosPago.map(m => [m, m]))}</select></label>`;
  const admin = () => P.yo.rol === 'admin';
  const ahora = () => Date.now() + P.desfase;   // reloj del servidor

  function avisar(texto, mal) {
    const d = document.getElementById('aviso');
    d.innerHTML = `<div class="${mal ? 'mal' : ''}">${esc(texto)}</div>`;
    clearTimeout(avisar.t);
    avisar.t = setTimeout(() => d.innerHTML = '', mal ? 6000 : 2500);
  }

  async function api(ruta, cuerpo) {
    let r, datos;
    try {
      r = await fetch('/api/' + ruta, cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : undefined);
      datos = await r.json();
    } catch { throw new Error('No hay conexión con el servidor.'); }
    if (r.status === 401 && ruta !== 'entrar') { P.yo = null; dialogo.close(); pantallaEntrar(false); }
    if (!r.ok) throw new Error(datos.error);
    return datos;
  }

  // Envía un cambio, recarga los datos y redibuja. Devuelve false si falló.
  async function hacer(ruta, cuerpo, mensaje) {
    try {
      await api(ruta, cuerpo);
      await cargar();
      await dibujar();
      if (mensaje) avisar(mensaje);
      return true;
    } catch (e) {
      avisar(e.message, true);
      if (P.yo) { await cargar(); await dibujar(); }
      return false;
    }
  }

  async function cargar() {
    P.estado = await api('estado');
    P.desfase = P.estado.ahora - Date.now();
  }

  function preguntar(titulo, cuerpo, aceptar, alAceptar) {
    dialogo.innerHTML = `<form method="dialog"><h2>${titulo}</h2>${cuerpo}<div class="botones">
      <button class="btn" value="ok">${aceptar}</button><button class="btn sec" value="no" formnovalidate>Volver</button></div></form>`;
    const form = dialogo.querySelector('form');
    form.onsubmit = e => {
      e.preventDefault();
      const ok = e.submitter?.value === 'ok';
      dialogo.close();
      if (ok) alAceptar(Object.fromEntries(new FormData(form)));
    };
    dialogo.showModal();
  }

  function importes(c) {
    const ms = Calculo.transcurrido(c, ahora());
    const tiempo = Calculo.importeTiempo(ms, c.precio, c.regla, c.multiplicador);
    const consumo = c.consumos.reduce((t, i) => t + i.precio * i.cantidad, 0);
    return { ms, tiempo, total: Calculo.red(tiempo + consumo) };
  }

  function tarjetaCuenta(c, titulo) {
    const i = importes(c);
    const consumos = c.consumos.map((x, n) => `<li><span>${x.cantidad} × ${esc(x.nombre)}</span><span>${bs(x.precio * x.cantidad)}
      <button data-accion="quitar" data-id="${c.id}:${n}" aria-label="Quitar ${esc(x.nombre)}">×</button></span></li>`).join('');
    return `<article class="mesa ${c.desde ? 'ocupada' : 'pausada'}" data-cuenta="${c.id}">
      <h3>${esc(titulo)} <span class="etiqueta">${c.desde ? 'Desde ' + hora(c.inicio) : 'En pausa'}</span></h3>
      <p class="reloj">${reloj(i.ms)}</p><p class="monto">${bs(i.total)}</p>
      ${consumos ? `<ul class="consumos">${consumos}</ul>` : ''}
      <div class="botones">${boton('cobrar', c.id, 'Cobrar', '')}${boton('pausar', c.id, c.desde ? 'Pausar' : 'Seguir')}
      ${boton('consumo', c.id, '+ Producto')}${c.tipo === 'billar' ? boton('mover', c.id, 'Cambiar') : ''}${boton('anular', c.id, 'Anular', 'mal')}</div></article>`;
  }

  P.vistas.billar = () => {
    const { config, cuentas } = P.estado;
    if (!config.billar.mesas.length) return `<h1>Billar</h1><div class="caja"><p>Todavía no hay mesas registradas.</p>
      ${admin() ? boton('irMesas', '', 'Agregar mesas', '') : '<p class="nota">Pide al administrador que las registre.</p>'}</div>`;
    const tarjetas = config.billar.mesas.map(m => {
      const c = cuentas.find(x => x.mesa === m.id);
      if (c) return tarjetaCuenta(c, m.nombre);
      const precio = Calculo.precioVigente(m.precio, config.billar.especiales, new Date(ahora()));
      return `<article class="mesa"><h3>${esc(m.nombre)} <span class="etiqueta">Libre</span></h3><p class="reloj">00:00:00</p>
        <p class="monto">${bs(precio)} <small>la hora</small></p><div class="botones">${boton('abrir', m.id, 'Iniciar', '')}</div></article>`;
    }).join('');
    const ocupadas = cuentas.filter(c => c.tipo === 'billar').length;
    return `<h1>Billar</h1><p class="nota">${ocupadas} de ${config.billar.mesas.length} mesas ocupadas</p><div class="rejilla">${tarjetas}</div>`;
  };

  P.vistas.piscina = () => {
    const { config, cuentas, alquilada } = P.estado;
    const entrada = alquilada
      ? `<p class="aviso-caja">Hoy la piscina está alquilada por ${esc(alquilada)}. No se venden horas sueltas.</p>`
      : `<form class="caja" data-form="piscina"><div class="campos">
          <label>Nombre<input name="nombre" required maxlength="40"></label>
          <label>Personas<input name="personas" type="number" min="1" max="500" value="1" required></label></div>
          <button class="btn">Iniciar tiempo</button> <span class="nota">${bs(config.piscina.precio)} la hora por ${config.piscina.modo}</span></form>`;
    const lista = cuentas.filter(c => c.tipo === 'piscina');
    return `<h1>Piscina</h1>${entrada}<div class="rejilla">${lista.map(c => tarjetaCuenta(c, `${c.nombre} (${c.personas})`)).join('')}</div>
      ${lista.length ? '' : '<p class="vacio">No hay nadie en la piscina.</p>'}`;
  };

  P.vistas.ventas = () => {
    const productos = P.estado.productos.filter(p => p.activo);
    const items = [...P.carrito].map(([id, n]) => ({ p: productos.find(x => x.id === id), n })).filter(x => x.p);
    const total = Calculo.red(items.reduce((t, x) => t + x.p.precio * x.n, 0));
    return `<h1>Ventas</h1><div class="venta"><div class="productos">${productos.map(p => `
      <button class="producto" data-accion="sumar" data-id="${p.id}" ${p.stock - (P.carrito.get(p.id) || 0) <= 0 ? 'disabled' : ''}>
      <small>${esc(p.categoria)}</small><b>${esc(p.nombre)}</b><span>${bs(p.precio)}</span><small>Quedan ${p.stock}</small></button>`).join('')
      || '<p class="vacio">No hay productos. Se cargan en Inventario.</p>'}</div>
      <div class="caja"><h2>Venta actual</h2>
      <ul class="consumos">${items.map(x => `<li><span>${x.n} × ${esc(x.p.nombre)}</span><span>${bs(x.p.precio * x.n)}
        <button data-accion="restar" data-id="${x.p.id}" aria-label="Restar ${esc(x.p.nombre)}">−</button></span></li>`).join('') || '<li>Toca un producto para agregarlo.</li>'}</ul>
      <p class="grande">Total ${bs(total)}</p>
      <form data-form="venta">${metodos()}<p></p><button class="btn" ${items.length ? '' : 'disabled'}>Cobrar venta</button></form></div></div>`;
  };

  P.vistas.inventario = async () => {
    const productos = P.estado.productos;
    const bajos = productos.filter(p => p.activo && p.stock <= p.minimo);
    const filas = productos.map(p => `<tr><td>${esc(p.nombre)} ${p.activo ? '' : '<span class="etiqueta">Oculto</span>'}</td><td>${esc(p.categoria)}</td>
      <td class="num">${bs(p.precio)}</td><td class="num">${admin() ? bs(p.costo) : '—'}</td>
      <td class="num">${p.stock <= p.minimo && p.activo ? `<span class="etiqueta alerta">${p.stock} · reponer</span>` : p.stock}</td>
      <td>${admin() ? `<div class="botones">${boton('stock', p.id, 'Stock', 'sec chico')}${boton('editarProducto', p.id, 'Editar', 'sec chico')}</div>` : ''}</td></tr>`);
    let historial = '';
    if (admin()) {
      const m = await api('movimientos');
      historial = `<div class="caja"><h2>Últimos movimientos</h2>${tabla(['Cuándo', 'Producto', 'Cantidad', 'Motivo', 'Usuario'],
        m.map(x => `<tr><td>${new Date(x.cuando).toLocaleString('es-BO')}</td><td>${esc(x.producto)}</td><td>${x.cantidad > 0 ? '+' : ''}${x.cantidad}</td><td>${esc(x.motivo)}</td><td>${esc(x.usuario)}</td></tr>`), 'Sin movimientos.')}</div>`;
    }
    return `<h1>Inventario</h1>${bajos.length ? `<p class="aviso-caja">Por reponer: ${bajos.map(p => esc(p.nombre)).join(', ')}</p>` : ''}
      ${admin() ? `<p>${boton('editarProducto', '', 'Nuevo producto', '')}</p>` : ''}
      <div class="caja">${tabla(['Producto', 'Categoría', 'Precio', 'Costo', 'Stock', ''], filas, 'Todavía no hay productos.')}</div>${historial}`;
  };

  P.vistas.reservas = () => {
    const { config, reservas, hoy } = P.estado;
    const filas = reservas.map(r => {
      const saldo = Calculo.red(r.total - r.pagado);
      return `<tr><td>${fecha(r.fecha)}</td><td>${esc(r.cliente)}<br><small>${esc(r.telefono)}</small></td><td>${esc(r.paquete)}${r.nota ? `<br><small>${esc(r.nota)}</small>` : ''}</td>
        <td class="num">${bs(r.total)}</td><td class="num">${saldo ? bs(saldo) : 'Pagado'}</td>
        <td><div class="botones">${saldo ? boton('pagarReserva', r.id, 'Cobrar', 'chico') : ''}${admin() ? boton('anularReserva', r.id, 'Anular', 'mal chico') : ''}</div></td></tr>`;
    });
    return `<h1>Reservas de eventos</h1>
      <form class="caja" data-form="reserva"><div class="campos">
        <label>Fecha<input name="fecha" type="date" min="${hoy}" required></label>
        <label>Paquete<select name="paquete" id="paquete">${opciones(config.paquetes.map(p => [p.nombre, p.nombre]))}</select></label>
        <label>Cliente<input name="cliente" required maxlength="60"></label>
        <label>Teléfono<input name="telefono" type="tel" maxlength="20"></label>
        <label>Precio total (Bs)<input name="total" id="total-reserva" type="number" min="0" step="0.01" value="${config.paquetes[0]?.precio || 0}" required></label>
        <label>Adelanto (Bs)<input name="adelanto" type="number" min="0" step="0.01" value="0"></label>
        ${metodos()}
        <label>Nota<input name="nota" maxlength="200"></label></div>
        <button class="btn">Guardar reserva</button></form>
      <div class="caja">${tabla(['Fecha', 'Cliente', 'Paquete', 'Total', 'Saldo', ''], filas, 'No hay reservas pendientes.')}</div>`;
  };

  P.rango = { desde: '', hasta: '' };
  P.vistas.caja = async () => {
    const desde = P.rango.desde || P.estado.hoy, hasta = P.rango.hasta || P.estado.hoy;
    const cobros = await api(`reporte?desde=${desde}&hasta=${hasta}`);
    const suma = (l, campo = 'total') => Calculo.red(l.reduce((t, c) => t + (c[campo] || 0), 0));
    const agrupar = clave => [...new Set(cobros.map(c => c[clave]))].map(k => [k, suma(cobros.filter(c => c[clave] === k))]);
    const barras = datos => { const max = Math.max(...datos.map(d => d[1]), 1); return `<div class="barras">${datos.map(([k, v]) => `<div><span>${esc(k)}</span><span><i style="width:${v / max * 100}%"></i></span><span>${bs(v)}</span></div>`).join('') || '<p class="vacio">Sin datos.</p>'}</div>`; };
    return `<h1>Caja y reportes</h1>
      ${admin() ? `<form class="caja" data-form="rango"><div class="campos"><label>Desde<input type="date" name="desde" value="${desde}"></label><label>Hasta<input type="date" name="hasta" value="${hasta}"></label></div><button class="btn">Ver</button></form>` : '<p class="nota">Cobros de hoy.</p>'}
      <div class="totales"><div>Total cobrado<strong>${bs(suma(cobros))}</strong></div><div>Por tiempo<strong>${bs(suma(cobros, 'tiempo'))}</strong></div>
        <div>Por productos<strong>${bs(suma(cobros, 'productos'))}</strong></div>
        ${admin() ? `<div>Ganancia en productos<strong>${bs(Calculo.red(suma(cobros, 'productos') - suma(cobros, 'costo')))}</strong></div>` : ''}</div>
      <div class="caja"><h2>Por servicio</h2>${barras(agrupar('servicio'))}</div>
      <div class="caja"><h2>Por forma de pago</h2>${barras(agrupar('metodo'))}</div>
      <div class="caja">${tabla(['Fecha y hora', 'Servicio', 'Detalle', 'Pago', 'Usuario', 'Total'],
        cobros.map(c => `<tr><td>${fecha(c.dia)} ${hora(c.cuando)}</td><td>${c.servicio}</td><td>${esc(c.detalle)}</td><td>${esc(c.metodo)}</td><td>${esc(c.usuario)}</td><td class="num">${bs(c.total)}</td></tr>`), 'Sin cobros en estas fechas.')}</div>`;
  };

  const cuentaDe = id => P.estado.cuentas.find(c => c.id === Number(id));
  Object.assign(P.acciones, {
    abrir: id => hacer('billar/abrir', { mesa: id }),
    pausar: id => hacer('cuenta/pausar', { id }),
    quitar: v => { const [id, indice] = v.split(':'); hacer('cuenta/quitar-consumo', { id, indice }); },
    cobrar: id => {
      const c = cuentaDe(id), i = importes(c), hasta = ahora();
      preguntar(`Cobrar ${esc(c.nombre)}`, `<dl><dt>Tiempo jugado</dt><dd>${reloj(i.ms)}</dd><dt>Tiempo (${bs(c.precio)} la hora)</dt><dd>${bs(i.tiempo)}</dd>
        ${c.consumos.map(x => `<dt>${x.cantidad} × ${esc(x.nombre)}</dt><dd>${bs(x.precio * x.cantidad)}</dd>`).join('')}
        <dt class="grande">Total</dt><dd class="grande">${bs(i.total)}</dd></dl>${metodos()}`, 'Confirmar cobro',
      d => hacer('cuenta/cobrar', { id, hasta, metodo: d.metodo }, 'Cobro registrado'));
    },
    consumo: id => {
      const lista = P.estado.productos.filter(p => p.activo && p.stock > 0);
      if (!lista.length) return avisar('No hay productos con stock. Cárgalos en Inventario.', true);
      preguntar('Agregar producto', `<label>Producto<select name="producto">${opciones(lista.map(p => [p.id, `${p.nombre} · ${bs(p.precio)} (quedan ${p.stock})`]))}</select></label>
        <label>Cantidad<input name="cantidad" type="number" min="1" value="1" required></label>`, 'Agregar', d => hacer('cuenta/consumo', { id, ...d }));
    },
    mover: id => {
      const libres = P.estado.config.billar.mesas.filter(m => !P.estado.cuentas.some(c => c.mesa === m.id));
      if (!libres.length) return avisar('No hay mesas libres.', true);
      preguntar('Cambiar de mesa', `<label>Pasar a<select name="mesa">${opciones(libres.map(m => [m.id, m.nombre]))}</select></label>
        <p class="nota">Se mantiene la tarifa con la que empezó.</p>`, 'Cambiar', d => hacer('cuenta/mover', { id, mesa: d.mesa }));
    },
    anular: id => preguntar('Anular cuenta', '<p>No se cobra nada y los productos vuelven al inventario.</p>', 'Anular', () => hacer('cuenta/anular', { id }, 'Cuenta anulada')),

    sumar: id => { P.carrito.set(Number(id), (P.carrito.get(Number(id)) || 0) + 1); dibujar(); },
    restar: id => { const n = P.carrito.get(Number(id)) - 1; n > 0 ? P.carrito.set(Number(id), n) : P.carrito.delete(Number(id)); dibujar(); },

    editarProducto: id => {
      const p = P.estado.productos.find(x => x.id === Number(id)) || { nombre: '', categoria: 'Bebidas', precio: '', costo: 0, minimo: 5, activo: 1 };
      const campo = (n, t, tipo = 'number', valor = p[n]) => `<label>${t}<input name="${n}" type="${tipo}" ${tipo === 'number' ? `min="0" step="${n === 'minimo' || n === 'stock' ? 1 : 0.01}"` : 'maxlength="60"'} value="${esc(valor)}" required></label>`;
      preguntar(id ? 'Editar producto' : 'Nuevo producto', `${campo('nombre', 'Nombre', 'text')}${campo('categoria', 'Categoría (Bebidas, Comidas…)', 'text')}
        ${campo('precio', 'Precio de venta (Bs)')}${campo('costo', 'Costo de compra (Bs)')}${id ? '' : campo('stock', 'Stock inicial', 'number', 0)}
        ${campo('minimo', 'Avisar cuando queden')}<label class="linea"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> A la venta</label>`,
      'Guardar', d => hacer('productos', { ...d, id: id || undefined, activo: !!d.activo }, 'Producto guardado'));
    },
    stock: id => preguntar('Ajustar stock', `<label>Cantidad<input name="cantidad" type="number" step="1" required><small>Positiva si compraste, negativa si se perdió o venció.</small></label>
      <label>Motivo<input name="motivo" maxlength="80" placeholder="Compra"></label>`, 'Guardar', d => hacer('productos/stock', { id, ...d }, 'Stock actualizado')),

    pagarReserva: id => {
      const r = P.estado.reservas.find(x => x.id === Number(id)), saldo = Calculo.red(r.total - r.pagado);
      preguntar(`Cobrar a ${esc(r.cliente)}`, `<label>Monto (saldo ${bs(saldo)})<input name="monto" type="number" min="0.01" max="${saldo}" step="0.01" value="${saldo}" required></label>${metodos()}`,
        'Confirmar cobro', d => hacer('reservas/pagar', { id, ...d }, 'Pago registrado'));
    },
    anularReserva: id => preguntar('Anular reserva', '<p>La fecha queda libre. Lo ya cobrado sigue registrado en caja.</p>', 'Anular reserva', () => hacer('reservas/anular', { id }, 'Reserva anulada')),
    salir: async () => { await api('salir', {}); P.yo = null; pantallaEntrar(false); }
  });

  Object.assign(P.formularios, {
    piscina: d => hacer('piscina/abrir', d),
    venta: async d => {
      const items = [...P.carrito].map(([producto, cantidad]) => ({ producto, cantidad }));
      const copia = new Map(P.carrito);
      P.carrito.clear();
      if (!await hacer('ventas', { items, ...d }, 'Venta registrada')) { P.carrito = copia; dibujar(); }
    },
    reserva: async (d, form) => { if (await hacer('reservas', d, 'Reserva guardada')) form.reset(); },
    rango: d => { P.rango = d; dibujar(); }
  });

  const MENU = [['billar', 'Billar'], ['piscina', 'Piscina'], ['ventas', 'Ventas'], ['inventario', 'Inventario'], ['reservas', 'Reservas'], ['caja', 'Caja'],
    ['negocio', 'Configuración', true], ['web', 'Página web', true], ['usuarios', 'Usuarios', true]];

  function armazon() {
    app.innerHTML = `<div class="panel"><aside><strong>${esc(P.estado.config.negocio.nombre)}</strong>
      ${MENU.filter(m => !m[2] || admin()).map(m => `<button data-vista="${m[0]}">${m[1]}</button>`).join('')}
      <div class="abajo"><a href="/" target="_blank">Ver la web</a><button data-accion="salir">Salir (${esc(P.yo.nombre)})</button></div></aside><main></main></div>`;
  }

  let turno = 0;
  async function dibujar() {
    const main = app.querySelector('main');
    if (!main || !P.yo) return;
    const mio = ++turno;
    let html;
    try { html = await P.vistas[P.vista](); } catch (e) { return avisar(e.message, true); }
    if (mio !== turno) return;
    main.innerHTML = html;
    app.querySelectorAll('[data-vista]').forEach(b => b.toggleAttribute('aria-current', b.dataset.vista === P.vista));
  }

  async function ir(vista) {
    P.vista = vista;
    P.borrador = null;
    try { await cargar(); } catch (e) { return avisar(e.message, true); }
    await dibujar();
  }

  function pantallaEntrar(primera, pideCodigo) {
    app.innerHTML = `<div class="entrar"><form id="acceso"><h1>${primera ? 'Crea la cuenta del dueño' : 'Ingresar al panel'}</h1>
      ${primera ? '<label>Tu nombre<input name="nombre" required maxlength="60"></label>' : ''}
      <label>Usuario<input name="usuario" required autocomplete="username"></label>
      ${primera && pideCodigo ? '<label>Código de instalación<input name="codigo" required autocomplete="off"><small>Está en el servidor, en la variable CODIGO_INSTALACION.</small></label>' : ''}
      <label>Contraseña${primera ? ' (mínimo 8)' : ''}<input name="clave" type="password" required ${primera ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'}></label>
      <p class="error" role="alert"></p><button class="btn">${primera ? 'Crear cuenta' : 'Entrar'}</button><a href="/">Volver a la web</a></form></div>`;
    const form = document.getElementById('acceso');
    form.onsubmit = async e => {
      e.preventDefault();
      try {
        const r = await api(primera ? 'primer-usuario' : 'entrar', Object.fromEntries(new FormData(form)));
        await entrar(r.usuario);
      } catch (error) { form.querySelector('.error').textContent = error.message; }
    };
  }

  async function entrar(usuario) {
    P.yo = usuario;
    P.vista = 'billar';
    await cargar();
    armazon();
    await dibujar();
  }

  app.addEventListener('click', e => {
    const v = e.target.closest('[data-vista]');
    if (v) return ir(v.dataset.vista);
    const a = e.target.closest('[data-accion]');
    if (a) P.acciones[a.dataset.accion](a.dataset.id, a);
  });
  app.addEventListener('submit', e => {
    const nombre = e.target.dataset.form;
    if (!nombre) return;
    e.preventDefault();
    P.formularios[nombre](Object.fromEntries(new FormData(e.target)), e.target);
  });
  app.addEventListener('change', e => {
    if (e.target.id === 'paquete') document.getElementById('total-reserva').value = P.estado.config.paquetes.find(p => p.nombre === e.target.value).precio;
  });

  setInterval(() => {
    app.querySelectorAll('[data-cuenta]').forEach(card => {
      const c = cuentaDe(card.dataset.cuenta);
      if (!c) return;
      const i = importes(c);
      card.querySelector('.reloj').textContent = reloj(i.ms);
      card.querySelector('.monto').textContent = bs(i.total);
    });
  }, 1000);
  // Refresca por si se usa el panel desde otro equipo. No toca pantallas con formularios.
  setInterval(() => {
    if (P.yo && !dialogo.open && P.vista === 'billar') cargar().then(dibujar).catch(() => {});
  }, 20000);

  addEventListener('DOMContentLoaded', async () => {
    try {
      const r = await api('yo');
      if (r.usuario) await entrar(r.usuario);
      else pantallaEntrar(r.sinUsuarios, r.pideCodigo);
    } catch (e) { avisar(e.message, true); }
  });

  return Object.assign(P, { app, esc, bs, boton, tabla, opciones, api, hacer, avisar, preguntar, dibujar, ir, armazon, admin });
})();
