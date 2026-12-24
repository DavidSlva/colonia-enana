/**
 * Vista 3D: la cámara que maneja el jugador (2026-12-23, pedido de David: "Quiero que uno maneje el ángulo de vista,
 * no que se mueva solo"). Pura: sin three ni DOM, para probarla sola (camara.test.ts). La usa el control de la
 * cámara del motor (control-camara.ts).
 *
 * La cámara mira un punto del mapa (`x`, `y` en casillas, `z` = nivel del corte) desde un ángulo: `giro` (radianes,
 * alrededor del eje vertical; 0 = mirando al norte, como el 2D), `inclina` (grados sobre el horizonte, de rasante
 * a casi desde arriba) y `dist` (casillas). Nada la mueve sola: solo lo que el jugador pide (arrastre, teclas, rueda,
 * gestos, botones, "Ver"/"ir a" de una carta, que solo cambia el centro y con una transición corta).
 */

export interface Angulo {
  /** Radianes, en (-π, π]. 0: la cámara al sur del punto mirando al norte (arriba de la pantalla = arriba del 2D). */
  giro: number;
  /** Grados sobre el horizonte: INCLINA_MIN (rasante) a INCLINA_MAX (casi desde arriba). */
  inclina: number;
  /** Distancia al punto mirado, en casillas. */
  dist: number;
}
export interface EstadoCamara extends Angulo {
  /** Punto mirado, en casillas (x hacia el este, y hacia el sur, como el 2D). */
  x: number;
  y: number;
  /** Altura del punto mirado en niveles (sigue al corte; puede ir entre dos niveles mientras pasa de uno a otro). */
  z: number;
}
export interface TamMapa {
  w: number;
  h: number;
}

export const INCLINA_MIN = 25;
export const INCLINA_MAX = 85;
export const DIST_MIN = 6;
export const DIST_MAX = 160;
/** Lo que deja "Restaurar vista" (botón ⟲ o Inicio) y con lo que empieza quien nunca tocó el ángulo. */
export const POR_DEFECTO: Readonly<Angulo> = { giro: 0, inclina: 58, dist: 34 };
/** Duración de la transición de un "Ver"/"ir a" pedido (ms). */
export const TRANSICION_MS = 260;
/** Campo de visión vertical de la cámara (grados). */
export const FOV = 45;

const DOS_PI = Math.PI * 2;
export const normalizarGiro = (g: number): number => {
  let r = g % DOS_PI;
  if (r <= -Math.PI) r += DOS_PI;
  else if (r > Math.PI) r -= DOS_PI;
  return r;
};

/** Deja el estado dentro de los límites: el punto mirado dentro del mapa, inclinación y distancia en su rango. */
export function limitar<T extends EstadoCamara>(s: T, m: TamMapa | null): T {
  s.giro = normalizarGiro(Number.isFinite(s.giro) ? s.giro : POR_DEFECTO.giro);
  s.inclina = Math.max(INCLINA_MIN, Math.min(INCLINA_MAX, Number.isFinite(s.inclina) ? s.inclina : POR_DEFECTO.inclina));
  s.dist = Math.max(DIST_MIN, Math.min(DIST_MAX, Number.isFinite(s.dist) ? s.dist : POR_DEFECTO.dist));
  if (m) {
    s.x = Math.max(0, Math.min(m.w, s.x));
    s.y = Math.max(0, Math.min(m.h, s.y));
  }
  return s;
}

/**
 * Posición de la cámara en el mundo de three (x = casilla x, y = -nivel, z = casilla y) y el punto mirado. La
 * cámara queda siempre a `dist · sen(inclina)` sobre el punto mirado (al menos 2,5 casillas con los límites): nunca
 * dentro de la roca del nivel del corte (lo de arriba del corte no se dibuja).
 */
export function posicion(s: EstadoCamara): { px: number; py: number; pz: number; tx: number; ty: number; tz: number } {
  const r = (s.inclina * Math.PI) / 180;
  const hz = s.dist * Math.cos(r), vt = s.dist * Math.sin(r);
  return { px: s.x + Math.sin(s.giro) * hz, py: -s.z + vt, pz: s.y + Math.cos(s.giro) * hz, tx: s.x, ty: -s.z, tz: s.y };
}

/** Casillas por píxel en el punto mirado (pantalla de `alto` px CSS). */
export const casillasPorPx = (s: EstadoCamara, alto: number): number => (2 * s.dist * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, alto);

/**
 * Arrastrar la vista `dx`, `dy` px: el suelo sigue al dedo (o al ratón). Lo vertical se estira con la inclinación
 * (en rasante el suelo se ve acortado), con tope para que cerca del horizonte no salte lejos.
 */
export function mover(s: EstadoCamara, dx: number, dy: number, alto: number, m: TamMapa | null): void {
  const u = casillasPorPx(s, alto);
  const sen = Math.max(0.42, Math.sin((s.inclina * Math.PI) / 180));
  const c = Math.cos(s.giro), sn = Math.sin(s.giro);
  // derecha de la pantalla en el mapa: (cos g, -sen g); adelante (hacia arriba de la pantalla): (-sen g, -cos g)
  const ax = -dx * u, ay = (dy * u) / sen;
  s.x += ax * c + ay * -sn;
  s.y += ax * -sn + ay * -c;
  limitar(s, m);
}

/** Mover en casillas respecto de la pantalla (teclado): `der` hacia la derecha, `ade` hacia arriba de la pantalla. */
export function moverCasillas(s: EstadoCamara, der: number, ade: number, m: TamMapa | null): void {
  const c = Math.cos(s.giro), sn = Math.sin(s.giro);
  s.x += der * c - ade * sn;
  s.y += -der * sn - ade * c;
  limitar(s, m);
}

export function girar(s: EstadoCamara, d: number): void {
  s.giro = normalizarGiro(s.giro + d);
}
export function inclinar(s: EstadoCamara, grados: number): void {
  s.inclina = Math.max(INCLINA_MIN, Math.min(INCLINA_MAX, s.inclina + grados));
}
/** Acercar (`f` < 1) o alejar (`f` > 1). */
export function acercar(s: EstadoCamara, f: number): void {
  if (!(f > 0)) return;
  s.dist = Math.max(DIST_MIN, Math.min(DIST_MAX, s.dist * f));
}
/** Gira ±90° al múltiplo de 90° siguiente (los botones ⟲ ⟳ de PC y las teclas): la vista queda recta. */
export function girar90(s: EstadoCamara, sentido: 1 | -1): void {
  const q = Math.PI / 2;
  const k = s.giro / q;
  const destino = sentido > 0 ? Math.floor(k + 1e-6) + 1 : Math.ceil(k - 1e-6) - 1;
  s.giro = normalizarGiro(destino * q);
}
/** "Restaurar vista": el ángulo y la distancia de siempre; el punto mirado no cambia. */
export function restaurar(s: EstadoCamara): void {
  s.giro = POR_DEFECTO.giro;
  s.inclina = POR_DEFECTO.inclina;
  s.dist = POR_DEFECTO.dist;
}

export const igualAngulo = (a: Angulo, b: Angulo): boolean => a.giro === b.giro && a.inclina === b.inclina && a.dist === b.dist;

/** El ángulo como texto para localStorage (pocos decimales). */
export function anguloATexto(a: Angulo): string {
  return JSON.stringify({ g: +a.giro.toFixed(4), i: +a.inclina.toFixed(2), d: +a.dist.toFixed(2) });
}
/** Lee un ángulo guardado; null si no vale. Siempre dentro de los límites. */
export function anguloDeTexto(t: string | null | undefined): Angulo | null {
  if (!t) return null;
  try {
    const o = JSON.parse(t) as { g?: unknown; i?: unknown; d?: unknown };
    if (typeof o.g !== "number" || typeof o.i !== "number" || typeof o.d !== "number") return null;
    const s = limitar({ x: 0, y: 0, z: 0, giro: o.g, inclina: o.i, dist: o.d }, null);
    return { giro: s.giro, inclina: s.inclina, dist: s.dist };
  } catch {
    return null;
  }
}

/** Ángulos recordados por partida (semilla → ángulo), los últimos `TOPE_PARTIDAS`. */
export const TOPE_PARTIDAS = 12;
export function recordarPartida(t: string | null, semilla: number, a: Angulo): string {
  let lista: [number, string][] = [];
  try {
    const v = JSON.parse(t ?? "[]") as unknown;
    if (Array.isArray(v)) lista = v.filter((e): e is [number, string] => Array.isArray(e) && typeof e[0] === "number" && typeof e[1] === "string");
  } catch { /* se empieza de cero */ }
  lista = lista.filter((e) => e[0] !== semilla);
  lista.push([semilla, anguloATexto(a)]);
  return JSON.stringify(lista.slice(-TOPE_PARTIDAS));
}
export function anguloDePartida(t: string | null, semilla: number): Angulo | null {
  try {
    const v = JSON.parse(t ?? "[]") as unknown;
    if (!Array.isArray(v)) return null;
    for (const e of v) if (Array.isArray(e) && e[0] === semilla) return anguloDeTexto(e[1] as string);
  } catch { /* nada */ }
  return null;
}

/** Transición corta del punto mirado (solo el centro: el ángulo no cambia). */
export interface Viaje {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t0: number;
}
/** Dónde va el centro en `ahora`; `fin` cuando llegó. Suave al salir y al llegar. */
export function pasoViaje(v: Viaje, ahora: number, ms = TRANSICION_MS): { x: number; y: number; fin: boolean } {
  const k = Math.max(0, Math.min(1, (ahora - v.t0) / ms));
  const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  return { x: v.x0 + (v.x1 - v.x0) * e, y: v.y0 + (v.y1 - v.y0) * e, fin: k >= 1 };
}

/**
 * Dos dedos (como los mapas del teléfono): pellizcar acerca, girar los dedos gira la vista, arrastrar los dos en
 * vertical inclina y arrastrar los dos en otra dirección mueve. El modo se decide con los primeros `UMBRAL` px de
 * movimiento y queda hasta soltar (para que un pellizco no incline ni una inclinación acerque).
 */
export type ModoDosDedos = "nada" | "pellizco" | "inclinar";
export interface Pt {
  x: number;
  y: number;
}
export class GestoDosDedos {
  static readonly UMBRAL = 14;
  /**
   * Giro (radianes, ~9°) que tienen que acumular los dedos antes de que la vista gire (2026-12-24, celular): al
   * arrastrar o pellizcar con dos dedos siempre se tuerce un poco, y la vista no debe girar sin querer. Pasado el
   * umbral gira lo que sobra (sin salto) y sigue a los dedos hasta soltar.
   */
  static readonly UMBRAL_GIRO = 0.16;
  modo: ModoDosDedos = "nada";
  private giroAcum = 0;
  private girando = false;
  private a0: Pt;
  private b0: Pt;
  private ia: Pt;
  private ib: Pt;
  constructor(a: Pt, b: Pt) {
    this.a0 = { ...a }; this.b0 = { ...b };
    this.ia = { ...a }; this.ib = { ...b };
  }
  /** Los dedos se movieron a `a`, `b`: lo que cambia desde el último paso. */
  mover(a: Pt, b: Pt): { modo: ModoDosDedos; escala: number; giro: number; dx: number; dy: number } {
    const nada = { modo: this.modo, escala: 1, giro: 0, dx: 0, dy: 0 };
    if (this.modo === "nada") {
      const da = { x: a.x - this.ia.x, y: a.y - this.ia.y }, db = { x: b.x - this.ib.x, y: b.y - this.ib.y };
      // Los navegadores mandan un dedo por evento: se espera a que se muevan los dos (o uno mucho, que es pellizco).
      const ma = Math.hypot(da.x, da.y), mb = Math.hypot(db.x, db.y);
      const mov = Math.max(ma, mb), menos = Math.min(ma, mb);
      if (mov < GestoDosDedos.UMBRAL || (menos < GestoDosDedos.UMBRAL / 2 && mov < GestoDosDedos.UMBRAL * 3)) return nada;
      const d0 = Math.hypot(this.ib.x - this.ia.x, this.ib.y - this.ia.y), d1 = Math.hypot(b.x - a.x, b.y - a.y);
      const vertical = (p: Pt) => Math.abs(p.y) > 1.5 * Math.abs(p.x) && Math.abs(p.y) > GestoDosDedos.UMBRAL * 0.5;
      const juntos = Math.sign(da.y) === Math.sign(db.y) && vertical(da) && vertical(db);
      this.modo = juntos && Math.abs(d1 - d0) < 0.2 * Math.max(1, d0) ? "inclinar" : "pellizco";
    }
    const r = { modo: this.modo, escala: 1, giro: 0, dx: 0, dy: 0 };
    const ma = { x: (this.a0.x + this.b0.x) / 2, y: (this.a0.y + this.b0.y) / 2 }, mb = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    r.dx = mb.x - ma.x;
    r.dy = mb.y - ma.y;
    if (this.modo === "pellizco") {
      const d0 = Math.hypot(this.b0.x - this.a0.x, this.b0.y - this.a0.y), d1 = Math.hypot(b.x - a.x, b.y - a.y);
      if (d0 > 1 && d1 > 1) r.escala = d0 / d1;
      const g0 = Math.atan2(this.b0.y - this.a0.y, this.b0.x - this.a0.x), g1 = Math.atan2(b.y - a.y, b.x - a.x);
      const paso = normalizarGiro(g1 - g0);
      if (this.girando) r.giro = paso;
      else {
        this.giroAcum += paso;
        if (Math.abs(this.giroAcum) > GestoDosDedos.UMBRAL_GIRO) {
          this.girando = true;
          r.giro = this.giroAcum - Math.sign(this.giroAcum) * GestoDosDedos.UMBRAL_GIRO;
        }
      }
    }
    this.a0 = { ...a }; this.b0 = { ...b };
    return r;
  }
}

/** Grados de inclinación por píxel de arrastre (derecho del ratón o dos dedos en vertical). */
export const INCLINA_POR_PX = 0.25;
/** Radianes de giro por píxel de arrastre horizontal con el derecho. */
export const GIRO_POR_PX = 0.006;
