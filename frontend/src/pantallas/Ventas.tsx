import { useState } from 'react';
import { useOperacion } from '../api/consultas';
import { SelectorPago } from '../componentes/SelectorPago';
import { centavos } from '../util/cobro';
import { bs } from '../util/formato';
import type { Contexto } from './Panel';

export function Ventas({ c }: { c: Contexto }) {
  const { ejecutar, ocupado } = useOperacion();
  const productos = c.estado.productos.filter(p => p.activo);
  const [carrito, setCarrito] = useState<ReadonlyMap<number, number>>(new Map());
  const [metodo, setMetodo] = useState(c.estado.config.metodosPago[0] ?? '');

  const cambiar = (id: number, delta: number) => setCarrito(prev => {
    const nuevo = new Map(prev);
    const n = (nuevo.get(id) ?? 0) + delta;
    if (n > 0) nuevo.set(id, n); else nuevo.delete(id);
    return nuevo;
  });

  const items = [...carrito].flatMap(([id, n]) => { const p = productos.find(x => x.id === id); return p ? [{ p, n }] : []; });
  const total = items.reduce((t, x) => t + centavos(x.p.precio) * x.n, 0) / 100;

  const cobrar = async () => {
    const ok = await ejecutar('ventas', { items: items.map(x => ({ producto: x.p.id, cantidad: x.n })), metodo }, 'Venta registrada');
    if (ok) setCarrito(new Map());
  };

  return (
    <>
      <h1>Ventas</h1>
      <div className="venta">
        <div className="productos">
          {productos.map(p => (
            <button key={p.id} className="producto" disabled={p.stock - (carrito.get(p.id) ?? 0) <= 0} onClick={() => cambiar(p.id, 1)}>
              <small>{p.categoria}</small><b>{p.nombre}</b><span>{bs(p.precio)}</span><small>Quedan {p.stock}</small>
            </button>
          ))}
          {!productos.length && <p className="vacio">No hay productos. Se cargan en Inventario.</p>}
        </div>
        <div className="caja">
          <h2>Venta actual</h2>
          <ul className="consumos">
            {items.map(x => (
              <li key={x.p.id}><span>{x.n} × {x.p.nombre}</span><span>{bs(x.p.precio * x.n)}
                <button aria-label={`Restar ${x.p.nombre}`} onClick={() => cambiar(x.p.id, -1)}>−</button></span></li>
            ))}
            {!items.length && <li>Toca un producto para agregarlo.</li>}
          </ul>
          <p className="grande">Total {bs(total)}</p>
          <SelectorPago metodos={c.estado.config.metodosPago} valor={metodo} alCambiar={setMetodo} />
          <p></p>
          <button className="btn" disabled={!items.length || ocupado} onClick={() => void cobrar()}>Cobrar venta</button>
        </div>
      </div>
    </>
  );
}
