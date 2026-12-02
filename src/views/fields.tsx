// Casillas que guardan al salir de ellas (al tocar fuera).
const parse = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(',', '.')));

export function NumInput(props: { value: number; onSave: (n: number) => void; label: string; min?: number; max?: number; int?: boolean }) {
  return (
    <label class="field">{props.label}
      <input type="text" inputMode="decimal" defaultValue={String(props.value)}
        onBlur={(e) => {
          const el = e.target as HTMLInputElement;
          let n = parse(el.value);
          if (props.int) n = Math.round(n);
          if (Number.isNaN(n) || n < (props.min ?? 0) || n > (props.max ?? Infinity) || n === props.value) {
            el.value = String(props.value);
            return;
          }
          props.onSave(n);
        }} />
    </label>
  );
}

export function TextInput(props: { value: string; onSave: (s: string) => void; label: string; allowEmpty?: boolean; type?: string }) {
  return (
    <label class="field">{props.label}
      <input {...({ type: props.type ?? 'text' } as object)} defaultValue={props.value}
        onBlur={(e) => {
          const el = e.target as HTMLInputElement;
          const s = el.value.trim();
          if ((!s && !props.allowEmpty) || s === props.value) {
            if (!s && !props.allowEmpty) el.value = props.value;
            return;
          }
          props.onSave(s);
        }} />
    </label>
  );
}
