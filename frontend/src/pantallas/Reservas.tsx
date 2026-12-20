import { useRef, useState } from 'react';
import { useOperacion } from '../api/consultas';
import type { Reserva } from '../api/modelos';
import { Modal } from '../componentes/Modal';
import { SelectorPago } from '../componentes/SelectorPago';
import { centavos } from '../util/cobro';
import { bs, fecha } from '../util/formato';
import type { Contexto } from './Panel';

type Accion = { tipo: 'pagar' | 'anular'; reserva: Reserva } | null;
const saldoDe = (r: Reserva): number => (centavos(r.total) - centavos(r.pagado)) / 100;

export function Reservas({ c }: { c: Contexto }) {
  const { ejecutar, ocupado } = useOperacion();
  const { config, reservas, hoy } = c.estado;
  const form = useRef<HTMLFormElement>(null);
  const [paquete, setPaquete] = useState(config.paquetes[0]?.nombre ?? '');
  const [total, setTotal] = useState(String(config.paquetes[0]?.precio ?? 0));
  const [accion, setAccion] = useState<Accion>(null);
  const cerrar = () => setAccion(null);

  const elegir = (nombre: string) => {
    setPaquete(nombre);
    setTotal(String(config.paquetes.find(p => p.nombre === nombre)?.precio ?? 0));
  };

  return (
    <>
      <h1>Reservas de eventos</h1>
      <form className="caja" ref={form} onSubmit={e => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const t = (k: string) => String(f.get(k) ?? '');
        void ejecutar('reservas', {
          fecha: t('fecha'), paquete, cliente: t('cliente'), telefono: t('telefono'), total: Number(total), adelanto: Number(t('adelanto')), nota: t('nota'), metodo: t('metodo'),
        }, 'Reserva guardada').then(ok => { if (ok) { form.current?.reset(); elegir(paquete); } });
      }}>
        <div className="campos">
          <label>Fecha<input name="fecha" type="date" min={hoy} required /></label>
          <label>Paquete<select value={paquete} onChange={e => elegir(e.target.value)}>{config.paquetes.map(p => <option key={p.nombre} value={p.nombre}>{p.nombre}</option>)}</select></label>
          <label>Cliente<input name="cliente" required maxLength={60} /></label>
          <label>Teléfono<input name="telefono" type="tel" maxLength={20} /></label>
          <label>Precio total (Bs)<input type="number" min={0} step={0.01} required value={total} onChange={e => setTotal(e.target.value)} /></label>
          <label>Adelanto (Bs)<input name="adelanto" type="number" min={0} step={0.01} defaultValue={0} /></label>
          <SelectorPago metodos={config.metodosPago} />
          <label>Nota<input name="nota" maxLength={200} /></label>
        </div>
        <button className="btn" disabled={ocupado || !config.paquetes.length}>Guardar reserva</button>
        {!config.paquetes.length && <span className="nota"> Primero crea un paquete en Configuración.</span>}
      </form>

      <div className="caja">
        {reservas.length ? (
          <div className="tabla"><table>
            <thead><tr><th>Fecha</th><th>Cliente</th><th>Paquete</th><th>Total</th><th>Saldo</th><th></th></tr></thead>
            <tbody>{reservas.map(r => {
              const saldo = saldoDe(r);
              return (
                <tr key={r.id}>
                  <td>{fecha(r.fecha)}</td>
                  <td>{r.cliente}<br /><small>{r.telefono}</small></td>
                  <td>{r.paquete}{r.nota && <><br /><small>{r.nota}</small></>}</td>
                  <td className="num">{bs(r.total)}</td>
                  <td className="num">{saldo ? bs(saldo) : 'Pagado'}</td>
                  <td><div className="botones">
                    {saldo > 0 && <button className="btn chico" onClick={() => setAccion({ tipo: 'pagar', reserva: r })}>Cobrar</button>}
                    {c.admin && <button className="btn mal chico" onClick={() => setAccion({ tipo: 'anular', reserva: r })}>Anular</button>}
                  </div></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        ) : <p className="vacio">No hay reservas pendientes.</p>}
      </div>

      {accion?.tipo === 'pagar' && (() => {
        const saldo = saldoDe(accion.reserva);
        return (
          <Modal titulo={`Cobrar a ${accion.reserva.cliente}`} aceptar="Confirmar cobro" alCerrar={cerrar}
            alAceptar={d => ejecutar('reservas/pagar', { id: accion.reserva.id, monto: Number(d.monto), metodo: d.metodo }, 'Pago registrado')}>
            <label>Monto (saldo {bs(saldo)})<input name="monto" type="number" min={0.01} max={saldo} step={0.01} defaultValue={saldo} required /></label>
            <SelectorPago metodos={config.metodosPago} />
          </Modal>
        );
      })()}
      {accion?.tipo === 'anular' && (
        <Modal titulo="Anular reserva" aceptar="Anular reserva" alCerrar={cerrar} alAceptar={() => ejecutar('reservas/anular', { id: accion.reserva.id }, 'Reserva anulada')}>
          <p>La fecha queda libre. Lo ya cobrado sigue registrado en caja.</p>
        </Modal>
      )}
    </>
  );
}
