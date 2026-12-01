import { createClient } from '@supabase/supabase-js';

// La clave "publishable" es pública por diseño: la seguridad real la ponen
// las reglas (RLS) de la base de datos, que solo dejan ver tus propios datos.
const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_KEY as string;

export const supabase = createClient(url, key);
