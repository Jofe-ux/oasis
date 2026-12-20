// Cálculo del cobro por tiempo, solo para mostrar el monto en vivo. El cobro real lo calcula el
// servidor (backend/oasis/cobro.py); aquí se usa la misma aritmética entera para dar los mismos centavos.
import type { Cuenta, Regla } from '../api/modelos';

export interface Especial { dias: number[]; desde: string; hasta: string; precio: number }

export const centavos = (n: number): number => Math.round(n * 100);
export const redondear = (n: number): number => centavos(n) / 100;

export function transcurrido(c: Pick<Cuenta, 'acumulado' | 'desde'>, ahora: number): number {
  return c.acumulado + (c.desde ? ahora - c.desde : 0);
}

export function minutosCobrados(ms: number, regla: Regla): number {
  const bloque = Math.max(1, regla.bloque);
  const minutos = Math.ceil(ms / 60000);
  const bloques = Math.max(0, Math.ceil((minutos - regla.tolerancia) / bloque));
  return Math.max(bloques * bloque, regla.minimo);
}

/** Importe en centavos enteros, con el medio centavo hacia arriba (igual que Decimal en el servidor). */
export function importeTiempoCentavos(ms: number, precioHora: number, regla: Regla, multiplicador = 1): number {
  const numerador = minutosCobrados(ms, regla) * centavos(precioHora) * multiplicador;
  return Math.floor((2 * numerador + 60) / 120);
}

export const importeTiempo = (ms: number, precioHora: number, regla: Regla, multiplicador = 1): number =>
  importeTiempoCentavos(ms, precioHora, regla, multiplicador) / 100;

/** Tarifa especial vigente (por día y horario; puede cruzar la medianoche). */
export function precioVigente(base: number, especiales: Especial[], fecha: Date): number {
  const hhmm = fecha.toTimeString().slice(0, 5);
  const hoy = fecha.getDay();
  const ayer = (hoy + 6) % 7;
  const t = especiales.find(e => e.desde <= e.hasta
    ? e.dias.includes(hoy) && hhmm >= e.desde && hhmm < e.hasta
    : (e.dias.includes(hoy) && hhmm >= e.desde) || (e.dias.includes(ayer) && hhmm < e.hasta));
  return t ? t.precio : base;
}

export interface Importes { ms: number; tiempo: number; total: number }

export function importes(c: Cuenta, ahora: number): Importes {
  const ms = transcurrido(c, ahora);
  const tiempo = importeTiempoCentavos(ms, c.precio, c.regla, c.multiplicador);
  const consumo = c.consumos.reduce((t, l) => t + centavos(l.precio) * l.cantidad, 0);
  return { ms, tiempo: tiempo / 100, total: (tiempo + consumo) / 100 };
}
