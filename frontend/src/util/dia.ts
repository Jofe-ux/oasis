/** Hora del servidor: se corrige la diferencia entre el reloj de este equipo y el del servidor. */
import { useEffect, useState } from 'react';

export function useAhora(desfase: number): number {
  const [ahora, setAhora] = useState(() => Date.now() + desfase);
  useEffect(() => {
    setAhora(Date.now() + desfase);
    const t = window.setInterval(() => setAhora(Date.now() + desfase), 1000);
    return () => window.clearInterval(t);
  }, [desfase]);
  return ahora;
}
