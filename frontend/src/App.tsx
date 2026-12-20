import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { cuandoSePierdeLaSesion } from './api/cliente';
import { claves, useSesion } from './api/consultas';
import { Entrar } from './pantallas/Entrar';
import { Panel } from './pantallas/Panel';

export function App() {
  const cliente = useQueryClient();
  const sesion = useSesion();

  // Si el servidor dice que la sesión se cerró (venció o cambiaron la contraseña), vuelve a la pantalla de entrada.
  useEffect(() => {
    cuandoSePierdeLaSesion(() => {
      cliente.clear();
      void cliente.invalidateQueries({ queryKey: claves.yo });
    });
  }, [cliente]);

  if (sesion.isPending) return <p className="cargando">Cargando…</p>;
  if (sesion.isError) return <p className="cargando" role="alert">{sesion.error.message}</p>;
  const { usuario, sinUsuarios, pideCodigo } = sesion.data;
  return usuario ? <Panel usuario={usuario} /> : <Entrar primera={sinUsuarios} pideCodigo={pideCodigo} />;
}
