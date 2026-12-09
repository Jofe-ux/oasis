// Pantallas del administrador: precios y reglas de cobro, contenido de la web y usuarios.
(function () {
  const { app, esc, boton, tabla, opciones, api, hacer, avisar, preguntar, dibujar, armazon } = P;
  const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const pestanas = { negocio: 'billar', web: 'datos' };

  // Copia editable de la configuración; se descarta al cambiar de pantalla.
  const borrador = () => (P.borrador ||= structuredClone(P.estado.config));

  const leerRuta = (obj, ruta) => ruta.split('.').reduce((o, k) => o?.[k], obj);
  function ponerRuta(obj, ruta, valor) {
    const partes = ruta.split('.'), ultima = partes.pop();
    partes.reduce((o, k) => o[k], obj)[ultima] = valor;
  }

  const campo = (ruta, texto, tipo = 'text', extra = '', ayuda = '') =>
    `<label>${texto}<input type="${tipo}" data-ruta="${ruta}" value="${esc(leerRuta(borrador(), ruta))}" ${extra}>${ayuda ? `<small>${ayuda}</small>` : ''}</label>`;
  const num = (ruta, texto, ayuda, paso = '0.01') => campo(ruta, texto, 'number', `min="0" step="${paso}"`, ayuda);
  const area = (ruta, texto) => `<label class="ancho">${texto}<textarea data-ruta="${ruta}">${esc(leerRuta(borrador(), ruta))}</textarea></label>`;
  const check = (ruta, texto) => `<label class="linea"><input type="checkbox" data-ruta="${ruta}" ${leerRuta(borrador(), ruta) ? 'checked' : ''}> ${texto}</label>`;
  const select = (ruta, texto, lista) => `<label>${texto}<select data-ruta="${ruta}">${opciones(lista, leerRuta(borrador(), ruta))}</select></label>`;
  const campoFoto = (ruta, texto) => {
    const url = leerRuta(borrador(), ruta);
    return `<div class="foto-campo"><label>${texto}</label><img src="${esc(url) || 'data:,'}" alt="${url ? texto : 'Sin imagen'}">
      <input type="file" accept="image/jpeg,image/png,image/webp" data-subir="${ruta}" aria-label="Subir ${texto}">
      ${url ? boton('quitarFoto', ruta, 'Quitar', 'mal chico') : ''}</div>`;
  };
  const regla = base => `${num(base + '.bloque', 'Cobrar cada (minutos)', '1 = por minuto, 60 = por hora completa', '1')}
    ${num(base + '.minimo', 'Mínimo a cobrar (minutos)', '0 = sin mínimo', '1')}
    ${num(base + '.tolerancia', 'Tolerancia (minutos)', 'Minutos extra que no se cobran', '1')}`;
  const guardar = secciones => `<p>${boton('guardarConfig', secciones, 'Guardar cambios', '')}</p>`;
  const barraPestanas = (grupo, lista) => `<div class="pestanas">${lista.map(([id, t]) => boton('pestana', `${grupo}:${id}`, t, pestanas[grupo] === id ? '' : 'sec')).join('')}</div>`;

  function ejemplo(r, precio) {
    return [20, 35, 70].map(m => `${m} min = ${P.bs(Calculo.importeTiempo(m * 60000, precio, r))}`).join(' · ');
  }

  const negocio = {
    billar() {
      const b = borrador().billar;
      return `<div class="caja"><h2>Mesas y precio por hora</h2>
        ${b.mesas.map((m, i) => `<div class="campos">${campo(`billar.mesas.${i}.nombre`, 'Nombre de la mesa')}${num(`billar.mesas.${i}.precio`, 'Precio por hora (Bs)')}
          <div>${boton('quitarItem', `billar.mesas:${i}`, 'Quitar mesa', 'mal')}</div></div>`).join('') || '<p class="vacio">Sin mesas todavía.</p>'}
        ${boton('agregarMesa', '', '+ Agregar mesa')}</div>
        <div class="caja"><h2>Cómo se cobra el tiempo</h2><div class="campos">${regla('billar')}</div>
        <p class="nota">Ejemplo con la primera mesa: ${ejemplo(b, b.mesas[0]?.precio || 0)}</p></div>
        <div class="caja"><h2>Tarifas especiales (opcional)</h2><p class="nota">Otro precio por hora en ciertos días y horarios. Se aplica según la hora en que empieza la partida.</p>
        ${b.especiales.map((e, i) => `<div class="item"><div class="campos">${campo(`billar.especiales.${i}.nombre`, 'Nombre')}
          ${campo(`billar.especiales.${i}.desde`, 'Desde', 'time')}${campo(`billar.especiales.${i}.hasta`, 'Hasta', 'time')}${num(`billar.especiales.${i}.precio`, 'Precio por hora (Bs)')}</div>
          <div class="dias">${DIAS.map((d, n) => `<label class="linea"><input type="checkbox" data-dia="${i}:${n}" ${e.dias.includes(n) ? 'checked' : ''}> ${d}</label>`).join('')}
          ${boton('quitarItem', `billar.especiales:${i}`, 'Quitar', 'mal chico')}</div></div>`).join('')}
        ${boton('agregarEspecial', '', '+ Agregar tarifa')}</div>${guardar('billar')}`;
    },
    piscina() {
      return `<div class="caja"><h2>Piscina por hora</h2><div class="campos">
        ${select('piscina.modo', 'Se cobra', [['persona', 'Por persona'], ['grupo', 'Por grupo (precio único)']])}
        ${num('piscina.precio', 'Precio por hora (Bs)')}${regla('piscina')}</div></div>${guardar('piscina')}`;
    },
    eventos() {
      return `<div class="caja"><h2>Paquetes de alquiler</h2>
        ${borrador().paquetes.map((p, i) => `<div class="item"><div class="campos">${campo(`paquetes.${i}.nombre`, 'Nombre')}${num(`paquetes.${i}.precio`, 'Precio (Bs)')}</div>
          <div class="dias">${check(`paquetes.${i}.bloqueaPiscina`, 'Incluye la piscina (ese día no se venden horas)')}${boton('quitarItem', `paquetes:${i}`, 'Quitar', 'mal chico')}</div></div>`).join('')}
        ${boton('agregarPaquete', '', '+ Agregar paquete')}</div>${guardar('paquetes')}`;
    },
    pagos() {
      return `<div class="caja"><h2>Formas de pago</h2>
        ${borrador().metodosPago.map((m, i) => `<div class="campos">${campo(`metodosPago.${i}`, 'Nombre')}<div>${boton('quitarItem', `metodosPago:${i}`, 'Quitar', 'mal')}</div></div>`).join('')}
        ${boton('agregarMetodo', '', '+ Agregar forma de pago')}</div>
        <div class="caja">${check('mostrarPrecios', 'Mostrar los precios en la página web')}</div>${guardar('metodosPago,mostrarPrecios')}`;
    }
  };

  const web = {
    datos() {
      return `<div class="caja"><h2>Datos del negocio</h2><div class="campos">${campo('negocio.nombre', 'Nombre')}${campo('negocio.eslogan', 'Título principal')}
        ${area('negocio.descripcion', 'Descripción corta')}${campo('negocio.telefono', 'Teléfono')}${campo('negocio.whatsapp', 'WhatsApp con código de país', 'text', '', 'Ejemplo: 591 y el número')}
        ${campo('negocio.direccion', 'Dirección')}${campo('negocio.mapa', 'Enlace de Google Maps', 'url')}${campo('negocio.coordenadas', 'Coordenadas del mapa', 'text', '', 'latitud,longitud')}
        ${campo('negocio.facebook', 'Facebook (enlace)', 'url')}${campo('negocio.instagram', 'Instagram (enlace)', 'url')}${campo('negocio.tiktok', 'TikTok (enlace)', 'url')}</div></div>${guardar('negocio')}`;
    },
    apariencia() {
      return `<div class="caja"><h2>Logo y fotos principales</h2><div class="campos">${campoFoto('apariencia.logo', 'Logo')}${campoFoto('apariencia.portada', 'Foto de portada')}${campoFoto('apariencia.fotoNosotros', 'Foto de Nosotros')}</div></div>
        <div class="caja"><h2>Colores</h2><div class="campos">${campo('apariencia.principal', 'Principal', 'color')}${campo('apariencia.acento', 'Botones', 'color')}${campo('apariencia.oscuro', 'Fondo oscuro', 'color')}</div></div>${guardar('apariencia')}`;
    },
    contenido() {
      return `<div class="caja"><h2>Nosotros</h2><div class="campos">${campo('nosotros.titulo', 'Título')}${area('nosotros.texto', 'Texto')}</div>${guardar('nosotros')}</div>
        <div class="caja"><h2>Servicios</h2>${borrador().servicios.map((s, i) => `<div class="item"><div class="campos">${campo(`servicios.${i}.titulo`, 'Título')}${campo(`servicios.${i}.lugar`, 'Ubicación en el local')}
          ${select(`servicios.${i}.precio`, 'Precio que muestra', [['', 'Ninguno'], ['billar', 'Billar'], ['piscina', 'Piscina'], ['eventos', 'Eventos']])}
          ${area(`servicios.${i}.texto`, 'Descripción')}${campoFoto(`servicios.${i}.foto`, 'Foto')}</div>${boton('quitarItem', `servicios:${i}`, 'Quitar servicio', 'mal chico')}</div>`).join('')}
          ${boton('agregarServicio', '', '+ Agregar servicio')}${guardar('servicios')}</div>`;
    },
    galeria() {
      return `<div class="caja"><h2>Galería</h2><p class="nota">Las fotos se guardan al subirlas.</p><div class="galeria-admin">
        ${borrador().galeria.map((f, i) => `<div class="foto-campo"><img src="${esc(f)}" alt="Foto ${i + 1}">${boton('quitarGaleria', i, 'Quitar', 'mal chico')}</div>`).join('') || '<p class="vacio">Sin fotos: la sección no se muestra en la web.</p>'}</div>
        <label>Agregar fotos<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-galeria></label></div>`;
    },
    horarios() {
      return `<div class="caja"><h2>Horarios de atención</h2>${check('horarios.publicar', 'Mostrar los horarios en la web')}<p class="nota">Si cierra después de medianoche, pon la hora de la madrugada (por ejemplo 02:00).</p>
        ${[1, 2, 3, 4, 5, 6, 0].map(n => `<div class="campos">${check(`horarios.dias.${n}.abierto`, `<b>${DIAS[n]}</b> abierto`)}${campo(`horarios.dias.${n}.de`, 'Abre', 'time')}${campo(`horarios.dias.${n}.a`, 'Cierra', 'time')}</div>`).join('')}</div>${guardar('horarios')}`;
    },
    preguntas() {
      return `<div class="caja"><h2>Preguntas frecuentes</h2>${borrador().preguntas.map((q, i) => `<div class="item"><div class="campos">${campo(`preguntas.${i}.p`, 'Pregunta')}${area(`preguntas.${i}.r`, 'Respuesta')}</div>${boton('quitarItem', `preguntas:${i}`, 'Quitar', 'mal chico')}</div>`).join('')}
        ${boton('agregarPregunta', '', '+ Agregar pregunta')}</div>${guardar('preguntas')}`;
    }
  };

  P.vistas.negocio = () => `<h1>Configuración</h1>${barraPestanas('negocio', [['billar', 'Billar'], ['piscina', 'Piscina'], ['eventos', 'Eventos'], ['pagos', 'Pagos']])}${negocio[pestanas.negocio]()}`;
  P.vistas.web = () => `<h1>Página web</h1>${barraPestanas('web', [['datos', 'Datos'], ['apariencia', 'Logo y colores'], ['contenido', 'Nosotros y servicios'], ['galeria', 'Galería'], ['horarios', 'Horarios'], ['preguntas', 'Preguntas']])}${web[pestanas.web]()}`;
  P.vistas.usuarios = async () => {
    const usuarios = await api('usuarios');
    return `<h1>Usuarios</h1><form class="caja" data-form="usuario"><div class="campos"><label>Nombre<input name="nombre" required></label>
      <label>Usuario<input name="usuario" required autocomplete="off"></label><label>Contraseña (mínimo 8)<input name="clave" type="password" minlength="8" required autocomplete="new-password"></label>
      <label>Permiso<select name="rol"><option value="cajero">Cajero: cobra y vende</option><option value="admin">Administrador: todo</option></select></label></div><button class="btn">Crear usuario</button></form>
      <div class="caja">${tabla(['Nombre', 'Usuario', 'Permiso', ''], usuarios.map(u => `<tr><td>${esc(u.nombre)}</td><td>${esc(u.usuario)}</td><td>${u.rol === 'admin' ? 'Administrador' : 'Cajero'}</td>
        <td><div class="botones">${boton('cambiarClave', u.id, 'Cambiar contraseña', 'sec chico')}${u.id === P.yo.id ? '' : boton('borrarUsuario', u.id, 'Borrar', 'mal chico')}</div></td></tr>`), '')}</div>
      <div class="caja"><h2>Respaldo</h2><p class="nota">Descarga todos los datos y fotos en un archivo. Guárdalo en un lugar seguro: contiene la información del negocio.</p>
      <a class="btn" href="/api/respaldo" download>Descargar respaldo</a></div>`;
  };

  function agregar(ruta, item) { leerRuta(borrador(), ruta).push(item); dibujar(); }

  Object.assign(P.acciones, {
    irMesas: () => { pestanas.negocio = 'billar'; P.ir('negocio'); },
    pestana: v => { const [g, id] = v.split(':'); pestanas[g] = id; P.borrador = null; dibujar(); },
    quitarItem: v => { const [ruta, i] = v.split(':'); leerRuta(borrador(), ruta).splice(Number(i), 1); dibujar(); },
    agregarMesa: () => {
      const m = borrador().billar.mesas;
      const id = Math.max(0, ...m.map(x => x.id)) + 1;
      agregar('billar.mesas', { id, nombre: 'Mesa ' + (m.length + 1), precio: m.at(-1)?.precio || 0 });
    },
    agregarEspecial: () => agregar('billar.especiales', { nombre: 'Fin de semana', dias: [5, 6], desde: '18:00', hasta: '23:59', precio: 0 }),
    agregarPaquete: () => agregar('paquetes', { nombre: 'Nuevo paquete', precio: 0, bloqueaPiscina: false }),
    agregarMetodo: () => agregar('metodosPago', ''),
    agregarServicio: () => agregar('servicios', { titulo: 'Nuevo servicio', lugar: '', texto: '', foto: '', precio: '' }),
    agregarPregunta: () => agregar('preguntas', { p: '', r: '' }),
    quitarFoto: ruta => { ponerRuta(borrador(), ruta, ''); dibujar(); },
    quitarGaleria: async i => {
      const galeria = borrador().galeria.filter((_, n) => n !== Number(i));
      P.borrador = null;
      await hacer('config', { seccion: 'galeria', valor: galeria }, 'Foto quitada');
    },
    guardarConfig: async lista => {
      const datos = borrador();
      for (const seccion of lista.split(',')) {
        try { await api('config', { seccion, valor: datos[seccion] }); }
        catch (e) { return avisar(e.message, true); }
      }
      P.estado = await api('estado');
      // Se actualiza solo lo guardado: lo demás que se esté editando no se pierde.
      for (const seccion of lista.split(',')) datos[seccion] = structuredClone(P.estado.config[seccion]);
      armazon();
      await dibujar();
      avisar('Cambios guardados');
    },
    cambiarClave: id => preguntar('Cambiar contraseña', '<label>Nueva contraseña<input name="clave" type="password" minlength="8" required autocomplete="new-password"></label>', 'Guardar',
      d => hacer('usuarios/clave', { id, clave: d.clave }, 'Contraseña cambiada')),
    borrarUsuario: id => preguntar('Borrar usuario', '<p>Ya no podrá ingresar al panel.</p>', 'Borrar', () => hacer('usuarios/borrar', { id }, 'Usuario borrado'))
  });
  P.formularios.usuario = (d, form) => hacer('usuarios', d, 'Usuario creado').then(ok => ok && form.reset());

  app.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.ruta) ponerRuta(borrador(), t.dataset.ruta, t.type === 'checkbox' ? t.checked : t.value);
    if (t.dataset.dia) {
      const [i, d] = t.dataset.dia.split(':').map(Number);
      const dias = new Set(borrador().billar.especiales[i].dias);
      t.checked ? dias.add(d) : dias.delete(d);
      borrador().billar.especiales[i].dias = [...dias];
    }
  });

  // Reduce la foto antes de subirla, así la web carga rápido aunque venga de la cámara.
  async function subir(archivo) {
    const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => { throw new Error('No se pudo leer la imagen.'); });
    const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    // WEBP conserva la transparencia de los logos.
    return (await api('foto', { datos: lienzo.toDataURL('image/webp', 0.85) })).url;
  }

  app.addEventListener('change', async e => {
    const t = e.target;
    try {
      if (t.dataset.subir && t.files[0]) {
        const datos = borrador();
        ponerRuta(datos, t.dataset.subir, await subir(t.files[0]));
        await dibujar();
        avisar('Foto cargada. Pulsa "Guardar cambios".');
      } else if ('galeria' in t.dataset && t.files.length) {
        avisar('Subiendo fotos…');
        const nuevas = [];
        for (const archivo of t.files) nuevas.push(await subir(archivo));
        const galeria = [...P.estado.config.galeria, ...nuevas];
        P.borrador = null;
        await hacer('config', { seccion: 'galeria', valor: galeria }, 'Fotos agregadas');
      }
    } catch (error) { avisar(error.message, true); }
  });
})();
