import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface Contexto { avisar: (texto: string, mal?: boolean) => void }
const AvisosContexto = createContext<Contexto>({ avisar: () => {} });
export const useAvisos = (): Contexto => useContext(AvisosContexto);

export function Avisos({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean } | null>(null);
  const temporizador = useRef<number>(0);
  const avisar = useCallback((texto: string, mal = false) => {
    setAviso({ texto, mal });
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => setAviso(null), mal ? 6000 : 2500);
  }, []);
  return (
    <AvisosContexto value={{ avisar }}>
      {children}
      <div id="avisos" role="status" aria-live="polite">{aviso && <div className={aviso.mal ? 'mal' : ''}>{aviso.texto}</div>}</div>
    </AvisosContexto>
  );
}
