import { useState } from 'react';
import { useOperacion } from '../api/consultas';
import type { Dia, Servicio } from '../api/modelos';
import { useAvisos } from '../componentes/Avisos';
import { Area, Casilla, Seleccion, Texto } from '../componentes/Campos';
import { FotoCampo } from '../componentes/FotoCampo';
import { BotonGuardar, Pestanas } from '../componentes/Pestanas';
import { useBorrador } from '../componentes/useBorrador';
import { DIAS_CORTOS } from '../util/formato';
import { subirFoto } from '../util/foto';
import type { Contexto } from './Panel';

type Pestana = 'datos' | 'apariencia' | 'contenido' | 'galeria' | 'horarios' | 'preguntas';
const PESTANAS: readonly (readonly [Pestana, string])[] = [
  ['datos', 'Datos'], ['apariencia', 'Logo y colores'], ['contenido', 'Nosotros y servicios'], ['galeria', 'Galería'], ['horarios', 'Horarios'], ['preguntas', 'Preguntas'],
];
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0] as const;
type ClaveNegocio = keyof Contexto['estado']['config']['negocio'];

export function PaginaWeb({ c }: { c: Contexto }) {
  const { borrador: b, cambiar, guardar, guardando } = useBorrador(c.estado.config);
  const [pestana, setPestana] = useState<Pestana>('datos');
  const { ejecutar } = useOperacion();
  const { avisar } = useAvisos();

  const dato = (clave: ClaveNegocio, texto: string, tipo = 'text', ayuda?: string) => (
    <Texto texto={texto} tipo={tipo} ayuda={ayuda} valor={b.negocio[clave]} alCambiar={v => cambiar(d => { d.negocio[clave] = v; })} />
  );
  const servicio = (i: number, editar: (s: Servicio) => void) => cambiar(d => { const s = d.servicios[i]; if (s) editar(s); });

  const agregarFotos = async (archivos: FileList) => {
    avisar('Subiendo fotos…');
    try {
      const nuevas: string[] = [];
      for (const a of archivos) nuevas.push(await subirFoto(a));
      await ejecutar('config', { seccion: 'galeria', valor: [...c.estado.config.galeria, ...nuevas] }, 'Fotos agregadas');
    } catch (e) { avisar(e instanceof Error ? e.message : 'No se pudo subir la foto.', true); }
  };

  return (
    <>
      <h1>Página web</h1>
      <Pestanas lista={PESTANAS} activa={pestana} alElegir={setPestana} />

      {pestana === 'datos' && (
        <>
          <div className="caja"><h2>Datos del negocio</h2>
            <div className="campos">
              {dato('nombre', 'Nombre')}{dato('eslogan', 'Título principal')}
              <Area texto="Descripción corta" valor={b.negocio.descripcion} alCambiar={v => cambiar(d => { d.negocio.descripcion = v; })} />
              {dato('telefono', 'Teléfono')}{dato('whatsapp', 'WhatsApp con código de país', 'text', 'Ejemplo: 591 y el número')}
              {dato('direccion', 'Dirección')}{dato('mapa', 'Enlace de Google Maps', 'url')}{dato('coordenadas', 'Coordenadas del mapa', 'text', 'latitud,longitud')}
              {dato('facebook', 'Facebook (enlace)', 'url')}{dato('instagram', 'Instagram (enlace)', 'url')}{dato('tiktok', 'TikTok (enlace)', 'url')}
            </div>
          </div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['negocio'])} />
        </>
      )}

      {pestana === 'apariencia' && (
        <>
          <div className="caja"><h2>Logo y fotos principales</h2>
            <div className="campos">
              <FotoCampo texto="Logo" url={b.apariencia.logo} alCambiar={v => cambiar(d => { d.apariencia.logo = v; })} />
              <FotoCampo texto="Foto de portada" url={b.apariencia.portada} alCambiar={v => cambiar(d => { d.apariencia.portada = v; })} />
              <FotoCampo texto="Foto de Nosotros" url={b.apariencia.fotoNosotros} alCambiar={v => cambiar(d => { d.apariencia.fotoNosotros = v; })} />
            </div>
          </div>
          <div className="caja"><h2>Colores</h2>
            <div className="campos">
              <Texto texto="Principal" tipo="color" valor={b.apariencia.principal} alCambiar={v => cambiar(d => { d.apariencia.principal = v; })} />
              <Texto texto="Botones" tipo="color" valor={b.apariencia.acento} alCambiar={v => cambiar(d => { d.apariencia.acento = v; })} />
              <Texto texto="Fondo oscuro" tipo="color" valor={b.apariencia.oscuro} alCambiar={v => cambiar(d => { d.apariencia.oscuro = v; })} />
            </div>
          </div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['apariencia'])} />
        </>
      )}

      {pestana === 'contenido' && (
        <>
          <div className="caja"><h2>Nosotros</h2>
            <div className="campos">
              <Texto texto="Título" valor={b.nosotros.titulo} alCambiar={v => cambiar(d => { d.nosotros.titulo = v; })} />
              <Area texto="Texto" valor={b.nosotros.texto} alCambiar={v => cambiar(d => { d.nosotros.texto = v; })} />
            </div>
          </div>
          <div className="caja"><h2>Servicios</h2>
            {b.servicios.map((s, i) => (
              <div className="item" key={i}>
                <div className="campos">
                  <Texto texto="Título" valor={s.titulo} alCambiar={v => servicio(i, x => { x.titulo = v; })} />
                  <Texto texto="Ubicación en el local" valor={s.lugar} alCambiar={v => servicio(i, x => { x.lugar = v; })} />
                  <Seleccion texto="Precio que muestra" valor={s.precio} opciones={[['', 'Ninguno'], ['billar', 'Billar'], ['piscina', 'Piscina'], ['eventos', 'Eventos']]}
                    alCambiar={v => servicio(i, x => { x.precio = v === 'billar' || v === 'piscina' || v === 'eventos' ? v : ''; })} />
                  <Area texto="Descripción" valor={s.texto} alCambiar={v => servicio(i, x => { x.texto = v; })} />
                  <FotoCampo texto="Foto" url={s.foto} alCambiar={v => servicio(i, x => { x.foto = v; })} />
                </div>
                <button className="btn mal chico" onClick={() => cambiar(d => { d.servicios.splice(i, 1); })}>Quitar servicio</button>
              </div>
            ))}
            <button className="btn sec" onClick={() => cambiar(d => { d.servicios.push({ titulo: 'Nuevo servicio', lugar: '', texto: '', foto: '', precio: '' }); })}>+ Agregar servicio</button>
          </div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['nosotros', 'servicios'])} />
        </>
      )}

      {pestana === 'galeria' && (
        <div className="caja"><h2>Galería</h2>
          <p className="nota">Las fotos se guardan al subirlas.</p>
          <div className="galeria-admin">
            {c.estado.config.galeria.map((f, i) => (
              <div className="foto-campo" key={f}>
                <img src={f} alt={`Foto ${i + 1}`} />
                <button className="btn mal chico" onClick={() => void ejecutar('config', { seccion: 'galeria', valor: c.estado.config.galeria.filter((_, n) => n !== i) }, 'Foto quitada')}>Quitar</button>
              </div>
            ))}
            {!c.estado.config.galeria.length && <p className="vacio">Sin fotos: la sección no se muestra en la web.</p>}
          </div>
          <label>Agregar fotos
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => { const f = e.target.files; if (f?.length) void agregarFotos(f).finally(() => { e.target.value = ''; }); }} />
          </label>
        </div>
      )}

      {pestana === 'horarios' && (
        <>
          <div className="caja"><h2>Horarios de atención</h2>
            <Casilla texto="Mostrar los horarios en la web" valor={b.horarios.publicar} alCambiar={v => cambiar(d => { d.horarios.publicar = v; })} />
            <p className="nota">Si cierra después de medianoche, pon la hora de la madrugada (por ejemplo 02:00).</p>
            {ORDEN_DIAS.map(n => {
              const dia = b.horarios.dias[n];
              if (!dia) return null;
              const editar = (f: (x: Dia) => void) => cambiar(d => { const x = d.horarios.dias[n]; if (x) f(x); });
              return (
                <div className="campos" key={n}>
                  <Casilla texto={<><b>{DIAS_CORTOS[n]}</b> abierto</>} valor={dia.abierto} alCambiar={v => editar(x => { x.abierto = v; })} />
                  <Texto texto="Abre" tipo="time" valor={dia.de} alCambiar={v => editar(x => { x.de = v; })} />
                  <Texto texto="Cierra" tipo="time" valor={dia.a} alCambiar={v => editar(x => { x.a = v; })} />
                </div>
              );
            })}
          </div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['horarios'])} />
        </>
      )}

      {pestana === 'preguntas' && (
        <>
          <div className="caja"><h2>Preguntas frecuentes</h2>
            {b.preguntas.map((q, i) => (
              <div className="item" key={i}>
                <div className="campos">
                  <Texto texto="Pregunta" valor={q.p} alCambiar={v => cambiar(d => { const x = d.preguntas[i]; if (x) x.p = v; })} />
                  <Area texto="Respuesta" valor={q.r} alCambiar={v => cambiar(d => { const x = d.preguntas[i]; if (x) x.r = v; })} />
                </div>
                <button className="btn mal chico" onClick={() => cambiar(d => { d.preguntas.splice(i, 1); })}>Quitar</button>
              </div>
            ))}
            <button className="btn sec" onClick={() => cambiar(d => { d.preguntas.push({ p: '', r: '' }); })}>+ Agregar pregunta</button>
          </div>
          <BotonGuardar guardando={guardando} alGuardar={() => void guardar(['preguntas'])} />
        </>
      )}
    </>
  );
}
