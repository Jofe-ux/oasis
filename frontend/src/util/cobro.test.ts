import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importeTiempoCentavos, minutosCobrados, precioVigente, type Especial } from './cobro';
import type { Regla } from '../api/modelos';

interface CasoTiempo { ms: number; regla: Regla; precio: number; multiplicador: number; minutos: number; importe: number }
interface CasoTarifa { base: number; especiales: Especial[]; momento: string; precio: number }
const casos = JSON.parse(readFileSync(new URL('../../../backend/oasis/tests/casos_cobro.json', import.meta.url), 'utf-8')) as
  { tiempos: CasoTiempo[]; tarifas: CasoTarifa[] };

describe('cobro por tiempo (mismos casos que la versión Node y Python)', () => {
  it('cobra los mismos minutos', () => {
    for (const c of casos.tiempos) expect(minutosCobrados(c.ms, c.regla), JSON.stringify(c)).toBe(c.minutos);
  });

  it('da el mismo importe; solo se admite 1 centavo más cuando cae justo en medio centavo', () => {
    let medios = 0;
    for (const c of casos.tiempos) {
      const exacto = minutosCobrados(c.ms, c.regla) * Math.round(c.precio * 100) * c.multiplicador;
      const esMedio = (2 * exacto) % 120 === 60;
      const mio = importeTiempoCentavos(c.ms, c.precio, c.regla, c.multiplicador);
      const esperado = Math.round(c.importe * 100);
      if (esMedio) medios++;
      if (mio !== esperado) {
        expect(esMedio, JSON.stringify(c)).toBe(true);
        expect(mio - esperado).toBe(1);
      }
    }
    expect(medios).toBeGreaterThan(0);
  });

  it('elige la misma tarifa especial, también cruzando la medianoche', () => {
    for (const c of casos.tarifas) expect(precioVigente(c.base, c.especiales, new Date(c.momento)), JSON.stringify(c)).toBe(c.precio);
  });
});
