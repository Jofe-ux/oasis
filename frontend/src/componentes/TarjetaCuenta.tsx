import { useState } from 'react';
import { useOperacion } from '../api/consultas';
import type { Cuenta } from '../api/modelos';
import type { Contexto } from '../pantallas/Panel';
import { importes } from '../util/cobro';
import { bs, hora, reloj } from '../util/formato';
import { Modal } from './Modal';
import { SelectorPago } from './SelectorPago';

type Dialogo = 'cobrar' | 'consumo' | 'mover' | 'anular' | null;

/** Mesa de billar o ingreso a la piscina con su cronómetro, productos y botones de cobro. */
export function TarjetaCuenta({ c, titulo, ctx }: { c: Cuenta; titulo: string; ctx: Contexto }) {
  const { ejecutar, ocupado } = useOperacion();
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const i = importes(c, ctx.ahora);
  const cerrar = () => setDialogo(null);
  const { productos, config, cuentas } = ctx.estado;

  return (
    <article className={`mesa ${c.desde ? 'ocupada' : 'pausada'}`}>
      <h3>{titulo} <span className="etiqueta">{c.desde ? 'Desde ' + hora(c.inicio) : 'En pausa'}</span></h3>
      <p className="reloj">{reloj(i.ms)}</p>
      <p className="monto">{bs(i.total)}</p>
      {c.consumos.length > 0 && (
        <ul className="consumos">
          {c.consumos.map((l, n) => (
            <li key={n}>
              <span>{l.cantidad} × {l.nombre}</span>
              <span>{bs(l.precio * l.cantidad)}
                <button aria-label={`Quitar ${l.nombre}`} disabled={ocupado} onClick={() => void ejecutar('cuenta/quitar-consumo', { id: c.id, indice: n })}>×</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="botones">
        <button className="btn" onClick={() => setDialogo('cobrar')}>Cobrar</button>
        <button className="btn sec" disabled={ocupado} onClick={() => void ejecutar('cuenta/pausar', { id: c.id })}>{c.desde ? 'Pausar' : 'Seguir'}</button>
        <button className="btn sec" onClick={() => setDialogo('consumo')}>+ Producto</button>
        {c.tipo === 'billar' && <button className="btn sec" onClick={() => setDialogo('mover')}>Cambiar</button>}
        <button className="btn mal" onClick={() => setDialogo('anular')}>Anular</button>
      </div>

      {dialogo === 'cobrar' && <Cobrar c={c} ctx={ctx} alCerrar={cerrar} />}
      {dialogo === 'consumo' && (() => {
        const lista = productos.filter(p => p.activo && p.stock > 0);
        return (
          <Modal titulo="Agregar producto" aceptar="Agregar" alCerrar={cerrar}
            alAceptar={d => ejecutar('cuenta/consumo', { id: c.id, producto: Number(d.producto), cantidad: Number(d.cantidad) })}>
            {lista.length ? (
              <>
                <label>Producto<select name="producto">{lista.map(p => <option key={p.id} value={p.id}>{p.nombre} · {bs(p.precio)} (quedan {p.stock})</option>)}</select></label>
                <label>Cantidad<input name="cantidad" type="number" min={1} defaultValue={1} required /></label>
              </>
            ) : <p>No hay productos con stock. Cárgalos en Inventario.</p>}
          </Modal>
        );
      })()}
      {dialogo === 'mover' && (() => {
        const libres = config.billar.mesas.filter(m => !cuentas.some(x => x.mesa === m.id));
        return (
          <Modal titulo="Cambiar de mesa" aceptar="Cambiar" alCerrar={cerrar} alAceptar={d => ejecutar('cuenta/mover', { id: c.id, mesa: Number(d.mesa) })}>
            {libres.length ? (
              <>
                <label>Pasar a<select name="mesa">{libres.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label>
                <p className="nota">Se mantiene la tarifa con la que empezó.</p>
              </>
            ) : <p>No hay mesas libres.</p>}
          </Modal>
        );
      })()}
      {dialogo === 'anular' && (
        <Modal titulo="Anular cuenta" aceptar="Anular" alCerrar={cerrar} alAceptar={() => ejecutar('cuenta/anular', { id: c.id }, 'Cuenta anulada')}>
          <p>No se cobra nada y los productos vuelven al inventario.</p>
        </Modal>
      )}
    </article>
  );
}

/** El total que ve el cliente queda fijo al abrir esta ventana; el servidor lo respeta si pasaron menos de 5 minutos. */
function Cobrar({ c, ctx, alCerrar }: { c: Cuenta; ctx: Contexto; alCerrar: () => void }) {
  const { ejecutar } = useOperacion();
  const [hasta] = useState(ctx.ahora);
  const i = importes(c, hasta);
  return (
    <Modal titulo={`Cobrar ${c.nombre}`} aceptar="Confirmar cobro" alCerrar={alCerrar}
      alAceptar={d => ejecutar('cuenta/cobrar', { id: c.id, hasta, metodo: d.metodo }, 'Cobro registrado')}>
      <dl>
        <dt>Tiempo jugado</dt><dd>{reloj(i.ms)}</dd>
        <dt>Tiempo ({bs(c.precio)} la hora)</dt><dd>{bs(i.tiempo)}</dd>
        {c.consumos.map((l, n) => <Fila key={n} t={`${l.cantidad} × ${l.nombre}`} v={bs(l.precio * l.cantidad)} />)}
        <dt className="grande">Total</dt><dd className="grande">{bs(i.total)}</dd>
      </dl>
      <SelectorPago metodos={ctx.estado.config.metodosPago} />
    </Modal>
  );
}

const Fila = ({ t, v }: { t: string; v: string }) => <><dt>{t}</dt><dd>{v}</dd></>;
