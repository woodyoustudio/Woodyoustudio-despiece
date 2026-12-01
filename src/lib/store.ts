// Capa de guardado de datos. Toda la app habla con la base de datos SOLO desde aquí,
// así cambiar de sitio (o conectar el CRM) no obliga a tocar las pantallas.
import { supabase } from './supabase';
import type { Board, Edging, Piece, Project } from './types';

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

export const projects = {
  list: async (): Promise<Project[]> =>
    check(await supabase.from('despiece_projects').select('*').order('updated_at', { ascending: false })),
  get: async (id: string): Promise<Project> =>
    check(await supabase.from('despiece_projects').select('*').eq('id', id).single()),
  add: async (p: Pick<Project, 'name' | 'client' | 'project_date'>): Promise<Project> =>
    check(await supabase.from('despiece_projects').insert(p).select().single()),
  update: async (id: string, p: Partial<Omit<Project, 'id'>>) =>
    check(await supabase.from('despiece_projects').update({ ...p, updated_at: new Date().toISOString() }).eq('id', id)),
  remove: async (id: string) => check(await supabase.from('despiece_projects').delete().eq('id', id)),
};

const touch = (projectId: string) =>
  supabase.from('despiece_projects').update({ updated_at: new Date().toISOString() }).eq('id', projectId);

export const pieces = {
  list: async (projectId: string): Promise<Piece[]> =>
    check(await supabase.from('despiece_pieces').select('*').eq('project_id', projectId).order('position').order('created_at')),
  add: async (p: Partial<Piece> & { project_id: string; length_mm: number; width_mm: number }): Promise<Piece> => {
    const r = check(await supabase.from('despiece_pieces').insert(p).select().single()) as Piece;
    await touch(p.project_id);
    return r;
  },
  update: async (id: string, projectId: string, p: Partial<Omit<Piece, 'id' | 'project_id'>>) => {
    check(await supabase.from('despiece_pieces').update(p).eq('id', id));
    await touch(projectId);
  },
  remove: async (id: string, projectId: string) => {
    check(await supabase.from('despiece_pieces').delete().eq('id', id));
    await touch(projectId);
  },
};
