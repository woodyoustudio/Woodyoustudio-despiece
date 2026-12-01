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
}
