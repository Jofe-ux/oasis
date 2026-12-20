import { useEffect, useState, type ReactNode } from 'react';

interface Base { texto: string; ayuda?: string }
const Etiqueta = ({ texto, ayuda, children }: Base & { children: ReactNode }) => (
  <label>{texto}{children}{ayuda && <small>{ayuda}</small>}</label>
);

export function Texto({ texto, ayuda, valor, alCambiar, tipo = 'text', requerido }: Base & { valor: string; alCambiar: (v: string) => void; tipo?: string; requerido?: boolean }) {
  return <Etiqueta texto={texto} ayuda={ayuda}><input type={tipo} value={valor} required={requerido} onChange={e => alCambiar(e.target.value)} /></Etiqueta>;
}

export function Area({ texto, valor, alCambiar }: Base & { valor: string; alCambiar: (v: string) => void }) {
  return <label className="ancho">{texto}<textarea value={valor} onChange={e => alCambiar(e.target.value)} /></label>;
}

/** Número que se puede borrar y reescribir sin que el campo salte a 0. */
export function Numero({ texto, ayuda, valor, alCambiar, paso = 0.01 }: Base & { valor: number; alCambiar: (v: number) => void; paso?: number }) {
  const [escrito, setEscrito] = useState(String(valor));
  useEffect(() => { if (Number(escrito) !== valor) setEscrito(String(valor)); }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Etiqueta texto={texto} ayuda={ayuda}>
      <input type="number" min={0} step={paso} value={escrito} onChange={e => { setEscrito(e.target.value); alCambiar(e.target.value === '' ? 0 : Number(e.target.value)); }} />
    </Etiqueta>
  );
}

export function Casilla({ texto, valor, alCambiar }: { texto: ReactNode; valor: boolean; alCambiar: (v: boolean) => void }) {
  return <label className="linea"><input type="checkbox" checked={valor} onChange={e => alCambiar(e.target.checked)} /> {texto}</label>;
}

export function Seleccion({ texto, valor, opciones, alCambiar }: Base & { valor: string; opciones: readonly (readonly [string, string])[]; alCambiar: (v: string) => void }) {
  return (
    <Etiqueta texto={texto}>
      <select value={valor} onChange={e => alCambiar(e.target.value)}>{opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </Etiqueta>
  );
}
