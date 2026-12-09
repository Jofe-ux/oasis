// Cálculo del cobro por tiempo. Lo usan el servidor (cobro real) y el panel (monto en vivo).
(function (raiz) {
  const red = n => Math.round(n * 100) / 100;

  function transcurrido(c, ahora) { return c.acumulado + (c.desde ? ahora - c.desde : 0); }

  // regla: { bloque, minimo, tolerancia } en minutos.
  // tolerancia: minutos de un bloque nuevo que se perdonan.
  function minutosCobrados(ms, regla) {
    const bloque = Math.max(1, regla.bloque);
    const minutos = Math.ceil(ms / 60000);
    const bloques = Math.max(0, Math.ceil((minutos - regla.tolerancia) / bloque));
    return Math.max(bloques * bloque, regla.minimo);
  }

  function importeTiempo(ms, precioHora, regla, multiplicador = 1) {
    return red(minutosCobrados(ms, regla) / 60 * precioHora * multiplicador);
  }

  // Tarifa especial vigente (por día de semana y rango horario). Puede cruzar medianoche.
  function precioVigente(base, especiales, fecha) {
    const hhmm = fecha.toTimeString().slice(0, 5);
    const hoy = fecha.getDay(), ayer = (hoy + 6) % 7;
    const t = (especiales || []).find(e => e.desde <= e.hasta
      ? e.dias.includes(hoy) && hhmm >= e.desde && hhmm < e.hasta
      : (e.dias.includes(hoy) && hhmm >= e.desde) || (e.dias.includes(ayer) && hhmm < e.hasta));
    return t ? t.precio : base;
  }

  const api = { red, transcurrido, minutosCobrados, importeTiempo, precioVigente };
  if (typeof module !== 'undefined') module.exports = api;
  else raiz.Calculo = api;
})(typeof window !== 'undefined' ? window : globalThis);
