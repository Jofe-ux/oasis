(async function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bs = n => (n > 0 ? 'Bs ' + (Number.isInteger(n) ? n : n.toFixed(2)) : 'Consultar');
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  const c = await (await fetch('/api/publico')).json();
  const n = c.negocio, a = c.apariencia;

  for (const [variable, valor] of [['principal', a.principal], ['acento', a.acento], ['oscuro', a.oscuro]]) {
    document.documentElement.style.setProperty('--' + variable, valor);
  }
  document.title = `${n.nombre}: ${n.eslogan}`;
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = n[e.dataset.t]);
  if (a.logo) { $('logo').src = a.logo; $('logo').hidden = false; }
  if (a.portada) $('portada-foto').style.backgroundImage = `url("${a.portada}")`;
  if (a.fotoNosotros) $('nosotros-foto').src = a.fotoNosotros;
  else $('nosotros-foto').parentElement.hidden = true;
  $('nosotros-titulo').textContent = c.nosotros.titulo;
  $('nosotros-texto').textContent = c.nosotros.texto;

  const wsp = texto => `https://wa.me/${n.whatsapp}?text=${encodeURIComponent(texto)}`;
  document.querySelectorAll('[data-wsp]').forEach(e => {
    if (!n.whatsapp) { e.hidden = true; return; }
    e.href = wsp(e.dataset.wsp); e.target = '_blank'; e.rel = 'noopener';
  });

  // Los precios salen de la configuración de cada servicio.
  function precios(tipo) {
    if (!c.mostrarPrecios) return [];
    if (tipo === 'billar') {
      const valores = c.billar.mesas.map(m => m.precio).filter(p => p > 0);
      const desde = valores.length ? Math.min(...valores) : 0;
      const etiqueta = new Set(valores).size > 1 ? 'Hora de mesa, desde' : 'Hora de mesa';
      return [[etiqueta, bs(desde)], ...c.billar.especiales.map(e => [`${e.nombre} (${e.desde} a ${e.hasta})`, bs(e.precio)])];
    }
    if (tipo === 'piscina') return [[c.piscina.modo === 'persona' ? 'Hora por persona' : 'Hora por grupo', bs(c.piscina.precio)]];
    if (tipo === 'eventos') return c.paquetes.map(p => [p.nombre, bs(p.precio)]);
    return [];
  }
  $('lista-servicios').innerHTML = c.servicios.map((s, i) => {
    const p = precios(s.precio).map(([t, v]) => `<div><span>${esc(t)}</span><strong>${v}</strong></div>`).join('');
    return `<article class="servicio aparece" style="--espera:${i % 3 * .12}s">
      <div class="foto">${s.foto ? `<img src="${s.foto}" alt="${esc(s.titulo)}" loading="lazy">` : ''}${s.lugar ? `<span>${esc(s.lugar)}</span>` : ''}</div>
      <div class="cuerpo"><h3>${esc(s.titulo)}</h3><p>${esc(s.texto)}</p>${p ? `<div class="precio">${p}</div>` : ''}</div></article>`;
  }).join('');

  const ocultar = nombre => document.querySelectorAll(`[data-solo="${nombre}"]`).forEach(e => e.hidden = true);
  if (!c.galeria.length) ocultar('galeria');
  $('lista-galeria').innerHTML = c.galeria.map((f, i) => `<button class="aparece" style="--espera:${i % 3 * .1}s" aria-label="Ampliar foto ${i + 1}"><img src="${f}" alt="Foto ${i + 1} de ${esc(n.nombre)}" loading="lazy"></button>`).join('');
  $('lista-galeria').onclick = e => {
    const img = e.target.closest('button')?.querySelector('img');
    if (img) { $('visor').querySelector('img').src = img.src; $('visor').showModal(); }
  };
  if (!c.preguntas.length) ocultar('preguntas');
  $('lista-preguntas').innerHTML = c.preguntas.map(q => `<details class="aparece" name="faq"><summary>${esc(q.p)}</summary><p>${esc(q.r)}</p></details>`).join('');

  $('telefono').textContent = n.telefono;
  $('telefono').href = 'tel:' + n.telefono.replace(/\s/g, '');
  if (n.mapa) $('como-llegar').href = n.mapa; else $('como-llegar').hidden = true;
  if (n.coordenadas) $('mapa').src = `https://maps.google.com/maps?q=${encodeURIComponent(n.coordenadas)}&z=17&output=embed`;
  else $('mapa').hidden = true;

  if (c.horarios.publicar) {
    const hoy = new Date().getDay();
    $('horarios').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => {
      const d = c.horarios.dias[i];
      return `<tr class="${i === hoy ? 'hoy' : ''}"><td>${DIAS[i]}</td><td>${d.abierto ? `${d.de} a ${d.a}` : 'Cerrado'}</td></tr>`;
    }).join('');
    // Abierto ahora: contempla horarios que pasan de medianoche.
    const ahora = new Date().toTimeString().slice(0, 5);
    const d = c.horarios.dias[hoy], ayer = c.horarios.dias[(hoy + 6) % 7];
    const abierto = (d.abierto && ahora >= d.de && (d.a > d.de ? ahora < d.a : true))
      || (ayer.abierto && ayer.a <= ayer.de && ahora < ayer.a);
    $('abierto').textContent = abierto ? '● Abierto ahora' : '○ Cerrado ahora';
    $('abierto').hidden = false;
  }

  $('redes').innerHTML = [['Facebook', n.facebook], ['Instagram', n.instagram], ['TikTok', n.tiktok]]
    .filter(r => r[1]).map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`).join('');
  $('anio').textContent = c.hoy.slice(0, 4);

  const ocupadas = new Set(c.ocupadas);
  const vista = new Date(c.hoy + 'T12:00'); vista.setDate(1);
  function calendario() {
    const y = vista.getFullYear(), m = vista.getMonth(), dos = x => String(x).padStart(2, '0');
    $('mes').textContent = vista.toLocaleDateString('es-BO', { month: 'long', year: 'numeric' });
    let html = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map(d => `<b>${d}</b>`).join('') + '<i></i>'.repeat((new Date(y, m, 1).getDay() + 6) % 7);
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
      const f = `${y}-${dos(m + 1)}-${dos(d)}`;
      if (f < c.hoy) html += `<span class="pasado">${d}</span>`;
      else if (ocupadas.has(f)) html += `<span class="ocupado" title="Reservado">${d}</span>`;
      else if (!n.whatsapp) html += `<span>${d}</span>`;
      else html += `<a href="${wsp(`Hola, ¿está libre el ${dos(d)}/${dos(m + 1)}/${y} para un evento?`)}" target="_blank" rel="noopener">${d}</a>`;
    }
    $('calendario').innerHTML = html;
  }
  $('antes').onclick = () => { vista.setMonth(vista.getMonth() - 1); calendario(); };
  $('despues').onclick = () => { vista.setMonth(vista.getMonth() + 1); calendario(); };
  calendario();

  const barra = $('barra');
  const alBajar = () => barra.classList.toggle('solida', scrollY > 30);
  addEventListener('scroll', alBajar, { passive: true }); alBajar();
  $('menu-boton').onclick = () => $('menu-boton').setAttribute('aria-expanded', barra.classList.toggle('abierta'));
  $('menu').onclick = () => { barra.classList.remove('abierta'); $('menu-boton').setAttribute('aria-expanded', 'false'); };

  document.documentElement.classList.add('js');
  const observador = new IntersectionObserver(entradas => entradas.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('visto'); observador.unobserve(e.target); }
  }), { threshold: .12 });
  document.querySelectorAll('.aparece').forEach(e => observador.observe(e));

  // Si llegaron con #seccion, ir allí cuando el contenido ya está puesto.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
