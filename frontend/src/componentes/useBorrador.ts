import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ErrorApi } from '../api/cliente';
import { claves } from '../api/consultas';
import type { Config, SeccionConfig } from '../api/modelos';
import { useAvisos } from './Avisos';

function copiar<K extends SeccionConfig>(destino: Config, origen: Config, seccion: K): void {
  destino[seccion] = structuredClone(origen[seccion]);
}

/**
 * Copia editable de la configuración. Nada se envía hasta pulsar "Guardar cambios", y al guardar solo
 * se actualizan las secciones guardadas: lo demás que se esté editando no se pierde.
 */
export function useBorrador(config: Config) {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const [borrador, setBorrador] = useState<Config>(() => structuredClone(config));
  const [guardando, setGuardando] = useState(false);

  const cambiar = (editar: (d: Config) => void) => setBorrador(previo => {
    const nuevo = structuredClone(previo);
    editar(nuevo);
    return nuevo;
  });

  const guardar = async (secciones: SeccionConfig[]) => {
    setGuardando(true);
    try {
      for (const seccion of secciones) await api.operacion('config', { seccion, valor: borrador[seccion] });
      const fresco = await api.estado();
      cliente.setQueryData(claves.estado, fresco);
      setBorrador(previo => {
        const nuevo = structuredClone(previo);
        for (const s of secciones) copiar(nuevo, fresco.config, s);
        return nuevo;
      });
      avisar('Cambios guardados');
    } catch (e) {
      avisar(e instanceof ErrorApi ? e.message : 'Ocurrió un error.', true);
    } finally {
      setGuardando(false);
    }
  };

  return { borrador, cambiar, guardar, guardando };
}
