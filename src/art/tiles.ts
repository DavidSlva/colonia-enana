/**
 * Casillas de terreno generadas por código. Cada casilla se pinta a partir de:
 *   tipo visual (Kind) × máscara de vecinos (4 bits) × variante (azar fijo por posición, o cuadro de animación en el agua).
 *
 * Máscara: N = 1, E = 2, S = 4, O(W) = 8. Su significado depende de la clase del tipo:
 *   - Pared (roca, tierra, mineral, hongos): bit = ese lado da a espacio abierto (se dibuja borde, y al sur la cara frontal).
 *   - Suelo (suelo, césped, huerto, escalera): bit = en ese lado hay pared (se dibuja su sombra sobre el suelo).
 *   - Líquido (agua): bit = ese lado no es agua (orilla con espuma).
 * Fuera del mapa cuenta como pared maciza: no abre bordes.
 */
import { Tile } from "../core/map";
import { type RGB, mix, scale } from "./color";
import { Kind, KIND_CLASS, TileClass, type TerrainPalette } from "./palette";
import { Sprite, hash4, rng, valueNoise } from "./sprite";

export const N = 1, E = 2, S = 4, W = 8;
/** Variantes por tipo. En el agua son cuadros de animación (cambiar cada ~400 ms). */
export const VARIANTS = 4;

/** Tipo visual de una casilla del núcleo. El suelo abierto de la superficie (z = 0) es césped. */
export function kindOf(tile: number, z: number): Kind {
  switch (tile) {
    case Tile.Open: return z === 0 ? Kind.Grass : Kind.Floor;
    case Tile.Rock: return Kind.Rock;
    case Tile.Soil: return Kind.Soil;
    case Tile.Ore: return Kind.Ore;
    case Tile.Fungus: return Kind.Fungus;
    case Tile.Water: return Kind.Water;
    case Tile.Farm: return Kind.Farm;
    case Tile.Stair: return Kind.Stair;
    case Tile.Hearth: return Kind.Hearth;
    default: return Kind.Void;
  }
}

/** Máscara de autotiling a partir de los tipos vecinos (Kind.Void fuera del mapa). */
export function autoMask(kind: Kind, n: Kind, e: Kind, s: Kind, w: Kind): number {
  const cls = KIND_CLASS[kind];
  const wall = (k: Kind) => KIND_CLASS[k] === TileClass.Wall || k === Kind.Void;
  let bit: (k: Kind) => boolean;
  if (cls === TileClass.Wall) bit = (k) => !wall(k);
  else if (cls === TileClass.Floor) bit = (k) => KIND_CLASS[k] === TileClass.Wall;
  else if (cls === TileClass.Liquid) bit = (k) => k !== Kind.Water && k !== Kind.Void;
  else return 0;
  return (bit(n) ? N : 0) | (bit(e) ? E : 0) | (bit(s) ? S : 0) | (bit(w) ? W : 0);
}

/**
 * Atajo para el dibujante: máscara de la casilla (x, y) del nivel z leyendo los tipos del núcleo con `tileAt`
 * (que debe devolver -1 fuera del mapa).
 */
export function tileMask(tileAt: (x: number, y: number) => number, x: number, y: number, z: number): number {
  const k = (t: number) => (t < 0 ? Kind.Void : kindOf(t, z));
  return autoMask(k(tileAt(x, y)), k(tileAt(x, y - 1)), k(tileAt(x + 1, y)), k(tileAt(x, y + 1)), k(tileAt(x - 1, y)));
}

/** Variante estable por posición (no cambia al redibujar ni entre sesiones). */
export function variantOf(x: number, y: number, z: number): number {
  return hash4(x, y, z, 7) % VARIANTS;
}

/** Altura en píxeles de la cara frontal de una pared que da al sur. */
export function faceHeight(size: number): number {
  return Math.max(2, Math.round(size * 0.3));
}

const STEM: RGB = [224, 210, 192];
const FRUIT: RGB = [232, 176, 74];

/** Pinta una casilla. `size` recomendado: 12 (también sirve 8 y 16). */
export function paintTile(kind: Kind, mask: number, variant: number, size: number, pal: TerrainPalette): Sprite {
  const sp = new Sprite(size, size);
  const r = pal.ramps[kind];
  const seed = hash4(kind, variant, 31);
  const rand = rng(seed);
  const ri = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1)); // entero en [a, b]
  const cls = KIND_CLASS[kind];

  if (cls === TileClass.Void) {
    sp.fill(r.base);
    return sp;
  }

  if (cls === TileClass.Wall) {
    paintWall(sp, kind, mask, variant, size, pal, rand, ri);
    return sp;
  }

  if (cls === TileClass.Liquid) {
    sp.fill(r.base);
    // Olas: guiones claros en filas alternas que se desplazan con el cuadro de animación.
    const step = Math.max(3, Math.round(size / 3));
    for (let y = 1; y < size; y += step) {
      const off = (variant * 2 + (y / step) * 3) | 0;
      for (let x = 0; x < size; x++) {
        const ph = (x + off) % 6;
        if (ph < 3) sp.set(x, y, ph === 1 ? r.accent : r.light);
      }
      for (let x = 0; x < size; x++) if ((x + off + 3) % 6 === 0) sp.set(x, y + 1, r.dark);
    }
    if (variant % 2 === 0) sp.set(ri(1, size - 2), ri(1, size - 2), r.accentLight); // destello
    // Orilla.
    const foam = (x: number, y: number) => sp.set(x, y, r.accentLight);
    const lip = (x: number, y: number) => sp.set(x, y, r.accent);
    for (let i = 0; i < size; i++) {
      if (mask & N) { foam(i, 0); lip(i, 1); }
      if (mask & S) { sp.set(i, size - 1, r.deep); lip(i, size - 2); }
      if (mask & W) { foam(0, i); lip(1, i); }
      if (mask & E) { lip(size - 1, i); }
    }
    return sp;
  }

  // Suelos.
  const shade = 1 + (variant - 1.5) * 0.025;
  sp.fill(scale(r.base, shade));
  switch (kind) {
    case Kind.Floor: {
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const n = valueNoise(x / 4, y / 4, seed);
          if (n > 0.78) sp.set(x, y, scale(r.light, shade));
          else if (n < 0.16) sp.set(x, y, scale(r.dark, shade));
        }
      for (let k = 0; k < 2; k++) { // piedritas: punto claro con sombra abajo
        const x = ri(1, size - 3), y = ri(1, size - 3);
        sp.set(x, y, r.accent);
        sp.set(x, y + 1, r.deep);
      }
      break;
    }
    case Kind.Grass: {
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const n = valueNoise(x / 3, y / 3, seed);
          if (n < 0.2) sp.set(x, y, r.dark);
          else if (n > 0.8) sp.set(x, y, r.light);
        }
      const tufts = Math.round(size * 0.5);
      for (let k = 0; k < tufts; k++) { // briznas: dos píxeles verticales
        const x = ri(0, size - 1), y = ri(1, size - 1);
        sp.set(x, y, r.light);
        sp.set(x, y - 1, r.accent);
      }
      if (variant === 0) sp.set(ri(1, size - 2), ri(1, size - 2), r.accentLight); // flor o destello de nieve
      break;
    }
    case Kind.Farm: {
      // Surcos horizontales (patrón de hileras: se reconoce sin color).
      for (let y = 0; y < size; y++) {
        const ph = y % 3;
        for (let x = 0; x < size; x++) sp.set(x, y, ph === 2 ? r.dark : ph === 0 ? r.light : r.base);
      }
      // Etapas de crecimiento por variante: 0 brote, 1 planta, 2 madura, 3 con fruto.
      for (let y = 0; y + 1 < size; y += 3)
        for (let x = 1 + (y % 2); x < size - 1; x += 3) {
          const top = y + 1;
          sp.set(x, top, r.accent);
          if (variant >= 1) sp.set(x, top - 1 < 0 ? top : top - 1, r.accent);
          if (variant >= 2) { sp.set(x - 1, top, r.accent); sp.set(x + 1, top, r.accentLight); }
          if (variant >= 3 && (x + y) % 2 === 0) sp.set(x, top, FRUIT);
        }
      break;
    }
    case Kind.Stair: {
      // Peldaños que bajan: cada escalón más oscuro, con borde claro arriba. Pasamanos a los lados.
      const steps = 4;
      const h = size / steps;
      for (let k = 0; k < steps; k++) {
        const c = mix(r.light, r.deep, k / (steps - 1));
        const y0 = Math.round(k * h), y1 = Math.round((k + 1) * h);
        for (let y = y0; y < y1; y++) for (let x = 1; x < size - 1; x++) sp.set(x, y, y === y0 ? r.accent : c);
      }
      for (let y = 0; y < size; y++) { sp.set(0, y, r.dark); sp.set(size - 1, y, r.dark); }
      break;
    }
    case Kind.Hearth: {
      // Hoguera: suelo de ceniza, anillo de piedras claras y llama en el centro (silueta propia: anillo + punta).
      const c = (size - 1) / 2;
      const ring = size * 0.42, inner = size * 0.28;
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const d = Math.hypot(x - c, y - c);
          if (d <= ring && d > inner) sp.set(x, y, (x + y + variant) % 3 === 0 ? r.deep : r.light); // piedras con junta
          else if (d <= inner) sp.set(x, y, r.dark); // brasas y ceniza
        }
      // Llama: base ancha naranja y punta amarilla clara; la punta se inclina según la variante (parpadeo).
      const fx = Math.round(c), lean = (variant % 3) - 1;
      const h = Math.max(3, Math.round(size * 0.45));
      for (let k = 0; k < h; k++) {
        const y = Math.round(c + inner * 0.6) - k;
        const half = Math.max(0, Math.round(((h - k) / h) * inner * 0.8) - 1);
        const x0 = fx + Math.round((lean * k) / h);
        for (let dx = -half; dx <= half; dx++) sp.set(x0 + dx, y, k > h * 0.55 || dx === 0 ? r.accentLight : r.accent);
      }
      break;
    }
  }

  // Sombras que las paredes vecinas proyectan sobre el suelo (luz desde arriba a la izquierda).
  const sh = pal.shadow;
  const sN = [0.62, 0.36, 0.14], sW = [0.42, 0.16], sE = [0.22], sS = [0.28];
  for (let i = 0; i < size; i++) {
    if (mask & N) sN.forEach((a, d) => sp.blend(i, d, sh, a));
    if (mask & W) sW.forEach((a, d) => sp.blend(d, i, sh, a));
    if (mask & E) sE.forEach((a, d) => sp.blend(size - 1 - d, i, sh, a));
    if (mask & S) sS.forEach((a, d) => sp.blend(i, size - 1 - d, sh, a));
  }
  return sp;
}

function paintWall(
  sp: Sprite, kind: Kind, mask: number, variant: number, size: number, pal: TerrainPalette,
  rand: () => number, ri: (a: number, b: number) => number,
): void {
  const r = pal.ramps[kind];
  const interior = mask === 0;
  // La roca que no toca aire es "masa": más oscura y con menos detalle, para que lo excavado sea lo que se lee.
  const k = interior ? 0.5 : 1;
  const base = scale(r.base, k), light = scale(r.light, k), dark = scale(r.dark, k);
  const face = mask & S ? faceHeight(size) : 0;
  const topH = size - face;
  const seed = hash4(kind, variant, 77);
  sp.fill(base);

  // Textura de la cara superior.
  for (let y = 0; y < topH; y++)
    for (let x = 0; x < size; x++) {
      const n = valueNoise(x / 3, y / 3, seed);
      if (interior) {
        // Masa: solo manchas suaves, sin brillos, para que no compita con lo excavado.
        if (n < 0.3) sp.set(x, y, mix(base, dark, 0.6));
      } else if (n > 0.76) sp.set(x, y, light);
      else if (n < 0.22) sp.set(x, y, dark);
    }

  if (kind === Kind.Rock || kind === Kind.Ore) {
    // Grieta con bisel: píxel oscuro y uno claro encima.
    const cracks = interior ? 0 : 2;
    for (let c = 0; c < cracks; c++) {
      let x = ri(0, size - 5), y = ri(2, Math.max(2, topH - 2));
      for (let s = 0; s < 4 + ri(0, 2); s++) {
        sp.set(x, y, scale(r.deep, k));
        if (!interior) sp.set(x, y - 1, light);
        x++;
        y += ri(-1, 1);
        if (y < 1) y = 1;
        if (y > topH - 1) y = topH - 1;
      }
    }
  } else if (kind === Kind.Soil) {
    // Terrones redondeados: punto claro con sombra.
    for (let c = 0; c < (interior ? 2 : 4); c++) {
      const x = ri(1, size - 2), y = ri(1, Math.max(1, topH - 2));
      sp.set(x, y, interior ? light : r.accent);
      sp.set(x + 1, y + 1, scale(r.deep, k));
    }
  } else if (kind === Kind.Fungus) {
    // Base musgosa.
    for (let c = 0; c < 3; c++) sp.set(ri(0, size - 1), ri(0, topH - 1), r.light);
  }

  // Rasgos distintivos (silueta propia, no solo color).
  if (kind === Kind.Ore) {
    const dim = interior ? 0.75 : 1;
    const gold = scale(r.accent, dim), shine = scale(r.accentLight, dim), low = scale(r.accent, 0.55 * dim);
    const nuggets = interior ? 1 : 2;
    const spots: [number, number][] = [];
    for (let c = 0; c < nuggets; c++) {
      const half = Math.max(2, Math.floor(topH / 2));
      const x = c === 0 ? ri(2, Math.floor(size / 2) - 1) : ri(Math.floor(size / 2) + 1, size - 3);
      const y = c === 0 ? ri(2, half) : ri(Math.min(half, topH - 3), Math.max(2, topH - 3));
      spots.push([x, y]);
    }
    for (const [x, y] of spots) {
      // Gema en rombo: centro + cruz, brillo arriba a la izquierda, sombra abajo a la derecha.
      sp.set(x, y, gold); sp.set(x - 1, y, gold); sp.set(x + 1, y, low); sp.set(x, y - 1, shine); sp.set(x, y + 1, low);
      sp.set(x - 1, y - 1, shine);
    }
    if (!interior && variant % 2 === 1) sp.set(ri(1, size - 2), ri(1, Math.max(1, topH - 2)), shine);
  } else if (kind === Kind.Fungus) {
    const caps = interior ? 1 : 2;
    const cap = interior ? scale(r.accent, 0.7) : r.accent, capHi = interior ? scale(r.accentLight, 0.7) : r.accentLight;
    for (let c = 0; c < caps; c++) {
      const cx = c === 0 ? ri(1, Math.floor(size / 2) - 3) : ri(Math.floor(size / 2), size - 5);
      const cy = c === 0 ? ri(1, Math.max(1, Math.floor(topH / 2) - 1)) : ri(Math.max(1, Math.floor(topH / 2)), Math.max(1, topH - 4));
      // Sombrero de hongo: 2 + 4 píxeles en cúpula, pie claro de 1 a 2 píxeles.
      sp.set(cx + 1, cy, capHi); sp.set(cx + 2, cy, cap);
      for (let i = 0; i < 4; i++) sp.set(cx + i, cy + 1, i === 0 ? capHi : cap);
      sp.set(cx + 1, cy + 2, scale(STEM, interior ? 0.7 : 1)); sp.set(cx + 2, cy + 2, scale(STEM, interior ? 0.6 : 0.85));
      if (cy + 3 < topH) sp.set(cx + 1, cy + 3, scale(STEM, interior ? 0.6 : 0.85));
    }
  }

  if (interior) return;

  // Bordes hacia el espacio abierto.
  const edge = scale(r.deep, 0.7);
  for (let i = 0; i < size; i++) {
    if (mask & N) { sp.set(i, 0, edge); sp.set(i, 1, r.light); }
    if (mask & W) { sp.set(0, i, edge); if (i > 0 && i < topH) sp.set(1, i, r.light); }
    if (mask & E) { sp.set(size - 1, i, edge); }
  }

  // Cara frontal (vista 3/4): estratos verticales, labio claro arriba y contacto oscuro abajo.
  if (face) {
    for (let y = topH; y < size; y++)
      for (let x = 0; x < size; x++) {
        const stripe = (x + variant + (y - topH) * 0) % 3 === 0;
        sp.set(x, y, stripe ? scale(r.deep, 0.82) : r.deep);
      }
    for (let x = 0; x < size; x++) {
      sp.set(x, topH - 1, mix(r.light, r.accentLight, kind === Kind.Rock || kind === Kind.Soil ? 0.3 : 0)); // labio
      sp.set(x, size - 1, scale(r.deep, 0.6)); // contacto con el suelo
    }
    if (kind === Kind.Ore) sp.set(1 + (variant * 3) % (size - 2), topH + 1, scale(r.accent, 0.8)); // veta asomando
    if (kind === Kind.Fungus) sp.set(1 + (variant * 5) % (size - 2), topH + 1, scale(r.accent, 0.7));
    if (mask & W) for (let y = topH; y < size; y++) sp.set(0, y, scale(r.deep, 0.6));
    if (mask & E) for (let y = topH; y < size; y++) sp.set(size - 1, y, scale(r.deep, 0.5));
  }
  void rand;
}
