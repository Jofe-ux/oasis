import { useState } from 'react';
import { useAvisos } from './Avisos';
import { subirFoto } from '../util/foto';

/** Muestra la foto actual y deja subir otra. La foto queda subida al instante; el cambio se guarda con "Guardar cambios". */
export function FotoCampo({ texto, url, alCambiar }: { texto: string; url: string; alCambiar: (nueva: string) => void }) {
  const { avisar } = useAvisos();
  const [subiendo, setSubiendo] = useState(false);
  return (
    <div className="foto-campo">
      <label>{texto}</label>
      <img src={url || 'data:,'} alt={url ? texto : 'Sin imagen'} />
      <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Subir ${texto}`} disabled={subiendo}
        onChange={e => {
          const archivo = e.target.files?.[0];
          if (!archivo) return;
          setSubiendo(true);
          subirFoto(archivo)
            .then(nueva => { alCambiar(nueva); avisar('Foto cargada. Pulsa "Guardar cambios".'); })
            .catch((x: unknown) => avisar(x instanceof Error ? x.message : 'No se pudo subir la foto.', true))
            .finally(() => { setSubiendo(false); e.target.value = ''; });
        }} />
      {url && <button type="button" className="btn mal chico" onClick={() => alCambiar('')}>Quitar</button>}
    </div>
  );
}
