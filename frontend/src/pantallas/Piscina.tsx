import { useRef } from 'react';
import { useOperacion } from '../api/consultas';
import { TarjetaCuenta } from '../componentes/TarjetaCuenta';
import { bs } from '../util/formato';
import type { Contexto } from './Panel';

export function Piscina({ c }: { c: Contexto }) {
  const { ejecutar, ocupado } = useOperacion();
  const form = useRef<HTMLFormElement>(null);
  const { config, cuentas, alquilada } = c.estado;
  const lista = cuentas.filter(x => x.tipo === 'piscina');

  return (
    <>
      <h1>Piscina</h1>
      {alquilada ? (
        <p className="aviso-caja">Hoy la piscina está alquilada por {alquilada}. No se venden horas sueltas.</p>
      ) : (
        <form className="caja" ref={form} onSubmit={e => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void ejecutar('piscina/abrir', { nombre: String(f.get('nombre') ?? ''), personas: Number(f.get('personas')) }).then(ok => ok && form.current?.reset());
        }}>
          <div className="campos">
            <label>Nombre<input name="nombre" required maxLength={40} /></label>
            <label>Personas<input name="personas" type="number" min={1} max={500} defaultValue={1} required /></label>
          </div>
          <button className="btn" disabled={ocupado}>Iniciar tiempo</button>{' '}
          <span className="nota">{bs(config.piscina.precio)} la hora por {config.piscina.modo}</span>
        </form>
      )}
      <div className="rejilla">{lista.map(x => <TarjetaCuenta key={x.id} c={x} titulo={`${x.nombre} (${x.personas})`} ctx={c} />)}</div>
      {!lista.length && <p className="vacio">No hay nadie en la piscina.</p>}
    </>
  );
}
