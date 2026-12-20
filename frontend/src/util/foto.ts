import { api } from '../api/cliente';

/** Reduce la foto antes de subirla, así la web carga rápido aunque venga de la cámara. */
export async function subirFoto(archivo: File): Promise<string> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => { throw new Error('No se pudo leer la imagen.'); });
  const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const dibujo = lienzo.getContext('2d');
  if (!dibujo) throw new Error('No se pudo procesar la imagen.');
  dibujo.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  // WEBP conserva la transparencia de los logos.
  return (await api.foto(lienzo.toDataURL('image/webp', 0.85))).url;
}
