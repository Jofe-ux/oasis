import { useRef, useState } from 'react';
import { useOperacion, useUsuarios } from '../api/consultas';
import type { Usuario } from '../api/modelos';
import { Modal } from '../componentes/Modal';
import type { Contexto } from './Panel';

type Accion = { tipo: 'clave' | 'borrar'; usuario: Usuario } | null;

export function UsuariosPantalla({ c }: { c: Contexto }) {
  const { ejecutar, ocupado } = useOperacion();
  const { data: usuarios, error } = useUsuarios();
  const form = useRef<HTMLFormElement>(null);
  const [accion, setAccion] = useState<Accion>(null);
  const cerrar = () => setAccion(null);

  return (
    <>
      <h1>Usuarios</h1>
      <form className="caja" ref={form} onSubmit={e => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const t = (k: string) => String(f.get(k) ?? '');
        void ejecutar('usuarios', { nombre: t('nombre'), usuario: t('usuario'), clave: t('clave'), rol: t('rol') }, 'Usuario creado').then(ok => ok && form.current?.reset());
      }}>
        <div className="campos">
          <label>Nombre<input name="nombre" required /></label>
          <label>Usuario<input name="usuario" required autoComplete="off" /></label>
          <label>Contraseña (mínimo 8)<input name="clave" type="password" minLength={8} required autoComplete="new-password" /></label>
          <label>Permiso<select name="rol"><option value="cajero">Cajero: cobra y vende</option><option value="admin">Administrador: todo</option></select></label>
        </div>
        <button className="btn" disabled={ocupado}>Crear usuario</button>
      </form>

      <div className="caja">
        {error && <p className="error" role="alert">{error.message}</p>}
        <div className="tabla"><table>
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Permiso</th><th></th></tr></thead>
          <tbody>{(usuarios ?? []).map(u => (
            <tr key={u.id}>
              <td>{u.nombre}</td><td>{u.usuario}</td><td>{u.rol === 'admin' ? 'Administrador' : 'Cajero'}</td>
              <td><div className="botones">
                <button className="btn sec chico" onClick={() => setAccion({ tipo: 'clave', usuario: u })}>Cambiar contraseña</button>
                {u.id !== c.usuario.id && <button className="btn mal chico" onClick={() => setAccion({ tipo: 'borrar', usuario: u })}>Borrar</button>}
              </div></td>
            </tr>
          ))}</tbody>
        </table></div>
      </div>

      <div className="caja"><h2>Respaldo</h2>
        <p className="nota">Descarga todos los datos y fotos en un archivo. Guárdalo en un lugar seguro: contiene la información del negocio.</p>
        <a className="btn" href="/api/respaldo" download>Descargar respaldo</a>
      </div>

      {accion?.tipo === 'clave' && (
        <Modal titulo={`Cambiar contraseña de ${accion.usuario.nombre}`} aceptar="Guardar" alCerrar={cerrar}
          alAceptar={d => ejecutar('usuarios/clave', { id: accion.usuario.id, clave: d.clave }, 'Contraseña cambiada')}>
          <label>Nueva contraseña<input name="clave" type="password" minLength={8} required autoComplete="new-password" /></label>
        </Modal>
      )}
      {accion?.tipo === 'borrar' && (
        <Modal titulo={`Borrar a ${accion.usuario.nombre}`} aceptar="Borrar" alCerrar={cerrar} alAceptar={() => ejecutar('usuarios/borrar', { id: accion.usuario.id }, 'Usuario borrado')}>
          <p>Ya no podrá ingresar al panel.</p>
        </Modal>
      )}
    </>
  );
}
