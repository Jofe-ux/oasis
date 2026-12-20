export function Pestanas<T extends string>({ lista, activa, alElegir }: { lista: readonly (readonly [T, string])[]; activa: T; alElegir: (v: T) => void }) {
  return (
    <div className="pestanas" role="tablist">
      {lista.map(([id, texto]) => (
        <button key={id} role="tab" aria-selected={activa === id} className={`btn ${activa === id ? '' : 'sec'}`} onClick={() => alElegir(id)}>{texto}</button>
      ))}
    </div>
  );
}

export const BotonGuardar = ({ guardando, alGuardar }: { guardando: boolean; alGuardar: () => void }) => (
  <p><button className="btn" disabled={guardando} onClick={alGuardar}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button></p>
);
