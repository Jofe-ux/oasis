import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../api/cliente';
import { claves } from '../api/consultas';

export function Entrar({ primera, pideCodigo }: { primera: boolean; pideCodigo: boolean }) {
  const cliente = useQueryClient();
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const texto = (k: string) => String(f.get(k) ?? '');
    setEnviando(true);
    setError('');
    try {
      if (primera) await api.primerUsuario({ usuario: texto('usuario'), nombre: texto('nombre'), clave: texto('clave'), codigo: texto('codigo') });
      else await api.entrar({ usuario: texto('usuario'), clave: texto('clave') });
      await cliente.invalidateQueries({ queryKey: claves.yo });
    } catch (x) {
      setError(x instanceof Error ? x.message : 'Ocurrió un error.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="entrar">
      <form onSubmit={e => void enviar(e)}>
        <h1>{primera ? 'Crea la cuenta del dueño' : 'Ingresar al panel'}</h1>
        {primera && <label>Tu nombre<input name="nombre" required maxLength={60} /></label>}
        <label>Usuario<input name="usuario" required autoComplete="username" /></label>
        {primera && pideCodigo && <label>Código de instalación<input name="codigo" required autoComplete="off" /><small>Está en el servidor, en la variable CODIGO_INSTALACION.</small></label>}
        <label>Contraseña{primera ? ' (mínimo 8)' : ''}
          <input name="clave" type="password" required minLength={primera ? 8 : undefined} autoComplete={primera ? 'new-password' : 'current-password'} />
        </label>
        <p className="error" role="alert">{error}</p>
        <button className="btn" disabled={enviando}>{primera ? 'Crear cuenta' : 'Entrar'}</button>
        <a href="/">Volver a la web</a>
      </form>
    </div>
  );
}
