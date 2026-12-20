import { useState } from 'react';
import type { Regla } from '../api/modelos';
import { Casilla, Numero, Seleccion, Texto } from '../componentes/Campos';
import { BotonGuardar, Pestanas } from '../componentes/Pestanas';
import { useBorrador } from '../componentes/useBorrador';
import { importeTiempo } from '../util/cobro';
import { bs, DIAS_CORTOS } from '../util/formato';
import type { Contexto } from './Panel';

type Pestana = 'billar' | 'piscina' | 'eventos' | 'pagos';
const PESTANAS: readonly (readonly [Pestana, string])[] = [['billar', 'Billar'], ['piscina', 'Piscina'], ['eventos', 'Eventos'], ['pagos', 'Pagos']];

function EditorRegla({ valor, alCambiar }: { valor: Regla; alCambiar: (r: Partial<Regla>) => void }) {
  return (
    <>
      <Numero texto="Cobrar cada (minutos)" ayuda="1 = por minuto, 60 = por hora completa" paso={1} valor={valor.bloque} alCambiar={bloque => alCambiar({ bloque })} />
      <Numero texto="Mínimo a cobrar (minutos)" ayuda="0 = sin mínimo" paso={1} valor={valor.minimo} alCambiar={minimo => alCambiar({ minimo })} />
      <Numero texto="Tolerancia (minutos)" ayuda="Minutos extra que no se cobran" paso={1} valor={valor.tolerancia} alCambiar={tolerancia => alCambiar({ tolerancia })} />
    </>
  );
}

const ejemplo = (r: Regla, precio: number): string => [20, 35, 70].map(m => `${m} min = ${bs(importeTiempo(m * 60000, precio, r))}`).join(' · ');

export function Configuracion({ c }: { c: Contexto }) {
  const { borrador: b, cambiar, guardar, guardando } = useBorrador(c.estado.config);
  const [pestana, setPestana] = useState<Pestana>('billar');

  return (
    <>
      <h1>Configuración</h1>
      <Pestanas lista={PESTANAS} activa={pestana} alElegir={setPestana} />

      {pestana === 'billar' && (
        <>
          <div className="caja"><h2>Mesas y precio por hora</h2>
            {b.billar.mesas.map((m, i) => (
              <div className="campos" key={m.id}>
                <Texto texto="Nombre de la mesa" valor={m.nombre} alCambiar={v => cambiar(d => { const x = d.billar.mesas[i]; if (x) x.nombre = v; })} />
                <Numero texto="Precio por hora (Bs)" valor={m.precio} alCambiar={v => cambiar(d => { const x = d.billar.mesas[i]; if (x) x.precio = v; })} />
                <div><button className="btn mal" onClick={() => cambiar(d => { d.billar.mesas.splice(i, 1); })}>Quitar mesa</button></div>
              </div>
            ))}
            {!b.billar.mesas.length && <p className="vacio">Sin mesas todavía.</p>}
            <button className="btn sec" onClick={() => cambiar(d => {
              const id = Math.max(0, ...d.billar.mesas.map(x => x.id)) + 1;
              d.billar.mesas.push({ id, nombre: `Mesa ${d.billar.mesas.length + 1}`, precio: d.billar.mesas.at(-1)?.precio ?? 0 });
            })}>+ Agregar mesa</button>
          </div>
          <div className="caja"><h2>Cómo se cobra el tiempo</h2>
            <div className="campos"><EditorRegla valor={b.billar} alCambiar={r => cambiar(d => { Object.assign(d.billar, r); })} /></div>
            <p className="nota">Ejemplo con la primera mesa: {ejemplo(b.billar, b.billar.mesas[0]?.precio ?? 0)}</p>
          </div>
          <div className="caja"><h2>Tarifas especiales (opcional)</h2>
            <p className="nota">Otro precio por hora en ciertos días y horarios. Se aplica según la hora en que empieza la partida.</p>
            {b.billar.especiales.map((e, i) => (
              <div className="item" key={i}>
                <div className="campos">
                  <Texto texto="Nombre" valor={e.nombre} alCambiar={v => cambiar(d => { const x = d.billar.especiales[i]; if (x) x.nombre = v; })} />
                  <Texto texto="Desde" tipo="time" valor={e.desde} alCambiar={v => cambiar(d => { const x = d.billar.especiales[i]; if (x) x.desde = v; })} />
                  <Texto texto="Hasta" tipo="time" valor={e.hasta} alCambiar={v => cambiar(d => { const x = d.billar.especiales[i]; if (x) x.hasta = v; })} />
                  <Numero texto="Precio por hora (Bs)" valor={e.precio} alCambiar={v => cambiar(d => { const x = d.billar.especiales[i]; if (x) x.precio = v; })} />
                </div>
                <div className="dias">
                  {DIAS_CORTOS.map((nombre, n) => (
                    <Casilla key={nombre} texto={nombre} valor={e.dias.includes(n)} alCambiar={marcado => cambiar(d => {
                      const x = d.billar.especiales[i];
                      if (x) x.dias = marcado ? [...new Set([...x.dias, n])] : x.dias.filter(y => y !== n);
                    })} />
                  ))}
                  <button className="btn mal chico" onClick={() => cambiar(d => { d.billar.especiales.splice(i, 1); })}>Quitar</button>
                </div>
              </div>
            ))}
            <button className="btn sec" onClick={() => cambiar(d => { d.billar.especiales.push({ nombre: 'Fin de semana', dias: [5, 6], desde: '18:00', hasta: '23:59', precio: 0 }); })}>+ Agregar tarifa</button>
          </div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['billar'])} />
        </>
      )}

      {pestana === 'piscina' && (
        <>
          <div className="caja"><h2>Piscina por hora</h2>
            <div className="campos">
              <Seleccion texto="Se cobra" valor={b.piscina.modo} opciones={[['persona', 'Por persona'], ['grupo', 'Por grupo (precio único)']]}
                alCambiar={v => cambiar(d => { d.piscina.modo = v === 'grupo' ? 'grupo' : 'persona'; })} />
              <Numero texto="Precio por hora (Bs)" valor={b.piscina.precio} alCambiar={v => cambiar(d => { d.piscina.precio = v; })} />
              <EditorRegla valor={b.piscina} alCambiar={r => cambiar(d => { Object.assign(d.piscina, r); })} />
            </div>
            <p className="nota">Ejemplo: {ejemplo(b.piscina, b.piscina.precio)}{b.piscina.modo === 'persona' ? ' (por persona)' : ''}</p>
          </div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['piscina'])} />
        </>
      )}

      {pestana === 'eventos' && (
        <>
          <div className="caja"><h2>Paquetes de alquiler</h2>
            {b.paquetes.map((p, i) => (
              <div className="item" key={i}>
                <div className="campos">
                  <Texto texto="Nombre" valor={p.nombre} alCambiar={v => cambiar(d => { const x = d.paquetes[i]; if (x) x.nombre = v; })} />
                  <Numero texto="Precio (Bs)" valor={p.precio} alCambiar={v => cambiar(d => { const x = d.paquetes[i]; if (x) x.precio = v; })} />
                </div>
                <div className="dias">
                  <Casilla texto="Incluye la piscina (ese día no se venden horas)" valor={p.bloqueaPiscina} alCambiar={v => cambiar(d => { const x = d.paquetes[i]; if (x) x.bloqueaPiscina = v; })} />
                  <button className="btn mal chico" onClick={() => cambiar(d => { d.paquetes.splice(i, 1); })}>Quitar</button>
                </div>
              </div>
            ))}
            <button className="btn sec" onClick={() => cambiar(d => { d.paquetes.push({ nombre: 'Nuevo paquete', precio: 0, bloqueaPiscina: false }); })}>+ Agregar paquete</button>
          </div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['paquetes'])} />
        </>
      )}

      {pestana === 'pagos' && (
        <>
          <div className="caja"><h2>Formas de pago</h2>
            {b.metodosPago.map((m, i) => (
              <div className="campos" key={i}>
                <Texto texto="Nombre" valor={m} alCambiar={v => cambiar(d => { d.metodosPago[i] = v; })} />
                <div><button className="btn mal" onClick={() => cambiar(d => { d.metodosPago.splice(i, 1); })}>Quitar</button></div>
              </div>
            ))}
            <button className="btn sec" onClick={() => cambiar(d => { d.metodosPago.push(''); })}>+ Agregar forma de pago</button>
          </div>
          <div className="caja"><Casilla texto="Mostrar los precios en la página web" valor={b.mostrarPrecios} alCambiar={v => cambiar(d => { d.mostrarPrecios = v; })} /></div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['metodosPago', 'mostrarPrecios'])} />
        </>
      )}
    </>
  );
}
