// ¿Hay conexión de verdad? "navigator.onLine" a veces dice que no aunque sí haya internet
// (VPN, wifi cambiando de red…). Por eso, antes de decir "sin conexión", se comprueba
// con una petición real a la base de datos.
const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_KEY as string;

export async function ping(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, cache: 'no-store', signal: ctrl.signal });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

/** true si el navegador cree que hay conexión, o si una petición real lo confirma. */
export async function reallyOnline(): Promise<boolean> {
  if (navigator.onLine) return true;
  return ping();
}
