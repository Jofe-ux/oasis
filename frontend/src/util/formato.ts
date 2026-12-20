export const bs = (n: number): string => 'Bs ' + (Number.isInteger(n) ? String(n) : n.toFixed(2));
export const fecha = (f: string): string => f.split('-').reverse().join('/');
export const hora = (ms: number): string => new Date(ms).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
export const fechaHora = (ms: number): string => new Date(ms).toLocaleString('es-BO');
export const reloj = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
};
export const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
