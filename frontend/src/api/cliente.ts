// El único lugar donde el panel habla con el servidor.
import type { components } from './esquema';
import type { Cobro, Estado, Movimiento, Sesion, Usuario } from './modelos';

type Esquemas = components['schemas'];

export class ErrorApi extends Error {
  constructor(mensaje: string, readonly estado: number) {
    super(mensaje);
  }
}

let alPerderSesion: () => void = () => {};
/** Lo que hay que hacer cuando el servidor dice que la sesión ya no existe. */
export const cuandoSePierdeLaSesion = (f: () => void): void => { alPerderSesion = f; };

const csrf = (): string => /(?:^|; )csrftoken=([^;]+)/.exec(document.cookie)?.[1] ?? '';

async function pedir<R>(ruta: string, cuerpo?: unknown): Promise<R> {
  let respuesta: Response;
  let datos: unknown;
  try {
    respuesta = await fetch('/api/' + ruta, cuerpo === undefined
      ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf() }, body: JSON.stringify(cuerpo) });
    datos = await respuesta.json();
  } catch {
    throw new ErrorApi('No hay conexión con el servidor.', 0);
  }
  if (!respuesta.ok) {
    const mensaje = typeof datos === 'object' && datos !== null && 'error' in datos ? String(datos.error) : 'Ocurrió un error.';
    if (respuesta.status === 401 && ruta !== 'entrar' && ruta !== 'primer-usuario') alPerderSesion();
    throw new ErrorApi(mensaje, respuesta.status);
  }
  return datos as R;
}

const enviar = (ruta: string, cuerpo: unknown): Promise<Record<string, never>> => pedir(ruta, cuerpo);

export const api = {
  yo: () => pedir<Sesion>('yo'),
  entrar: (c: Esquemas['EntrarInRequest']) => pedir<{ usuario: Usuario }>('entrar', c),
  primerUsuario: (c: Esquemas['PrimerUsuarioInRequest']) => pedir<{ usuario: Usuario }>('primer-usuario', c),
  salir: () => enviar('salir', {}),
  // La configuración viaja como diccionario libre en el esquema; aquí se le da su forma (ver modelos.ts).
  estado: () => pedir<unknown>('estado') as Promise<Estado>,
  reporte: (desde: string, hasta: string) => pedir<Cobro[]>(`reporte?desde=${desde}&hasta=${hasta}`),
  movimientos: () => pedir<Movimiento[]>('movimientos'),
  usuarios: () => pedir<Usuario[]>('usuarios'),
  foto: (datos: string) => pedir<Esquemas['FotoOut']>('foto', { datos } satisfies Esquemas['FotoInRequest']),
  operacion: enviar,
};
