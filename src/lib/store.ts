// Capa de guardado de datos. Toda la app habla con la base de datos SOLO desde aquí,
// así cambiar de sitio (o conectar el CRM) no obliga a tocar las pantallas.
import { supabase } from './supabase';
import type { Board, Edging } from './types';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export const boards = {
  list: async (): Promise<Board[]> =>
    check(await supabase.from('despiece_boards').select('*').order('material').order('thickness_mm')),
  add: async (b: Omit<Board, 'id'>) => check(await supabase.from('despiece_boards').insert(b).select().single()),
  update: async (id: string, b: Partial<Omit<Board, 'id'>>) =>
    check(await supabase.from('despiece_boards').update(b).eq('id', id).select().single()),
  remove: async (id: string) => check(await supabase.from('despiece_boards').delete().eq('id', id)),
};

export const edgings = {
  list: async (): Promise<Edging[]> =>
    check(await supabase.from('despiece_edgings').select('*').order('name')),
  add: async (e: Omit<Edging, 'id'>) => check(await supabase.from('despiece_edgings').insert(e).select().single()),
  update: async (id: string, e: Partial<Omit<Edging, 'id'>>) =>
    check(await supabase.from('despiece_edgings').update(e).eq('id', id).select().single()),
  remove: async (id: string) => check(await supabase.from('despiece_edgings').delete().eq('id', id)),
};
