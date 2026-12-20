export function SelectorPago({ metodos, valor, alCambiar }: { metodos: string[]; valor?: string; alCambiar?: (v: string) => void }) {
  const controlado = valor !== undefined && alCambiar !== undefined;
  return (
    <label>Forma de pago
      <select name="metodo" {...(controlado ? { value: valor, onChange: e => alCambiar(e.target.value) } : {})}>
        {metodos.map(m => <option key={m} value={m}>{m}</option>)}
      </select>
    </label>
  );
}
