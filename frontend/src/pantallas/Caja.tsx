import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useReporte } from '../api/consultas';
import type { Cobro } from '../api/modelos';
import { centavos } from '../util/cobro';
import { bs, fecha, hora } from '../util/formato';
import type { Contexto } from './Panel';

const COLORES = ['#0e7c86', '#ff8a5b', '#0b2530', '#d98c00', '#5a6d75'];

const suma = (lista: Cobro[], campo: 'total' | 'tiempo' | 'productos' | 'costo'): number =>
  lista.reduce((t, x) => t + centavos(x[campo] ?? 0), 0) / 100;

function agrupar(cobros: Cobro[], clave: 'servicio' | 'metodo') {
  return [...new Set(cobros.map(x => x[clave]))].map(nombre => ({ nombre, total: suma(cobros.filter(x => x[clave] === nombre), 'total') }));
}

function Grafico({ datos }: { datos: { nombre: string; total: number }[] }) {
  if (!datos.length) return <p className="vacio">Sin datos.</p>;
  return (
    <div className="grafico" role="img" aria-label={datos.map(d => `${d.nombre}: ${bs(d.total)}`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} layout="vertical" margin={{ left: 10, right: 30 }}>
          <CartesianGrid horizontal={false} stroke="#dbe3e5" />
          <XAxis type="number" tickFormatter={(v: number) => bs(v)} />
          <YAxis type="category" dataKey="nombre" width={90} />
          <Tooltip formatter={(v: unknown) => bs(Number(v))} />
          <Bar dataKey="total" radius={[0, 6, 6, 0]}>{datos.map((_, i) => <Cell key={i} fill={COLORES[i % COLORES.length]} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Caja({ c }: { c: Contexto }) {
  const hoy = c.estado.hoy;
  const [rango, setRango] = useState({ desde: hoy, hasta: hoy });
  const [aplicado, setAplicado] = useState(rango);
  const { data: cobros, error } = useReporte(aplicado.desde, aplicado.hasta);

  return (
    <>
      <h1>Caja y reportes</h1>
      {c.admin ? (
        <form className="caja" onSubmit={e => { e.preventDefault(); setAplicado(rango); }}>
          <div className="campos">
            <label>Desde<input type="date" value={rango.desde} onChange={e => setRango({ ...rango, desde: e.target.value })} /></label>
            <label>Hasta<input type="date" value={rango.hasta} onChange={e => setRango({ ...rango, hasta: e.target.value })} /></label>
          </div>
          <button className="btn">Ver</button>
        </form>
      ) : <p className="nota">Cobros de hoy.</p>}

      {error && <p className="aviso-caja" role="alert">{error.message}</p>}
      {cobros && (
        <>
          <div className="totales">
            <div>Total cobrado<strong>{bs(suma(cobros, 'total'))}</strong></div>
            <div>Por tiempo<strong>{bs(suma(cobros, 'tiempo'))}</strong></div>
            <div>Por productos<strong>{bs(suma(cobros, 'productos'))}</strong></div>
            {c.admin && <div>Ganancia en productos<strong>{bs(suma(cobros, 'productos') - suma(cobros, 'costo'))}</strong></div>}
          </div>
          <div className="caja"><h2>Por servicio</h2><Grafico datos={agrupar(cobros, 'servicio')} /></div>
          <div className="caja"><h2>Por forma de pago</h2><Grafico datos={agrupar(cobros, 'metodo')} /></div>
          <div className="caja">
            {cobros.length ? (
              <div className="tabla"><table>
                <thead><tr><th>Fecha y hora</th><th>Servicio</th><th>Detalle</th><th>Pago</th><th>Usuario</th><th>Total</th></tr></thead>
                <tbody>{cobros.map(x => (
                  <tr key={x.id}><td>{fecha(x.dia)} {hora(x.cuando)}</td><td>{x.servicio}</td><td>{x.detalle}</td><td>{x.metodo}</td><td>{x.usuario}</td><td className="num">{bs(x.total)}</td></tr>
                ))}</tbody>
              </table></div>
            ) : <p className="vacio">Sin cobros en estas fechas.</p>}
          </div>
        </>
      )}
    </>
  );
}
