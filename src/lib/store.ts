// Capa de guardado de datos. Toda la app habla con la base de datos SOLO desde aquí,
// así cambiar de sitio (o conectar el CRM) no obliga a tocar las pantallas.
import { supabase } from './supabase';
import { reallyOnline } from './connection';
import type { Board, Edging, Piece, Project } from './types';

export const OFFLINE_MSG = 'Sin conexión: no se ha podido guardar. Sin internet la app es solo de lectura.';
const NETWORK_ERROR = /failed to fetch|load failed|networkerror when attempting|network request failed/i;
export const SERVER_MSG = 'No se pudo conectar con el servidor. Recarga la página o inténtalo en un momento.';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error(OFFLINE_MSG);
    throw new Error(NETWORK_ERROR.test(res.error.message) ? SERVER_MSG : res.error.message);
  }
  return res.data as T;
}

// Copia local de lo último que se ha leído, para poder consultarlo sin internet (solo lectura).
const CACHE_PREFIX = 'despiece-cache:';

function saveCache(key: string, value: unknown) {
  try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value)); } catch { /* sin espacio o bloqueado: no pasa nada */ }
}
function loadCache<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw === null ? undefined : (JSON.parse(raw) as T);
  } catch { return undefined; }
}

/** Borra la copia local (al cerrar sesión, para no dejar datos en un aparato ajeno). */
export function clearCache() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(CACHE_PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* nada */ }
}

/** Lee de internet y guarda copia; si no hay conexión, devuelve la última copia guardada. */
async function cachedRead<T>(key: string, read: () => Promise<T>): Promise<T> {
  if (!(await reallyOnline())) {
    const cached = loadCache<T>(key);
    if (cached !== undefined) return cached; // sin internet de verdad: directo a la copia, sin esperar
    throw new Error(OFFLINE_MSG);
  }
  try {
    const value = await read();
    saveCache(key, value);
    return value;
  } catch (e) {
    if ((e as Error).message === OFFLINE_MSG || (e as Error).message === SERVER_MSG) {
      const cached = loadCache<T>(key);
      if (cached !== undefined) return cached; // la lectura falló: se enseña lo último guardado
    }
    throw e;
  }
}

/** Sin internet no se intenta escribir: avisa al momento (renovar la sesión sin conexión tardaría mucho). */
async function guard() {
  if (!(await reallyOnline())) throw new Error(OFFLINE_MSG);
}

export const boards = {
  list: (): Promise<Board[]> =>
    cachedRead('boards', async () => check(await supabase.from('despiece_boards').select('*').order('material').order('thickness_mm'))),
  add: async (b: Omit<Board, 'id'>) => {
    await guard();
    return check(await supabase.from('despiece_boards').insert(b).select().single());
  },
  update: async (id: string, b: Partial<Omit<Board, 'id'>>) => {
    await guard();
    return check(await supabase.from('despiece_boards').update(b).eq('id', id).select().single());
  },
  remove: async (id: string) => {
    await guard();
    return check(await supabase.from('despiece_boards').delete().eq('id', id));
  },
};

export const edgings = {
  list: (): Promise<Edging[]> =>
    cachedRead('edgings', async () => check(await supabase.from('despiece_edgings').select('*').order('name'))),
  add: async (e: Omit<Edging, 'id'>) => {
    await guard();
    return check(await supabase.from('despiece_edgings').insert(e).select().single());
  },
  update: async (id: string, e: Partial<Omit<Edging, 'id'>>) => {
    await guard();
    return check(await supabase.from('despiece_edgings').update(e).eq('id', id).select().single());
  },
  remove: async (id: string) => {
    await guard();
    return check(await supabase.from('despiece_edgings').delete().eq('id', id));
  },
};

export const projects = {
  list: (): Promise<Project[]> =>
    cachedRead('projects', async () => check(await supabase.from('despiece_projects').select('*').order('updated_at', { ascending: false }))),
  get: (id: string): Promise<Project> =>
    cachedRead(`project:${id}`, async () => check(await supabase.from('despiece_projects').select('*').eq('id', id).single())),
  add: async (p: Pick<Project, 'name' | 'client' | 'project_date'>): Promise<Project> => {
    await guard();
    return check(await supabase.from('despiece_projects').insert(p).select().single());
  },
  update: async (id: string, p: Partial<Omit<Project, 'id'>>) => {
    await guard();
    return check(await supabase.from('despiece_projects').update({ ...p, updated_at: new Date().toISOString() }).eq('id', id));
  },
  remove: async (id: string) => {
    await guard();
    return check(await supabase.from('despiece_projects').delete().eq('id', id));
  },
  /** Copia un despiece entero (ajustes y todas sus piezas). Devuelve el nuevo. */
  duplicate: async (id: string): Promise<Project> => {
    await guard();
    const src = check(await supabase.from('despiece_projects').select('*').eq('id', id).single()) as Project;
    const srcPieces = check(
      await supabase.from('despiece_pieces').select('*').eq('project_id', id).order('position').order('created_at'),
    ) as Piece[];
    const { id: _id, created_at: _c, updated_at: _u, ...settings } = src;
    const copy = check(
      await supabase.from('despiece_projects')
        .insert({ ...settings, name: `${src.name} (copia)`, project_date: new Date().toISOString().slice(0, 10) })
        .select().single(),
    ) as Project;
    if (srcPieces.length) {
      const rows = srcPieces.map(({ id: _pid, project_id: _pp, ...rest }) => ({ ...rest, project_id: copy.id }));
      const res = await supabase.from('despiece_pieces').insert(rows);
      if (res.error) {
        await supabase.from('despiece_projects').delete().eq('id', copy.id); // no dejar una copia a medias
        check(res);
      }
    }
    return copy;
  },
};

const touch = (projectId: string) =>
  supabase.from('despiece_projects').update({ updated_at: new Date().toISOString() }).eq('id', projectId);

export const pieces = {
  list: (projectId: string): Promise<Piece[]> =>
    cachedRead(`pieces:${projectId}`, async () =>
      check(await supabase.from('despiece_pieces').select('*').eq('project_id', projectId).order('position').order('created_at'))),
  add: async (p: Partial<Piece> & { project_id: string; length_mm: number; width_mm: number }): Promise<Piece> => {
    await guard();
    const r = check(await supabase.from('despiece_pieces').insert(p).select().single()) as Piece;
    await touch(p.project_id);
    return r;
  },
  update: async (id: string, projectId: string, p: Partial<Omit<Piece, 'id' | 'project_id'>>) => {
    await guard();
    check(await supabase.from('despiece_pieces').update(p).eq('id', id));
    await touch(projectId);
  },
  remove: async (id: string, projectId: string) => {
    await guard();
    check(await supabase.from('despiece_pieces').delete().eq('id', id));
    await touch(projectId);
  },
  /** Pasa a otro formato de tablero todas las piezas del proyecto que usan alguno de `fromIds`. */
  setBoard: async (projectId: string, fromIds: string[], toId: string) => {
    await guard();
    check(await supabase.from('despiece_pieces').update({ board_id: toId }).eq('project_id', projectId).in('board_id', fromIds));
    await touch(projectId);
  },
};
