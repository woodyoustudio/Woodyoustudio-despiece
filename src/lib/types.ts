export interface Board {
  id: string;
  material: string;
  thickness_mm: number;
  length_mm: number;
  width_mm: number;
  price: number; // € por tablero, sin IVA
}

export interface Edging {
  id: string;
  name: string;
  price_per_m: number; // € por metro lineal, sin IVA
  roll_length_m: number | null; // metros por rollo (para saber cuántos rollos pedir); null = no se indica
}

export interface Project {
  id: string;
  name: string;
  client: string;
  project_date: string; // AAAA-MM-DD
  waste_pct: number;
  edge_margin_pct: number;
  kerf_mm: number; // grosor del disco de corte
  trim_mm: number; // refilado de cada borde del tablero
  discount_pct: number; // descuento sobre la tarifa (tableros y cantos)
  created_at: string;
  updated_at: string;
}

export interface Piece {
  id: string;
  project_id: string;
  position: number;
  name: string;
  length_mm: number;
  width_mm: number;
  qty: number;
  board_id: string | null;
  grain: boolean; // true = lleva veta (no se puede girar)
  edge_l1: boolean;
  edge_l2: boolean;
  edge_w1: boolean;
  edge_w2: boolean;
  edging_id: string | null;
}
