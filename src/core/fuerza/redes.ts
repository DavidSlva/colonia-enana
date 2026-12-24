/**
 * Fase 10, tramo 10d: las redes de fuerza (regla 10 de "Agua, viento y energía"), puras. Una fuente mueve las máquinas
 * que están en su mismo taller (a TALLER_DIST casillas, en su nivel) o unidas por una línea de ejes hecha. Se arman
 * como componentes conexas solo cuando cambia algo (al poner, quitar, terminar o arrancar una obra) y el balance va
 * una vez por hora con `balanceRed` del contrato: si falta, todo va más lento en proporción, nunca se corta.
 * Sin azar: el orden de las redes es el de su casilla menor (el flujo "fuerza" queda sin usar).
 */
import { balanceRed } from "../edades/api";

/** Distancia (Chebyshev, en el nivel) a la que una fuente mueve una máquina sin ejes: "su mismo taller". */
export const TALLER_DIST = 2;

export interface Nodo {
  /** Casilla (índice 3D). */
  pos: number;
  fuente: boolean;
  maquina: boolean;
}

/** Plano y ancho del mapa para sacar x, y, z de una casilla. */
export interface Geo {
  w: number;
  plane: number;
  /** Niveles del mapa. */
  d: number;
}

const xyz = (g: Geo, i: number): [number, number, number] => [i % g.w, Math.floor((i % g.plane) / g.w), Math.floor(i / g.plane)];

function cheb(g: Geo, a: number, b: number): number {
  const [ax, ay, az] = xyz(g, a);
  const [bx, by, bz] = xyz(g, b);
  if (az !== bz) return Infinity;
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/**
 * Las redes: grupos de índices de `nodos` (cada grupo ordenado; los grupos, por su primera casilla) que tienen al
 * menos una fuente o una máquina. Dos nodos se unen si están a TALLER_DIST en su nivel, o si los une una cadena de
 * casillas de ejes hechas (vecinas en 8 direcciones, o justo arriba o abajo por una escalera) que toca a cada uno a 1
 * casilla.
 */
export function armarRedes(g: Geo, nodos: readonly Nodo[], ejes: ReadonlySet<number>): number[][] {
  const n = nodos.length;
  const padre = new Int32Array(n).map((_, k) => k);
  const raiz = (k: number): number => {
    while (padre[k] !== k) {
      padre[k] = padre[padre[k]];
      k = padre[k];
    }
    return k;
  };
  const unir = (a: number, b: number) => {
    const ra = raiz(a), rb = raiz(b);
    if (ra !== rb) padre[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (cheb(g, nodos[a].pos, nodos[b].pos) <= TALLER_DIST) unir(a, b);
  if (ejes.size) {
    // Las líneas de ejes: componentes de casillas hechas; cada una une a todos los nodos que toca.
    const visto = new Set<number>();
    const orden = [...ejes].sort((a, b) => a - b);
    for (const e0 of orden) {
      if (visto.has(e0)) continue;
      const comp: number[] = [];
      const q = [e0];
      visto.add(e0);
      while (q.length) {
        const e = q.pop()!;
        comp.push(e);
        const [x, y, z] = xyz(g, e);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= g.w || yy >= g.plane / g.w) continue;
            const j = z * g.plane + yy * g.w + xx;
            if (ejes.has(j) && !visto.has(j)) {
              visto.add(j);
              q.push(j);
            }
          }
        // El eje que baja por una escalera: la casilla de ejes justo arriba o abajo sigue la misma línea.
        for (const dz of [-1, 1]) {
          const zz = z + dz;
          if (zz < 0 || zz >= g.d) continue;
          const j = e + dz * g.plane;
          if (ejes.has(j) && !visto.has(j)) {
            visto.add(j);
            q.push(j);
          }
        }
      }
      let primero = -1;
      for (let k = 0; k < n; k++) {
        if (!comp.some((e) => cheb(g, e, nodos[k].pos) <= 1)) continue;
        if (primero < 0) primero = k;
        else unir(primero, k);
      }
    }
  }
  const grupos = new Map<number, number[]>();
  for (let k = 0; k < n; k++) {
    const r = raiz(k);
    let l = grupos.get(r);
    if (!l) grupos.set(r, (l = []));
    l.push(k);
  }
  return [...grupos.values()]
    .filter((l) => l.some((k) => nodos[k].fuente || nodos[k].maquina))
    .sort((a, b) => Math.min(...a.map((k) => nodos[k].pos)) - Math.min(...b.map((k) => nodos[k].pos)));
}

/** Lo que da una fuente en esta hora y, si da menos que a pleno, por qué. */
export interface Aporte {
  da: number;
  pleno: number;
  causa: string;
}

/**
 * El balance de una red y su causa en palabras: la de la fuente que más le falta para dar a pleno (si la red va
 * floja), "sobra" si da de más, "pleno" si alcanza justo.
 */
export function balanceConCausa(
  aportes: readonly Aporte[],
  pide: number,
  txt: { pleno: string; sobra: string; sinMaquinas: string; sinFuente: string },
): { da: number; pide: number; pct: number; causa: string } {
  const da = aportes.reduce((s, a) => s + a.da, 0);
  const b = balanceRed(da, pide);
  let causa: string;
  if (aportes.length === 0) causa = txt.sinFuente;
  else if (pide === 0) causa = txt.sinMaquinas;
  else if (b.pct >= 100) causa = da > pide ? txt.sobra : txt.pleno;
  else {
    let peor: Aporte | null = null;
    for (const a of aportes) if (a.causa && (!peor || a.pleno - a.da > peor.pleno - peor.da)) peor = a;
    causa = peor ? peor.causa : txt.pleno;
  }
  return { da: b.da, pide: b.pide, pct: aportes.length === 0 ? 0 : b.pct, causa };
}
