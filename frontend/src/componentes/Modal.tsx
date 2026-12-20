import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';

interface Props {
  titulo: string;
  aceptar: string;
  /** Recibe los campos del formulario como texto. Devuelve true si salió bien (se cierra). */
  alAceptar: (campos: Record<string, string>) => void | Promise<unknown>;
  alCerrar: () => void;
  peligro?: boolean;
  children?: ReactNode;
}

const aTexto = (form: HTMLFormElement): Record<string, string> =>
  Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, typeof v === 'string' ? v : '']));

/** Ventana de confirmación con el elemento <dialog> del navegador (maneja foco y Escape). */
export function Modal({ titulo, aceptar, alAceptar, alCerrar, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const campos = aTexto(e.currentTarget);
    alCerrar();
    void alAceptar(campos);
  };

  return (
    <dialog ref={ref} onClose={alCerrar}>
      <form onSubmit={enviar}>
        <h2>{titulo}</h2>
        {children}
        <div className="botones">
          <button className="btn" type="submit">{aceptar}</button>
          <button className="btn sec" type="button" onClick={alCerrar}>Volver</button>
        </div>
      </form>
    </dialog>
  );
}
