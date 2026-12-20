import { useOperacion } from '../api/consultas';
import { TarjetaCuenta } from '../componentes/TarjetaCuenta';
import { precioVigente } from '../util/cobro';
import { bs } from '../util/formato';
import type { Contexto } from './Panel';

export function Billar({ c }: { c: Contexto }) {
  const { ejecutar, ocupado } = useOperacion();
  const { config, cuentas } = c.estado;
  const { mesas, especiales } = config.billar;

  if (!mesas.length) {
    return (
      <>
        <h1>Billar</h1>
        <div className="caja">
          <p>Todavía no hay mesas registradas.</p>
          {c.admin ? <button className="btn" onClick={() => c.ir('negocio')}>Agregar mesas</button> : <p className="nota">Pide al administrador que las registre.</p>}
        </div>
      </>
    );
  }

  const ocupadas = cuentas.filter(x => x.tipo === 'billar').length;
  return (
    <>
      <h1>Billar</h1>
      <p className="nota">{ocupadas} de {mesas.length} mesas ocupadas</p>
      <div className="rejilla">
        {mesas.map(m => {
          const cuenta = cuentas.find(x => x.mesa === m.id);
          if (cuenta) return <TarjetaCuenta key={m.id} c={cuenta} titulo={m.nombre} ctx={c} />;
          return (
            <article className="mesa" key={m.id}>
              <h3>{m.nombre} <span className="etiqueta">Libre</span></h3>
              <p className="reloj">00:00:00</p>
              <p className="monto">{bs(precioVigente(m.precio, especiales, new Date(c.ahora)))} <small>la hora</small></p>
              <div className="botones"><button className="btn" disabled={ocupado} onClick={() => void ejecutar('billar/abrir', { mesa: m.id })}>Iniciar</button></div>
            </article>
          );
        })}
      </div>
    </>
  );
}
