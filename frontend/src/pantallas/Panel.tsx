import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import type { Estado, Usuario } from '../api/modelos';
import { api } from '../api/cliente';
import { claves, useEstado } from '../api/consultas';
import { useAhora } from '../util/dia';
import { Billar } from './Billar';
import { Configuracion } from './Configuracion';
import { Inventario } from './Inventario';
import { Piscina } from './Piscina';
import { Reservas } from './Reservas';
import { UsuariosPantalla } from './Usuarios';
import { Ventas } from './Ventas';
import { PaginaWeb } from './PaginaWeb';

// Los gráficos pesan bastante: solo se descargan al abrir Caja.
const Caja = lazy(() => import('./Caja').then(m => ({ default: m.Caja })));

export interface Contexto { usuario: Usuario; estado: Estado; ahora: number; admin: boolean; ir: (v: Vista) => void }
export type Vista = 'billar' | 'piscina' | 'ventas' | 'inventario' | 'reservas' | 'caja' | 'negocio' | 'web' | 'usuarios';

const MENU: readonly (readonly [Vista, string, boolean])[] = [
  ['billar', 'Billar', false], ['piscina', 'Piscina', false], ['ventas', 'Ventas', false], ['inventario', 'Inventario', false],
  ['reservas', 'Reservas', false], ['caja', 'Caja', false], ['negocio', 'Configuración', true], ['web', 'Página web', true], ['usuarios', 'Usuarios', true],
];

export function Panel({ usuario }: { usuario: Usuario }) {
  const cliente = useQueryClient();
  const [vista, setVista] = useState<Vista>('billar');
  const consulta = useEstado();
  const desfase = consulta.data ? consulta.data.ahora - consulta.dataUpdatedAt : 0;
  const ahora = useAhora(desfase);
  const admin = usuario.rol === 'admin';

  const salir = async () => {
    await api.salir().catch(() => undefined);
    cliente.clear();
    await cliente.invalidateQueries({ queryKey: claves.yo });
  };

  let contenido: ReactNode;
  if (consulta.isPending) contenido = <p className="cargando">Cargando…</p>;
  else if (!consulta.data) contenido = <p className="cargando" role="alert">{consulta.error?.message ?? 'No se pudieron cargar los datos.'}</p>;
  else {
    const c: Contexto = { usuario, estado: consulta.data, ahora, admin, ir: setVista };
    contenido = {
      billar: <Billar c={c} />, piscina: <Piscina c={c} />, ventas: <Ventas c={c} />, inventario: <Inventario c={c} />,
      reservas: <Reservas c={c} />, caja: <Suspense fallback={<p className="cargando">Cargando…</p>}><Caja c={c} /></Suspense>, negocio: <Configuracion c={c} />, web: <PaginaWeb c={c} />, usuarios: <UsuariosPantalla c={c} />,
    }[vista];
  }

  return (
    <div className="panel">
      <aside>
        <strong>{consulta.data?.config.negocio.nombre ?? 'Oasis'}</strong>
        {MENU.filter(([, , soloAdmin]) => !soloAdmin || admin).map(([id, texto]) => (
          <button key={id} aria-current={vista === id ? 'page' : undefined} onClick={() => setVista(id)}>{texto}</button>
        ))}
        <div className="abajo">
          <a href="/" target="_blank" rel="noopener">Ver la web</a>
          <button onClick={() => void salir()}>Salir ({usuario.nombre})</button>
        </div>
      </aside>
      <main>{consulta.isError && consulta.data && <p className="aviso-caja" role="alert">{consulta.error.message}</p>}{contenido}</main>
    </div>
  );
}
