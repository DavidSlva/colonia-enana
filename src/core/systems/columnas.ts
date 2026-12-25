/**
 * Columnas que sostienen (autonomía, tramo 2; "Enanos que trabajan solos", "Cómo evita daños": derrumbe). Funciones
 * puras, sin estado ni Sim: las usan la métrica `vano_mayor` (events/metrics.ts, por nivel y por bloques), la cava
 * (systems/cava.ts) para saber cuánto vano deja una sala y dónde poner columnas, y el futuro motor de obras.
 *
 * EL VANO SIN APOYO: una casilla de suelo cuyo techo queda a más de APOYO_PASOS pasos (en 8 direcciones: Chebyshev)
 * de todo apoyo. Apoyo es lo macizo que sostiene: roca, tierra, mena, hongos, brasa, un muro y una columna (una
 * columna ES roca: un pilar de una casilla). El agua no sostiene. Fuera del mapa cuenta como roca.
 *  - Una sala de hasta 4 de ancho nunca tiene vano: cada casilla queda a 2 pasos o menos de una pared.
 *  - La casilla sin apoyo más chica necesita 5 × 5 de suelo alrededor: con 24 casillas juntas o menos no hay vano
 *    posible (por eso el tope de la cava, CONEXA_MAX = 24, ya no deja ninguno).
 *  - Una columna sostiene un cuadro de 5 × 5 a su alrededor: en rejilla cada 5, una sala de cualquier tamaño queda
 *    sin vano (una de 10 × 10 pide 4 columnas).
 *
 * Costo: `sinApoyo` mira a lo sumo 24 casillas y sale en la primera que sostiene (en una galería, casi siempre en el
 * primer anillo). `vanoDe` es lineal en las casillas dadas.
 */

/** Pasos (Chebyshev) que un apoyo sostiene a su alrededor. */
export const APOYO_PASOS = 2;

/** Lee el mapa por índice de casilla (dentro de un nivel, con su ancho y alto). */
export interface Rejilla {
  /** Ancho y alto del nivel. */
  w: number;
  h: number;
  /** ¿La casilla (índice dentro del nivel, y * w + x) sostiene el techo? */
  apoyo(li: number): boolean;
}

/** Orden de lectura: primero el anillo de 1 paso (casi siempre sale ahí), después el de 2. */
export const ANILLOS: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let r = 1; r <= APOYO_PASOS; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) out.push([dx, dy]);
  return out;
})();

/** ¿La casilla `li` (de suelo) queda sin apoyo a APOYO_PASOS o menos? */
export function sinApoyo(g: Rejilla, li: number): boolean {
  const x = li % g.w,
    y = (li - x) / g.w;
  for (const [dx, dy] of ANILLOS) {
    const xx = x + dx,
      yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= g.w || yy >= g.h) return false; // el borde del mapa es roca
    if (g.apoyo(yy * g.w + xx)) return false;
  }
  return true;
}

/** Lo que deja un grupo de casillas de suelo: cuántas quedan sin apoyo y el mayor vano junto (4 direcciones). */
export interface Vano {
  total: number;
  mayor: number;
  /** Las casillas del mayor vano, en orden de índice. */
  celdas: number[];
}

/**
 * El vano sin apoyo de unas casillas de suelo de un nivel (índices dentro del nivel). `g.apoyo` dice qué sostiene
 * (las casillas dadas no deberían sostener). Puro y determinista: mismo resultado para el mismo orden de entrada.
 */
export function vanoDe(g: Rejilla, celdas: readonly number[]): Vano {
  const sin = new Set<number>();
  for (const c of celdas) if (sinApoyo(g, c)) sin.add(c);
  const visto = new Set<number>();
  let mayor: number[] = [];
  const orden = [...sin].sort((a, b) => a - b);
  for (const s of orden) {
    if (visto.has(s)) continue;
    const grupo: number[] = [];
    const cola = [s];
    visto.add(s);
    while (cola.length) {
      const i = cola.pop()!;
      grupo.push(i);
      const x = i % g.w;
      for (const j of [x > 0 ? i - 1 : -1, x < g.w - 1 ? i + 1 : -1, i - g.w, i + g.w]) {
        if (j < 0 || visto.has(j) || !sin.has(j)) continue;
        visto.add(j);
        cola.push(j);
      }
    }
    if (grupo.length > mayor.length) mayor = grupo;
  }
  return { total: sin.size, mayor: mayor.length, celdas: mayor.sort((a, b) => a - b) };
}

/**
 * Dónde poner columnas para que el vano de `celdas` no pase de `tope` (0: ninguna casilla sin apoyo), hasta `max`
 * columnas. Voraz y determinista: cada columna va en la casilla de suelo que más casillas sin apoyo sostiene
 * (empates: la de menor índice), y solo donde queda suelta (sus 8 vecinas son suelo de `celdas`: se camina alrededor
 * y no corta ningún paso) y `puede(c)` lo deja (lo vedado, lo ocupado). Devuelve los índices (dentro del nivel), en el
 * orden en que se eligieron.
 */
export function columnasPara(g: Rejilla, celdas: readonly number[], tope = 0, max = 12, puede: (li: number) => boolean = () => true): number[] {
  const suelo = new Set(celdas);
  const puestas = new Set<number>();
  const apoyo = (li: number) => puestas.has(li) || g.apoyo(li);
  const g2: Rejilla = { w: g.w, h: g.h, apoyo };
  const out: number[] = [];
  const libres = celdas.filter((c) => {
    const x = c % g.w,
      y = (c - x) / g.w;
    if (x < 1 || y < 1 || x >= g.w - 1 || y >= g.h - 1 || !puede(c)) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !suelo.has(c + dy * g.w + dx)) return false;
    return true;
  });
  while (out.length < max) {
    const v = vanoDe(g2, celdas.filter((c) => !puestas.has(c)));
    if (v.mayor <= tope) break;
    const sin = new Set(v.celdas);
    let best = -1,
      bs = 0;
    for (const c of libres) {
      if (puestas.has(c)) continue;
      // No pegada a otra columna (quedan sueltas: se camina entre ellas).
      let junto = false;
      for (const p of puestas) if (Math.max(Math.abs((p % g.w) - (c % g.w)), Math.abs(Math.floor(p / g.w) - Math.floor(c / g.w))) <= 1) junto = true;
      if (junto) continue;
      const x = c % g.w,
        y = (c - x) / g.w;
      let n = 0;
      for (let dy = -APOYO_PASOS; dy <= APOYO_PASOS; dy++)
        for (let dx = -APOYO_PASOS; dx <= APOYO_PASOS; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < g.w && sin.has((y + dy) * g.w + xx)) n++;
        }
      if (n > bs) {
        bs = n;
        best = c;
      }
    }
    if (best < 0) break;
    puestas.add(best);
    out.push(best);
  }
  return out;
}
