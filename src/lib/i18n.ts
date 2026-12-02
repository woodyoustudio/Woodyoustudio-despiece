// Idiomas: catalán (por defecto) y castellano.
// Los textos del código están escritos en castellano y funcionan como "clave":
//   t('Añadir pieza')  ->  en castellano devuelve lo mismo; en catalán busca la traducción en ca.ts.
// Si falta una traducción, se ve el texto en castellano (así es fácil de detectar).
// Los parámetros van entre llaves: t('Pieza {n}', { n: 3 }).
import { useEffect, useState } from 'preact/hooks';
import { ca } from './ca';

export type Lang = 'ca' | 'es';
const STORAGE_KEY = 'despiece-lang';

function load(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'ca' || v === 'es') return v;
  } catch { /* sin almacenamiento: se usa el idioma por defecto */ }
  return 'ca';
}

let current: Lang = load();
const listeners = new Set<(l: Lang) => void>();

function apply(l: Lang) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = l;
    document.title = t('Despiece · Woodyou Studio');
  }
}

export const getLang = (): Lang => current;

export function setLang(l: Lang) {
  current = l;
  try { localStorage.setItem(STORAGE_KEY, l); } catch { /* nada */ }
  apply(l);
  listeners.forEach((fn) => fn(l));
}

export function t(key: string, params?: Record<string, string | number>): string {
  let s = current === 'ca' ? (ca[key] ?? key) : key;
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? ''));
  return s;
}

/** Mensaje de error para mostrar: los mensajes propios de la app se traducen; los de la base de datos pasan tal cual. */
export const errMsg = (e: unknown): string => t((e as Error).message);

export function useLang(): Lang {
  const [lang, set] = useState<Lang>(current);
  useEffect(() => {
    listeners.add(set);
    return () => { listeners.delete(set); };
  }, []);
  return lang;
}

if (typeof document !== 'undefined') apply(current);
