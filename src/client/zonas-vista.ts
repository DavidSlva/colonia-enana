/**
 * Z2 (zonas en pantalla y en 3D; docs/diseno.md, "Enfermería y zonas", "Con el dedo y con el ratón" y "Cómo se ven
 * en 3D"): lo que comparten la pantalla (`zonas-ui.ts`, con import()) y el modelo 3D (`tres/modelos/zonas.ts`, que
 * va con el motor). Sin three y sin DOM: el estado de la capa (abierta, la vista previa, el cuarto a punto de
 * rellenarse) y las cuentas puras (relleno del cuarto, sumar y restar rectángulos, mover y agrandar).
 *
 * La vista de las zonas viene en `Snapshot.zonas` (la llena Z1). Con `?demo=zonas`, `ZV.demo` la reemplaza y las
 * órdenes se aplican aquí mismo (`aplicarOrden`), para revisar la pantalla sin el núcleo.
 */
import { DESTINOS, RECTS_MAX, ZONAS_MAX, type Destino, type OrdenZona, type Rect, type ZonaK, type ZonaVista, type ZonasView } from "../core/zonas/api";
import { DESTINO_DEF, ZONA_DEF, type ZonaDef } from "../content/zonas";

/** Lo que se dibuja encima de las zonas mientras el jugador marca: rectángulos de un nivel con un color. */
export interface PreviaZona {
  z: number;
  rects: Rect[];
  color: number;
  /** Lo que se resta (recortar): se dibuja rayado. */
  resta?: boolean;
}

/** El estado compartido entre la pantalla y el modelo 3D (una sola instancia: el módulo va en una parte común). */
export const ZV = {
  /** La tira 🗺 Zonas está abierta: la capa se ve (suelo teñido y nombres). */
  abierta: false,
  /** La última vista que llegó del worker (las fotos la traen solo cuando cambia). */
  vista: null as ZonasView | null,
  /** `?demo=zonas`: la vista de ejemplo (manda sobre la del worker). */
  demo: null as ZonasView | null,
  /** Vista previa en curso (arrastre, o lo que espera ✓ ✕). */
  previa: null as PreviaZona | null,
  /** El cuarto tocado, teñido antes de la hoja (casillas del nivel `z`, índice y·w + x). */
  cuarto: null as { z: number; tiles: number[]; color: number } | null,
  /** La zona de la tarjeta abierta (se dibuja con borde más grueso). -1: ninguna. */
  elegida: -1,
  /** Sube con cada cambio de lo de arriba (el 2D vuelve a dibujar). */
  version: 0,
};

/** La vista que vale: la de ejemplo si hay, si no la última del worker. */
export function vistaActual(): ZonasView | null {
  return ZV.demo ?? ZV.vista;
}

/** Guarda la vista de una foto (si la trae). true si cambió. */
export function tomarVista(v: ZonasView | undefined): boolean {
  if (!v || (ZV.vista && ZV.vista.version === v.version && ZV.vista === v)) return false;
  ZV.vista = v;
  ZV.version++;
  return true;
}

export function esDestino(k: ZonaK | Destino): k is Destino {
  return (DESTINOS as readonly string[]).includes(k);
}
export function defDe(k: ZonaK | Destino): ZonaDef {
  return esDestino(k) ? DESTINO_DEF[k] : ZONA_DEF[k];
}

// ------------------------------------------------------------------ rectángulos

/** El rectángulo con x0 ≤ x1 e y0 ≤ y1, recortado al mapa (null si queda fuera). */
export function normal(r: Rect, w = Infinity, h = Infinity): Rect | null {
  const x0 = Math.max(0, Math.min(r.x0, r.x1)), x1 = Math.min(w - 1, Math.max(r.x0, r.x1));
  const y0 = Math.max(0, Math.min(r.y0, r.y1)), y1 = Math.min(h - 1, Math.max(r.y0, r.y1));
  return x0 > x1 || y0 > y1 ? null : { x0, y0, x1, y1 };
}
export const dentro = (r: Rect, x: number, y: number): boolean => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
export const area = (r: Rect): number => (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);

/** La zona del nivel `z` que tiene la casilla (x, y): la de menos superficie si se pisan (la más chica se toca mejor). */
export function zonaEn(v: ZonasView | null, x: number, y: number, z: number): ZonaVista | null {
  if (!v) return null;
  let best: ZonaVista | null = null, ba = Infinity;
  for (const zo of v.zonas) {
    if (zo.z !== z) continue;
    let a = 0, hit = false;
    for (const r of zo.rects) {
      a += area(r);
      if (dentro(r, x, y)) hit = true;
    }
    if (hit && a < ba) { best = zo; ba = a; }
  }
  return best;
}

/** Resta `c` de cada rectángulo (cada uno se parte en hasta cuatro). */
export function restar(rs: readonly Rect[], c: Rect): Rect[] {
  const out: Rect[] = [];
  for (const r of rs) {
    if (c.x1 < r.x0 || c.x0 > r.x1 || c.y1 < r.y0 || c.y0 > r.y1) { out.push(r); continue; }
    const iy0 = Math.max(r.y0, c.y0), iy1 = Math.min(r.y1, c.y1);
    if (r.y0 < iy0) out.push({ x0: r.x0, y0: r.y0, x1: r.x1, y1: iy0 - 1 });
    if (iy1 < r.y1) out.push({ x0: r.x0, y0: iy1 + 1, x1: r.x1, y1: r.y1 });
    if (r.x0 < c.x0) out.push({ x0: r.x0, y0: iy0, x1: c.x0 - 1, y1: iy1 });
    if (c.x1 < r.x1) out.push({ x0: c.x1 + 1, y0: iy0, x1: r.x1, y1: iy1 });
  }
  return out;
}

/** Los rectángulos corridos dx, dy (recortados al mapa). */
export function mover(rs: readonly Rect[], dx: number, dy: number, w = Infinity, h = Infinity): Rect[] {
  const out: Rect[] = [];
  for (const r of rs) {
    const n = normal({ x0: r.x0 + dx, y0: r.y0 + dy, x1: r.x1 + dx, y1: r.y1 + dy }, w, h);
    if (n) out.push(n);
  }
  return out;
}

/**
 * Agrandar arrastrando una esquina: de los rectángulos de la zona, el que tiene la esquina más cerca de donde empezó
 * el arrastre (x0, y0); esa esquina va a donde terminó (x1, y1) y la de enfrente queda. Devuelve el índice y el nuevo.
 */
export function agrandar(rs: readonly Rect[], arrastre: Rect): { idx: number; a: Rect } | null {
  let idx = -1, bd = Infinity, cx = 0, cy = 0;
  rs.forEach((r, k) => {
    for (const [x, y] of [[r.x0, r.y0], [r.x1, r.y0], [r.x0, r.y1], [r.x1, r.y1]]) {
      const d = (x - arrastre.x0) ** 2 + (y - arrastre.y0) ** 2;
      if (d < bd) { bd = d; idx = k; cx = x; cy = y; }
    }
  });
  if (idx < 0) return null;
  const r = rs[idx];
  const fx = cx === r.x0 ? r.x1 : r.x0, fy = cy === r.y0 ? r.y1 : r.y0;
  return { idx, a: normal({ x0: fx, y0: fy, x1: arrastre.x1, y1: arrastre.y1 })! };
}

/** La casilla del poste de una zona de suelo: la esquina de arriba a la izquierda del primer rectángulo. */
export function posteDe(rs: readonly Rect[], w: number, h: number, z: number): number {
  const r = rs[0];
  return r ? (z * h + r.y0) * w + r.x0 : -1;
}

// ------------------------------------------------------------------ el cuarto de un toque

/** Lo mismo que `CUARTO_MAX` y `CUARTO_BOCAS` de content/obras.ts (no se importa: arrastra el núcleo). */
export const CUARTO_MAX = 64;
export const CUARTO_BOCAS = 4;
/** Lo sólido para caminar (`TILE_INFO.solid` de core/map.ts): roca, tierra, mineral, hongos y agua. */
const SOLIDO = new Uint8Array(16);
for (const t of [1, 2, 3, 4, 5]) SOLIDO[t] = 1;
const ESCALERA = 7;

/**
 * El relleno del cuarto de la casilla (x, y) en un nivel (`tiles` de w × h): la misma regla que `obras.geometria`
 * (núcleo), para teñir el cuarto al tocarlo antes de la respuesta del worker. Por el suelo, hasta CUARTO_MAX
 * casillas, sin pasar por las bocas (pasos de una casilla de ancho o escaleras); cerrado si no se pasó del tope y tiene
 * CUARTO_BOCAS bocas o menos. En la superficie (z = 0) no hay techo: nada es cuarto.
 */
export function rellenarCuarto(tiles: ArrayLike<number>, w: number, h: number, x: number, y: number, z: number): { cerrado: boolean; tiles: number[]; bocas: number } {
  const anda = (i: number) => !SOLIDO[tiles[i]];
  const vacio = { cerrado: false, tiles: [] as number[], bocas: 0 };
  if (x < 0 || y < 0 || x >= w || y >= h) return vacio;
  const p0 = y * w + x;
  if (z === 0 || !anda(p0)) return vacio;
  const angosta = (i: number) => {
    if (tiles[i] === ESCALERA) return true;
    const xx = i % w, yy = Math.floor(i / w);
    const n = yy > 0 && anda(i - w), s = yy < h - 1 && anda(i + w), o = xx > 0 && anda(i - 1), e = xx < w - 1 && anda(i + 1);
    return (n && s && !o && !e) || (o && e && !n && !s);
  };
  const cola = [p0], boca = [0], visto = new Set([p0]);
  let head = 0, n = 0, bocas = 0;
  while (head < cola.length) {
    const t = cola[head], b = boca[head];
    head++;
    if (b) continue;
    if (++n > CUARTO_MAX) return { cerrado: false, tiles: [], bocas };
    const tx = t % w, ty = Math.floor(t / w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = tx + dx, yy = ty + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const nb = yy * w + xx;
      if (!anda(nb) || visto.has(nb)) continue;
      if (cola.length >= CUARTO_MAX * 3) return { cerrado: false, tiles: [], bocas };
      visto.add(nb);
      const bb = angosta(nb) ? 1 : 0;
      cola.push(nb);
      boca.push(bb);
      bocas += bb;
    }
  }
  if (bocas > CUARTO_BOCAS) return { cerrado: false, tiles: [], bocas };
  return { cerrado: true, tiles: cola.filter((_, k) => !boca[k]), bocas };
}

/** Las casillas de un cuarto como rectángulos por fila (para dibujar un destino con la misma capa que las zonas). */
export function filas(tiles: readonly number[], w: number): Rect[] {
  const s = [...tiles].sort((a, b) => a - b);
  const out: Rect[] = [];
  for (let k = 0; k < s.length; ) {
    const y = Math.floor(s[k] / w), x0 = s[k] % w;
    let x1 = x0;
    k++;
    while (k < s.length && s[k] === y * w + x1 + 1) { x1++; k++; }
    out.push({ x0, y0: y, x1, y1: y });
  }
  return out;
}

// ------------------------------------------------------------------ `?demo=zonas`: las órdenes sin el núcleo

export interface MundoDemo {
  w: number;
  h: number;
  dia: number;
  /** El cuarto de una casilla del nivel z (para los destinos): sus casillas, o null si no es un cuarto cerrado. */
  cuartoDe(llave: number): { tiles: number[]; deducido: string } | null;
}

/**
 * Aplica una orden a la vista de ejemplo como lo haría Z1 (sin guardar nada: solo para revisar la pantalla). Devuelve
 * la vista nueva (versión + 1) o un texto si no se puede (tope, rectángulos de más).
 */
export function aplicarOrden(v: ZonasView, o: OrdenZona, m: MundoDemo): ZonasView | string {
  const zonas = v.zonas.map((z) => ({ ...z, rects: [...z.rects] }));
  const nueva = (zs: ZonaVista[]): ZonasView => ({ version: v.version + 1, zonas: zs });
  const id = (): number => zonas.reduce((a, z) => Math.max(a, z.id), 0) + 1;
  const busca = (i: number) => zonas.find((z) => z.id === i);
  const poste = (z: ZonaVista) => {
    if (!z.cuarto) z.poste = posteDe(z.rects, m.w, m.h, z.z);
  };
  switch (o.act) {
    case "poner": {
      const r = normal(o.rect, m.w, m.h);
      if (!r) return "Fuera del mapa";
      const z0 = o.id !== undefined ? busca(o.id) : undefined;
      if (z0) {
        if (z0.rects.length >= RECTS_MAX) return `Una zona tiene ${RECTS_MAX} rectángulos como mucho`;
        z0.rects.push(r);
        return nueva(zonas);
      }
      if (zonas.length >= ZONAS_MAX) return "Ya hay muchas zonas: quita una antes de marcar otra";
      const zo: ZonaVista = { id: id(), k: o.k, cuarto: false, z: o.z, rects: [r], poste: -1, deducido: "", falta: [] };
      poste(zo);
      zonas.push(zo);
      return nueva(zonas);
    }
    case "recortar": {
      const z0 = busca(o.id);
      const r = normal(o.rect, m.w, m.h);
      if (!z0 || !r) return nueva(zonas);
      z0.rects = restar(z0.rects, r);
      if (!z0.rects.length) return nueva(zonas.filter((z) => z !== z0));
      if (z0.rects.length > RECTS_MAX) return `Una zona tiene ${RECTS_MAX} rectángulos como mucho`;
      poste(z0);
      return nueva(zonas);
    }
    case "mover": {
      const z0 = busca(o.id);
      if (!z0 || z0.cuarto) return nueva(zonas);
      z0.rects = mover(z0.rects, o.dx, o.dy, m.w, m.h);
      if (!z0.rects.length) return "Fuera del mapa";
      poste(z0);
      return nueva(zonas);
    }
    case "agrandar": {
      const z0 = busca(o.id);
      const a = normal(o.a, m.w, m.h);
      if (!z0 || !a || !z0.rects[o.rect]) return nueva(zonas);
      z0.rects[o.rect] = a;
      poste(z0);
      return nueva(zonas);
    }
    case "quitar":
      return nueva(zonas.filter((z) => z.id !== o.id));
    case "abajo": {
      const z0 = busca(o.id);
      if (!z0 || zonas.length >= ZONAS_MAX) return nueva(zonas);
      const zo: ZonaVista = { ...z0, id: id(), z: z0.z + 1, rects: [...z0.rects] };
      poste(zo);
      zonas.push(zo);
      return nueva(zonas);
    }
    case "destino": {
      const c = m.cuartoDe(o.llave);
      const z = Math.floor(o.llave / (m.w * m.h));
      const sin = zonas.filter((zo) => !(zo.cuarto && zo.z === z && c && zo.rects.some((r) => c.tiles.some((t) => dentro(r, t % m.w, Math.floor(t / m.w))))));
      if (o.d === null) return nueva(sin);
      if (!c) return "Esto es una galería abierta: cierra el cuarto o marca un rectángulo";
      if (sin.length >= ZONAS_MAX) return "Ya hay muchas zonas: quita una antes de marcar otra";
      sin.push({ id: id(), k: o.d, cuarto: true, z, rects: filas(c.tiles, m.w), poste: o.llave, deducido: c.deducido, falta: o.d === "curar" ? ["agua cerca"] : [] });
      return nueva(sin);
    }
  }
}
