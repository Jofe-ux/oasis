// El contenido ya viene en el HTML desde el servidor. Este script añade lo que depende del navegador.
(function () {
  const $ = id => document.getElementById(id);
  const d = JSON.parse($('datos').textContent);
  const wsp = texto => `https://wa.me/${d.whatsapp}?text=${encodeURIComponent(texto)}`;

  // Abierto ahora: contempla horarios que pasan de medianoche.
  if (d.dias) {
    const hoy = new Date().getDay(), ahora = new Date().toTimeString().slice(0, 5);
    const dia = d.dias[hoy], ayer = d.dias[(hoy + 6) % 7];
    const abierto = (dia.abierto && ahora >= dia.de && (dia.a > dia.de ? ahora < dia.a : true))
      || (ayer.abierto && ayer.a <= ayer.de && ahora < ayer.a);
    $('abierto').textContent = abierto ? '● Abierto ahora' : '○ Cerrado ahora';
    $('abierto').hidden = false;
  }

  const galeria = $('lista-galeria');
  if (galeria) galeria.onclick = e => {
    const img = e.target.closest('button')?.querySelector('img');
    if (img) { $('visor').querySelector('img').src = img.src; $('visor').showModal(); }
  };

  const ocupadas = new Set(d.ocupadas);
  const vista = new Date(d.hoy + 'T12:00'); vista.setDate(1);
  function calendario() {
    const y = vista.getFullYear(), m = vista.getMonth(), dos = x => String(x).padStart(2, '0');
    $('mes').textContent = vista.toLocaleDateString('es-BO', { month: 'long', year: 'numeric' });
    let html = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map(x => `<b>${x}</b>`).join('') + '<i></i>'.repeat((new Date(y, m, 1).getDay() + 6) % 7);
    for (let dia = 1; dia <= new Date(y, m + 1, 0).getDate(); dia++) {
      const f = `${y}-${dos(m + 1)}-${dos(dia)}`;
      if (f < d.hoy) html += `<span class="pasado">${dia}</span>`;
      else if (ocupadas.has(f)) html += `<span class="ocupado" title="Reservado">${dia}</span>`;
      else if (!d.whatsapp) html += `<span>${dia}</span>`;
      else html += `<a href="${wsp(`Hola, ¿está libre el ${dos(dia)}/${dos(m + 1)}/${y} para un evento?`)}" target="_blank" rel="noopener">${dia}</a>`;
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
})();
