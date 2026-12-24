/**
 * Prototipo 3D: colores de cada casilla según su tipo y su material (core/materials.ts). Todo generado aquí: sin
 * texturas. La variación (veta, moteado) la pone la malla por vértice (malla.ts).
 */
import { Tile } from "../core/map";
import { MATERIAL_DEFS } from "../core/materials";

export type C3 = [number, number, number];

/** Color de cada material por id (Mat de materials.ts; los que faltan caen al de su clase). */
const POR_MAT: Record<number, C3> = {
  1: [196, 160, 112], // arenisca
  2: [112, 104, 98], // lutita
  3: [150, 128, 108], // conglomerado
  4: [206, 198, 176], // caliza
  5: [188, 182, 170], // dolomía
  6: [176, 156, 128], // toba
  7: [168, 156, 150], // granito
  8: [70, 70, 76], // basalto
  9: [40, 36, 48], // obsidiana
  10: [150, 150, 150], // diorita
  11: [84, 90, 100], // pizarra
  12: [226, 220, 214], // mármol
  13: [138, 124, 116], // gneis
  14: [120, 128, 116], // esquisto
  15: [222, 214, 204], // cuarcita
  16: [70, 150, 120], // cobre
  17: [90, 92, 104], // estaño
  18: [160, 80, 56], // hierro
  19: [190, 196, 206], // plata
  20: [32, 30, 30], // hulla
  21: [96, 84, 88], // cuarzo ahumado
  22: [214, 150, 52], // ámbar
  23: [70, 52, 38], // tierra negra
  24: [150, 74, 52], // arcilla roja
  25: [214, 196, 146], // arena
  26: [84, 64, 44], // turba
  27: [140, 130, 116], // grava
  28: [104, 82, 60], // barro
  29: [90, 140, 72], // hierba
  30: [236, 240, 246], // nieve
  31: [146, 140, 128], // pedregal
  32: [130, 108, 62], // hojarasca
  33: [96, 70, 44], // árbol (tronco)
  34: [88, 120, 60], // matorral
  49: [184, 170, 142], // 8e (C6): marcas de garras (suelo arañado de la ruina, Mat.Garras)
};
const POR_CLASE: Record<string, C3> = {
  ninguno: [128, 120, 112], roca: [140, 132, 124], mineral: [120, 110, 100], gema: [150, 120, 150], carbon: [40, 38, 38],
  tierra: [118, 88, 62], cubierta: [110, 140, 80], planta: [80, 120, 60], comida: [150, 110, 140], resto: [150, 130, 110],
};
const TILE_BASE: Record<number, C3> = {
  [Tile.Rock]: [132, 126, 120], [Tile.Soil]: [116, 86, 60], [Tile.Ore]: [150, 110, 80], [Tile.Fungus]: [150, 96, 160],
  [Tile.Water]: [60, 120, 190], [Tile.Farm]: [92, 66, 44], [Tile.Stair]: [150, 140, 130], [Tile.Hearth]: [100, 90, 84], [Tile.Open]: [120, 112, 104],
};

export function colorDe(tile: number, mat: number): C3 {
  if (tile === Tile.Farm) return [88, 62, 40];
  if (tile === Tile.Fungus) return [150, 96, 160];
  if (tile === Tile.Water) return TILE_BASE[Tile.Water];
  const c = POR_MAT[mat];
  if (c) return c;
  const d = MATERIAL_DEFS[mat];
  if (mat > 0 && d) return POR_CLASE[d.kind] ?? TILE_BASE[tile] ?? [128, 128, 128];
  return TILE_BASE[tile] ?? [128, 128, 128];
}

/** Menas: la piedra de alrededor con motas del color de la mena (la malla elige por vértice). */
export const MOTA_MENA: C3 = [120, 118, 116];
export const HOJA: C3 = [64, 120, 52];
export const HOJA_OSCURA: C3 = [46, 96, 44];
export const CULTIVO: C3 = [110, 170, 70];
