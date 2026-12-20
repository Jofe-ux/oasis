import { useState } from 'react';
import { useMovimientos, useOperacion } from '../api/consultas';
import type { Producto } from '../api/modelos';
import { Modal } from '../componentes/Modal';
import { bs, fechaHora } from '../util/formato';
import type { Contexto } from './Panel';

type Edicion = { tipo: 'producto'; producto: Producto | null } | { tipo: 'stock'; producto: Producto } | null;

export function Inventario({ c }: { c: Contexto }) {
  const { ejecutar } = useOperacion();
  const [edicion, setEdicion] = useState<Edicion>(null);
  const { productos } = c.estado;
  const bajos = productos.filter(p => p.activo && p.stock <= p.minimo);
  const cerrar = () => setEdicion(null);

  return (
    <>
      <h1>Inventario</h1>
      {bajos.length > 0 && <p className="aviso-caja">Por reponer: {bajos.map(p => p.nombre).join(', ')}</p>}
      {c.admin && <p><button className="btn" onClick={() => setEdicion({ tipo: 'producto', producto: null })}>Nuevo producto</button></p>}
      <div className="caja">
        {productos.length ? (
          <div className="tabla"><table>
            <thead><tr><th>Producto</th><th>Categoría</th><th>Precio</th><th>Costo</th><th>Stock</th><th></th></tr></thead>
            <tbody>
              {productos.map(p => (
                <tr key={p.id}>
                  <td>{p.nombre} {!p.activo && <span className="etiqueta">Oculto</span>}</td>
                  <td>{p.categoria}</td>
                  <td className="num">{bs(p.precio)}</td>
                  <td className="num">{c.admin ? bs(p.costo) : '—'}</td>
                  <td className="num">{p.activo && p.stock <= p.minimo ? <span className="etiqueta alerta">{p.stock} · reponer</span> : p.stock}</td>
                  <td>{c.admin && (
                    <div className="botones">
                      <button className="btn sec chico" onClick={() => setEdicion({ tipo: 'stock', producto: p })}>Stock</button>
                      <button className="btn sec chico" onClick={() => setEdicion({ tipo: 'producto', producto: p })}>Editar</button>
                    </div>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : <p className="vacio">Todavía no hay productos.</p>}
      </div>
      {c.admin && <Historial />}

      {edicion?.tipo === 'producto' && (() => {
        const p = edicion.producto;
        return (
          <Modal titulo={p ? 'Editar producto' : 'Nuevo producto'} aceptar="Guardar" alCerrar={cerrar}
            alAceptar={d => ejecutar('productos', {
              ...(p ? { id: p.id } : { stock: Number(d.stock) }),
              nombre: d.nombre, categoria: d.categoria, precio: Number(d.precio), costo: Number(d.costo), minimo: Number(d.minimo), activo: 'activo' in d,
            }, 'Producto guardado')}>
            <label>Nombre<input name="nombre" required maxLength={60} defaultValue={p?.nombre ?? ''} /></label>
            <label>Categoría (Bebidas, Comidas…)<input name="categoria" required maxLength={30} defaultValue={p?.categoria ?? 'Bebidas'} /></label>
            <label>Precio de venta (Bs)<input name="precio" type="number" min={0} step={0.01} required defaultValue={p?.precio ?? ''} /></label>
            <label>Costo de compra (Bs)<input name="costo" type="number" min={0} step={0.01} required defaultValue={p?.costo ?? 0} /></label>
            {!p && <label>Stock inicial<input name="stock" type="number" min={0} step={1} required defaultValue={0} /></label>}
            <label>Avisar cuando queden<input name="minimo" type="number" min={0} step={1} required defaultValue={p?.minimo ?? 5} /></label>
            <label className="linea"><input type="checkbox" name="activo" defaultChecked={p?.activo ?? true} /> A la venta</label>
          </Modal>
        );
      })()}
      {edicion?.tipo === 'stock' && (
        <Modal titulo={`Ajustar stock: ${edicion.producto.nombre}`} aceptar="Guardar" alCerrar={cerrar}
          alAceptar={d => ejecutar('productos/stock', { id: edicion.producto.id, cantidad: Number(d.cantidad), motivo: d.motivo }, 'Stock actualizado')}>
          <label>Cantidad<input name="cantidad" type="number" step={1} required /><small>Positiva si compraste, negativa si se perdió o venció.</small></label>
          <label>Motivo<input name="motivo" maxLength={80} placeholder="Compra" /></label>
        </Modal>
      )}
    </>
  );
}

function Historial() {
  const { data } = useMovimientos();
  return (
    <div className="caja">
      <h2>Últimos movimientos</h2>
      {data?.length ? (
        <div className="tabla"><table>
          <thead><tr><th>Cuándo</th><th>Producto</th><th>Cantidad</th><th>Motivo</th><th>Usuario</th></tr></thead>
          <tbody>{data.map(m => (
            <tr key={m.id}><td>{fechaHora(m.cuando)}</td><td>{m.producto}</td><td>{m.cantidad > 0 ? '+' : ''}{m.cantidad}</td><td>{m.motivo}</td><td>{m.usuario}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p className="vacio">Sin movimientos.</p>}
    </div>
  );
}
