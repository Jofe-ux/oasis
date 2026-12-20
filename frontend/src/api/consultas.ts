import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useAvisos } from '../componentes/Avisos';
import { api, ErrorApi } from './cliente';

export const claves = {
  yo: ['yo'] as const,
  estado: ['estado'] as const,
  reporte: (desde: string, hasta: string) => ['reporte', desde, hasta] as const,
  movimientos: ['movimientos'] as const,
  usuarios: ['usuarios'] as const,
};

/** Olvida todos los datos de la sesión que termina y vuelve a preguntar quién está dentro (nadie: aparece la pantalla de entrada). */
export async function reiniciarSesion(cliente: QueryClient): Promise<void> {
  cliente.removeQueries({ predicate: q => q.queryKey[0] !== claves.yo[0] });
  await cliente.refetchQueries({ queryKey: claves.yo });
}

export const useSesion = () => useQuery({ queryKey: claves.yo, queryFn: api.yo, staleTime: Infinity, retry: false });

/** Datos de caja. Se refrescan solos por si se usa el panel desde otro equipo. */
export const useEstado = () => useQuery({ queryKey: claves.estado, queryFn: api.estado, refetchInterval: 20_000, retry: false });

export const useReporte = (desde: string, hasta: string) => useQuery({ queryKey: claves.reporte(desde, hasta), queryFn: () => api.reporte(desde, hasta) });
export const useMovimientos = () => useQuery({ queryKey: claves.movimientos, queryFn: api.movimientos });
export const useUsuarios = () => useQuery({ queryKey: claves.usuarios, queryFn: api.usuarios });

/**
 * Envía un cambio al servidor, avisa el resultado y vuelve a pedir los datos.
 * Devuelve true si salió bien. Si falla, igual se refrescan los datos (por ejemplo tras un 409).
 */
export function useOperacion() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const [pendientes, setPendientes] = useState(0);

  const ejecutar = useCallback(async (ruta: string, cuerpo: unknown, mensaje?: string): Promise<boolean> => {
    setPendientes(n => n + 1);
    try {
      await api.operacion(ruta, cuerpo);
      if (mensaje) avisar(mensaje);
      return true;
    } catch (e) {
      avisar(e instanceof ErrorApi ? e.message : 'Ocurrió un error.', true);
      return false;
    } finally {
      setPendientes(n => n - 1);
      await Promise.all(['estado', 'reporte', 'movimientos', 'usuarios'].map(k => cliente.invalidateQueries({ queryKey: [k] })));
    }
  }, [cliente, avisar]);

  return { ejecutar, ocupado: pendientes > 0 };
}
