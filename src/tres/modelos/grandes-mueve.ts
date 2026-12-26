/**
 * Peleas y monstruos, parte 2 ("Las ocho Grandes", 2026-12-26): cómo se mueve cada Grande. PURO (sin three ni DOM).
 * Cada cuerpo es una función de "canales" (números que la vista mueve: andar, alzarse, la boca, el golpe, el dolor, la
 * caída, la mirada, el rugido) que pone sus piezas (grandes-forma.ts) con una pila de matrices. El mismo canal lo
 * entiende cada cuerpo a su manera: la serpentina se levanta del rollo, el mole ara con el cuerno, la alada abre las
 * alas y vuela, la coraza se levanta de la loma y pega con la pinza, el gusano abre su boca de flor, la tarasca pega con
 * la zarpa, la raigambre azota con las raíces y la cresta abre su abanico y mira.
 *
 * `posar(cuerpo, canales, alto, out)` deja en `out` las piezas en orden con su matriz (columna mayor, 16 números). El
 * orden y la cantidad dependen solo del cuerpo y del detalle (nunca de los canales): así la piel armada una vez sirve
 * para todos los cuadros. En detalle bajo hay menos anillos, tramos de cola y raíces (el tope del celular).
 */
import type { Cuerpo } from "../../core/criaturas/api";

const PI = Math.PI, sen = Math.sin, cos = Math.cos;
export const lim = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const mez = (a: number, b: number, k: number) => a + (b - a) * k;
const suave = (k: number) => { k = lim(k); return k * k * (3 - 2 * k); };
const sale = (k: number) => 1 - (1 - lim(k)) ** 3;
/** Valor de una lista de claves [t, valor] en t, con paso suave. */
export function clave(L: readonly (readonly [number, number])[], t: number): number {
  if (t <= L[0][0]) return L[0][1];
  for (let i = 1; i < L.length; i++) if (t < L[i][0]) return mez(L[i - 1][1], L[i][1], suave((t - L[i - 1][0]) / (L[i][0] - L[i - 1][0])));
  return L[L.length - 1][1];
}
/** El golpe: baja a −1 al armarse (hasta la mitad) y sube de golpe a +1, después vuelve. */
export const golpe = (k: number): number => (k <= 0 || k >= 1 ? 0 : k < 0.5 ? -suave(k / 0.5) : k < 0.62 ? mez(-1, 1, sale((k - 0.5) / 0.12)) : 1 - suave((k - 0.62) / 0.38));

/** Los canales: t (segundos), paso (fase de andar), anda, alza, boca, ataca (0..1: arma hasta 0,5 y suelta), lado (±1),
 *  dolor, cae, mira (giro de la cabeza), ruge, herido (+1 izquierda, −1 derecha: cojea de ese lado). */
export interface Canales { t: number; paso: number; anda: number; alza: number; boca: number; ataca: number; lado: number; dolor: number; cae: number; mira: number; ruge: number; herido: number }
export const NEUTRO: Readonly<Canales> = { t: 0, paso: 0, anda: 0, alza: 0, boca: 0.08, ataca: 0, lado: 1, dolor: 0, cae: 0, mira: 0, ruge: 0, herido: 0 };

/** Lo que sale de posar: las piezas puestas (nombre y matriz). Se reusa entre cuadros (sin crear objetos). */
export interface Postura { n: number; pieza: string[]; m: Float32Array[] }
export const nuevaPostura = (): Postura => ({ n: 0, pieza: [], m: [] });

// ---- la pila de matrices (columna mayor)
let M = new Float32Array(16);
const pila: Float32Array[] = [];
let hondo = 0;
let out: Postura = nuevaPostura();
const G = {
  ini(): void { M.fill(0); M[0] = M[5] = M[10] = M[15] = 1; hondo = 0; },
  en(f: () => void): void {
    const p = pila[hondo] ?? (pila[hondo] = new Float32Array(16));
    p.set(M); hondo++; f(); hondo--; M.set(pila[hondo]);
  },
  tr(x: number, y: number, z: number) { for (let i = 0; i < 3; i++) M[12 + i] += M[i] * x + M[4 + i] * y + M[8 + i] * z; return G; },
  gira(p: number, q: number, a: number) {
    if (!a) return G;
    const c = cos(a), s = sen(a);
    for (let i = 0; i < 3; i++) { const u = M[p * 4 + i], v = M[q * 4 + i]; M[p * 4 + i] = u * c + v * s; M[q * 4 + i] = v * c - u * s; }
    return G;
  },
  rx(a: number) { return G.gira(1, 2, a); },
  ry(a: number) { return G.gira(2, 0, a); },
  rz(a: number) { return G.gira(0, 1, a); },
  es(x: number, y = x, z = x) { for (let i = 0; i < 3; i++) { M[i] *= x; M[4 + i] *= y; M[8 + i] *= z; } return G; },
};
/** Pone una pieza donde está la pila. */
function pon(n: string): void {
  const i = out.n++;
  out.pieza[i] = n;
  (out.m[i] ?? (out.m[i] = new Float32Array(16))).set(M);
}
const seg = (n: number, f: (i: number, u: number) => void) => { for (let i = 0; i < n; i++) f(i, n > 1 ? i / (n - 1) : 0); };
/** Cadena de n piezas de largo L (hacia −Z si L < 0); f da los giros, dib dibuja. */
const cadena = (n: number, L: number, f: (i: number, u: number) => void, dib: (i: number, u: number) => void) => seg(n, (i, u) => { f(i, u); dib(i, u); G.tr(0, 0, L); });

type Rig = (c: Canales, A: boolean) => void;
const BESTIA: Record<Cuerpo, Rig> = {
  serpentina(c, A) {
    const g = golpe(c.ataca), al = c.alza * (1 - c.cae);
    // El cuerpo enroscado en el suelo y el cuello que sale del centro.
    G.en(() => {
      // En detalle bajo, 8 anillos en vez de 13 por la misma vuelta; cada uno se estira lo que mide su tramo de la
      // espiral (el anillo mide 0,34 de largo), así el rollo no queda en trozos sueltos.
      const n = A ? 13 : 8, paso = (13 * 0.44) / n, dr = (12 * 0.045) / (n - 1), ds = (12 * 0.06) / (n - 1);
      for (let i = 0; i < n; i++) {
        const a = -0.6 - i * paso + sen(c.t * 0.7) * 0.04, r = 0.6 + i * dr, s = 1.35 - i * ds;
        const largo = Math.max(1.05, (r * paso * 1.12) / (0.34 * s));
        G.en(() => {
          G.tr(sen(a) * r * (1 + c.cae * 0.25), 0.19 * s + (i < 4 ? (0.2 - i * 0.05) * (1 - c.cae) : 0), cos(a) * r - 0.35).ry(a + PI / 2).es(s, s, s * largo);
          pon("anillo");
          if (A && i % 2 === 0) pon("crin");
        });
      }
    });
    G.tr(0, 0.28, -0.1);
    if (c.cae) G.rz(c.cae * c.cae * 1.3 * c.lado);
    const base = mez(-0.5, -1.35, al), n = A ? 9 : 6, L = A ? 0.27 : 0.4;
    G.rx(base * (1 - c.cae * 0.85)).ry(sen(c.t * 0.9) * 0.12);
    seg(n, (i, u) => {
      const s = mez(1.22, 0.86, u);
      G.en(() => {
        G.es(s * (1 + 0.25 * al * sen(u * PI) * (u > 0.45 ? 1 : 0.3)), s, A ? 1.05 : 1.55);
        pon("anillo");
        if (u > 0.15) G.en(() => { G.es(1, 1 + al * 0.5 + c.ruge * 0.4, 1); pon("crin"); });
      });
      G.tr(0, 0, L).rx(mez(0.02, u < 0.45 ? -0.02 : 0.3, al) * (9 / n) + g * (u < 0.5 ? 0.17 : -0.1) * (9 / n) + c.dolor * sen(c.t * 26 + i) * 0.07 + c.cae * 0.09)
        .ry(sen(c.t * 1.5 - i * 0.55) * 0.07 * (1 - c.cae) + c.mira / n + c.lado * c.dolor * 0.12);
    });
    G.rx(mez(0.25, 0.1, al) - g * 0.3 - c.ruge * 0.45).rz(c.dolor * 0.3 * c.lado).es(1.25);
    pon("cabeza");
    G.tr(0, -0.05, 0.02).rx(0.08 + c.boca * 0.85);
    pon("quijada");
  },
  mole(c) {
    const g = golpe(c.ataca), w = c.paso * 5, an = c.anda, cojo = c.herido;
    G.tr(0, -c.cae * 0.42 - Math.abs(sen(w)) * 0.05 * an + c.alza * 0.12, g * 0.45 * (1 - c.cae))
      .rz(c.cae * 1.2 * c.lado + sen(w) * 0.04 * an + cojo * 0.05 * an * Math.abs(sen(w))).rx(-c.alza * 0.28 + g * 0.1 + c.dolor * 0.12);
    const pata = (x: number, z: number, f: number, del: boolean) => G.en(() => {
      const s = sen(w + f) * an * (Math.sign(x) === cojo ? 0.45 : 1);
      G.tr(x, del ? 0.86 : 0.8, z).es(del ? 1.12 : 1).rx(-s * 0.5 + (del ? c.alza * (0.95 + 0.2 * sen(c.t * 6)) : c.alza * 0.28)).rz(c.cae * 0.3 * -Math.sign(x));
      pon("muslo");
      G.tr(0, -0.38, 0).rx(Math.max(0, sen(w + f + 1.2)) * 0.7 * an + (del ? -c.alza * 1.3 : 0) + c.cae * 0.5);
      pon("cana");
    });
    pata(0.42, 0.42, 0, true); pata(-0.42, 0.42, PI, true); pata(0.38, -0.55, PI, false); pata(-0.38, -0.55, 0, false);
    G.en(() => { G.es(1, 1 + sen(c.t * 1.8) * 0.015 + c.ruge * 0.03, 1); pon("cuerpo"); });
    G.en(() => { G.tr(0, 0.86, -0.98).rx(sen(c.t * 2) * 0.1 - c.ruge * 0.5).ry(sen(c.t * 3.1) * 0.4); pon("cola"); });
    G.tr(0, 1.06, 0.92).ry(c.mira + sen(c.t * 0.8) * 0.08).rx(0.12 - g * 0.75 - c.ruge * 0.55 + c.alza * 0.1 + c.dolor * 0.3)
      .rz(c.dolor * 0.35 * c.lado + (g > 0 ? g * 0.25 * c.lado : 0)).es(1.12);
    pon("cabeza");
    G.tr(0, -0.2, 0.14).rx(0.05 + c.boca * 0.6);
    pon("quijada");
  },
  alada(c, A) {
    const g = golpe(c.ataca), v = c.alza * (1 - c.cae), alt = v * 1.25, ale = sen(c.t * (v > 0.3 ? 7.5 : 1.6));
    G.tr(0, 0.62 + alt - v * ale * 0.12 - c.cae * 0.4 - (g > 0 ? g * 0.5 * v : 0), g * 0.55)
      .rx(-0.35 - v * 0.35 + g * 0.55 + c.cae * 0.5).rz(c.cae * 1.0 * c.lado + c.dolor * 0.3 * c.lado).es(1.12);
    pon("cuerpo");
    for (const l of [-1, 1]) {
      G.en(() => { G.tr(l * 0.2, -0.08, -0.12).rx(0.45 + v * (0.4 - g * 1.4) + sen(c.paso * 5 + l) * 0.5 * c.anda * (l === c.herido ? 0.45 : 1)).ry(l * 0.2); pon("pata"); });
      G.en(() => {
        // El ala: hombro, brazo, mano; plegada en tierra, abierta al rugir y al volar; la del lado herido, a medias.
        const ab = Math.max(v, c.ruge) * (1 - c.cae) * (l === c.herido ? 0.7 : 1), roto = c.cae * 0.8;
        G.tr(l * 0.24, 0.26, 0.2).es(l, 1, 1).ry(mez(1.05, 0.06, ab) + roto * 0.5).rz(mez(0.75, 0.28 + (v > 0.3 ? ale * 0.72 : 0.22), ab) - roto).rx(-0.15 + v * 0.1).es(1.15);
        pon("ala");
        G.tr(0.84, 0, 0).ry(mez(1.7, 0.12, ab)).rz(mez(-0.4, v > 0.3 ? sen(c.t * 7.5 - 0.9) * 0.55 : 0.12, ab));
        pon("alaMano");
      });
    }
    G.en(() => {
      const n = A ? 6 : 4, L = A ? -0.28 : -0.4;
      G.tr(0, -0.14, -0.48).rx(0.35 + v * 0.35);
      cadena(n, L, (i) => G.rx(0.05 - c.cae * 0.06).ry(sen(c.t * 2.2 - i * 0.7) * 0.18), (i) => G.en(() => { G.es(1 - i * (A ? 0.12 : 0.17), 1 - i * (A ? 0.12 : 0.17), A ? 1 : 1.4); pon("cola"); }));
      G.es(1.3);
      pon("punta");
    });
    G.tr(0, 0.3, 0.42).rx(-0.75 + g * 0.55 + c.cae * 0.8 - c.ruge * 0.2).ry(c.mira * 0.5);
    pon("cuello");
    G.tr(0, 0, 0.36).rx(1.0 + v * 0.35 - g * 0.6 - c.ruge * 0.45).ry(c.mira * 0.5 + sen(c.t * 1.1) * 0.1).rz(c.dolor * 0.4 * c.lado).es(1.25);
    pon("cabeza");
    G.tr(0, -0.05, 0).rx(0.05 + c.boca * 0.75);
    pon("quijada");
  },
  coraza(c, A) {
    const g = golpe(c.ataca), h = (0.52 + c.alza * 0.42 + sen(c.t * 1.5) * 0.02) * (1 - c.cae * 0.75), w = c.paso * 6;
    for (const l of [-1, 1]) for (let j = 0; j < 4; j++) G.en(() => {
      const z = 0.55 - j * 0.36, f = w + j * 1.9 + (l > 0 ? PI : 0), lev = Math.max(0, sen(f)) * c.anda * (l === c.herido ? 0.4 : 1), a = (j - 1.4) * -0.32 + cos(f) * 0.28 * c.anda;
      G.tr(l * 0.7, h + 0.12, z).es(l, 1, 1).ry(-a).rz(0.1 + lev * 0.35 - c.alza * 0.1 + c.cae * 0.5 + c.dolor * sen(c.t * 30 + j) * 0.15).es(1.12);
      pon("muslo");
      G.tr(0.5, 0.36, 0).rz(0.12 - h * 0.35 + lev * 0.3 - c.cae * 0.9 + c.alza * 0.25).es(1.05, 0.72 + h * 0.75, 1.05);
      if (A || j % 2 === 0) pon("espina");
    });
    G.tr(0, h, g > 0 ? g * 0.38 : g * 0.12).rx(-c.alza * 0.32 + c.dolor * 0.1 - g * 0.06).rz(sen(w) * 0.04 * c.anda + c.cae * 0.22 * c.lado + c.dolor * 0.12 * c.lado);
    G.en(() => { G.es(1.08); pon("caparazon"); });
    G.en(() => { G.tr(0, 0.22, 0.72).rx(0.05 + c.alza * 0.25 + c.cae * 0.3).ry(c.mira * 0.6).es(1.2); pon("cara"); });
    for (const l of [-1, 1]) G.en(() => {
      // La pinza grande es la del lado izquierdo de la bestia (+X); pega la del `lado`.
      const mia = l === c.lado, q = mia ? g : g * 0.15, s = l > 0 ? 1.35 : 0.92, sube = Math.max(c.alza * 0.9, c.ruge);
      G.tr(l * 0.62, 0.14, 0.62).es(l * s, s, s).ry(0.42 + (q < 0 ? -q * 0.4 : -q * 1.15)).rx(-0.15 - sube * 0.75 + (q < 0 ? q * 0.55 : q * 0.25) + c.cae * 0.6);
      pon("brazo");
      G.tr(0.08, 0.02, 0.5).ry(-0.8 + (q > 0 ? q * 0.45 : -q * 0.3)).rx(-0.1 - sube * 0.25 + q * 0.3 + sen(c.t * 1.7 + l) * 0.06);
      pon("pinza");
      G.tr(-0.07, 0, 0.5).ry(-0.12 - Math.max(c.boca * 0.75 * (0.7 + 0.3 * sen(c.t * 14)), q < 0 ? -q * 0.85 : 0, sube * 0.3) + (q > 0 ? q * 0.1 : 0));
      pon("dedo");
    });
  },
  gusano(c, A) {
    const g = golpe(c.ataca), al = c.alza * (1 - c.cae);
    // La cola, que asoma por otro hoyo.
    G.en(() => {
      G.tr(-0.35, -0.12, -1.05).rx(-1.1 + sen(c.t * 1.2) * 0.1 + c.cae * 0.8).es(0.9);
      G.rx(PI).rz(PI);
      cadena(A ? 2 : 1, -0.26, () => G.rx(0.22), () => pon("anillo"));
      pon("cola");
    });
    const n = A ? 10 : 7, L = A ? 0.25 : 0.34;
    G.tr(0, -0.35, -0.15).rz(c.cae * 0.5 * c.lado).rx(mez(-1.05, -1.5, al) * (1 - c.cae * 0.45)).tr(0, 0, c.cae * 0.45);
    seg(n, (i, u) => {
      const p = 1 + sen(c.t * 2.6 - i * 0.8) * 0.045;
      G.en(() => { G.es(mez(1.22, 0.95, u) * p, mez(1.22, 0.95, u) * p, A ? 1 : 1.36); pon("anillo"); });
      G.tr(0, 0, L).rx((mez(0.13, u < 0.5 ? 0 : 0.2, al) + g * (u < 0.45 ? 0.16 : -0.02) - c.ruge * 0.04) * (10 / n))
        .ry(sen(c.t * 1.1 - i * 0.4) * 0.05 * (1 - c.cae) + c.mira / n + c.dolor * sen(c.t * 24 + i) * 0.05);
    });
    G.rx(-c.ruge * 0.25 + 0.05).es(1.02);
    pon("cuello");
    G.tr(0, 0, 0.22);
    for (let j = 0; j < 5; j++) G.en(() => { G.rz((j / 5) * 2 * PI + 0.63).tr(0, 0.33, 0).rx(mez(0.62, -0.75, Math.max(c.boca, g > 0 ? 1 : 0)) + sen(c.t * 3 + j) * 0.04); pon("labio"); });
  },
  seis_patas(c, A) {
    const g = golpe(c.ataca), w = c.paso * 5.5, al = c.alza * (1 - c.cae);
    G.tr(0, 0.74 - c.cae * 0.52 - (g < 0 ? -g * 0.16 : 0) + Math.abs(sen(w)) * 0.03 * c.anda + al * 0.1, g * 0.5 - al * 0.15)
      .rx(-al * 0.42 + g * 0.08 + c.dolor * 0.08).rz(c.cae * 1.0 * c.lado + c.dolor * 0.18 * c.lado + c.herido * 0.04 * c.anda * Math.abs(sen(w))).es(1.08);
    G.en(() => { G.es(1 + sen(c.t * 2.1) * 0.012, 1, 1); pon("cuerpo"); });
    for (const l of [-1, 1]) for (let j = 0; j < 3; j++) G.en(() => {
      const f = w + j * 2.1 + (l > 0 ? PI : 0), s = sen(f) * c.anda * (l === c.herido ? 0.45 : 1), z = 0.55 - j * 0.55, del = j === 0 ? al : 0, zar = j === 0 && l === c.lado ? g : 0;
      G.tr(l * 0.36, 0, z).es(l, 1, 1).rx(-s * 0.55 - (j - 1) * 0.18 + (j === 0 ? 0 : al * 0.42) - del * (1.0 + 0.25 * sen(c.t * 8 + l)) + (zar < 0 ? zar : -zar * 0.35)).rz(0.22 + del * 0.2 + c.cae * 0.5);
      pon("muslo");
      G.tr(0.08, -0.34, 0.02).rx(0.12 + Math.max(0, cos(f)) * 0.6 * c.anda - (g < 0 ? g * 0.3 : 0) + (zar < 0 ? -zar * 1.1 : 0) + del * 0.6).rz(-0.15);
      pon("zarpa");
    });
    G.en(() => {
      const n = A ? 8 : 5, L = A ? -0.27 : -0.4;
      G.tr(0, 0.02, -0.9).rx(0.35 + al * 0.4 + c.ruge * 0.5);
      cadena(n, L, (i) => G.rx((-0.02 + (0.24 + c.ruge * 0.1) * (i > 1 ? 1 : 0) * (1 - c.cae)) * (A ? 1 : 1.5)).ry(sen(c.t * 1.9 - i * 0.5) * 0.12),
        (i) => G.en(() => { const s = 1.05 - i * (A ? 0.09 : 0.14); G.es(s, s, A ? 1 : 1.45); pon("cola"); }));
      pon("aguijon");
    });
    G.tr(0, 0.28, 0.76).rx(-0.75 + g * 0.6 + c.cae * 0.9 - c.ruge * 0.1 + al * 0.2).ry(c.mira * 0.4 + sen(c.t * 0.9) * 0.08);
    pon("cuello");
    G.tr(0, 0, 0.42).rx(0.15 + g * 0.12).ry(c.mira * 0.3).es(0.9);
    pon("cuello");
    G.tr(0, 0, 0.46).rx(0.72 - g * 0.65 - c.ruge * 0.5 + al * 0.1).ry(c.mira * 0.3).rz(c.dolor * 0.4 * c.lado).es(1.35);
    pon("cabeza");
    G.tr(0, -0.06, 0.02).rx(0.05 + c.boca * 0.78);
    pon("quijada");
  },
  raigambre(c, A) {
    const g = golpe(c.ataca), al = c.alza * (1 - c.cae), baja = c.cae;
    const nf = A ? 6 : 4;
    for (let j = 0; j < nf; j++) G.en(() => { G.ry((j / nf) * 2 * PI + 0.5).tr(0, 0.1 + al * 0.25, 0.42).rx(-al * 0.55 - c.ruge * 0.4 + sen(c.t * 2 + j) * 0.05 + 0.05).es(1.2); pon("faldon"); });
    const R = A ? 8 : 5;
    for (let j = 0; j < R; j++) G.en(() => {
      const a = ((j + 0.5) / R) * 2 * PI, del = Math.abs(Math.atan2(sen(a), cos(a))) < 1.0, l = sen(a) > 0 ? 1 : -1, pega = del ? g : 0;
      const sube = del ? Math.max(al, c.ruge * 0.7) : al * 0.15;
      G.ry(a + (del ? l * 0.55 * sube * (1 - Math.max(0, pega)) : 0)).tr(0, 0.3 + sube * 0.6, 0.36).rx(-0.35 - sube * 1.15 + pega * 0.9 + c.cae * 0.35);
      const n = A ? (del ? 4 : 3) : del ? 3 : 2;
      for (let i = 0; i < n; i++) {
        pon("raiz");
        G.tr(0, 0, 0.48).rx(mez(0.36, del ? 0.05 : 0.3, sube) - (pega < 0 ? pega * -0.25 : -pega * 0.12) + sen(c.t * 1.8 - i * 0.9 + j) * 0.12 * (1 - c.cae))
          .ry(sen(c.t * 1.3 - i * 0.8 + j * 2) * 0.18 * (1 - c.cae) - l * (pega > 0 ? 0.16 : 0)).es(0.88);
      }
      pon("punta");
    });
    G.tr(0, 0.08 - baja * 0.35, 0).rx(-al * 0.12 + g * 0.32 + c.dolor * 0.15).rz(sen(c.t * 0.9) * 0.03 + c.cae * 0.7 * c.lado + c.dolor * 0.2 * c.lado)
      .es(1.12, (1.08 + al * 0.28) * (1 - baja * 0.45), 1.12);
    pon("masa");
    G.tr(0, 0.5, 0.53).rx(-0.16).es(0.8 + c.boca * 0.5, 0.75 + c.boca * 0.6, 1);
    pon("boca");
  },
  cresta(c, A) {
    const g = golpe(c.ataca), w = c.paso * 5.5, al = c.alza, cr = Math.max(c.ruge, al * 0.8);
    G.tr(0, 0.78 - c.cae * 0.55 - (g < 0 ? -g * 0.12 : 0) + Math.abs(sen(w)) * 0.06 * c.anda, g * 0.55 * (1 - c.cae)).rz(c.cae * 1.35 * c.lado + c.herido * 0.06 * c.anda * Math.abs(sen(w))).es(1.12);
    for (const l of [-1, 1]) G.en(() => {
      const f = w + (l > 0 ? PI : 0), s = sen(f) * c.anda * (l === c.herido ? 0.5 : 1);
      G.tr(l * 0.24, 0, -0.08).rx(-s * 0.65 - 0.12 - (g < 0 ? -g * 0.3 : 0) - c.cae * 0.5);
      pon("muslo");
      G.tr(0, -0.36, 0.06).rx(0.12 + Math.max(0, cos(f)) * 0.75 * c.anda + (g < 0 ? -g * 0.3 : 0) + c.cae * 0.9);
      pon("pie");
    });
    G.rx(0.22 - al * 0.28 + g * 0.35 + c.dolor * 0.2 - c.ruge * 0.1).ry(sen(c.t * 0.8) * 0.05);
    G.en(() => {
      const n = A ? 8 : 5, L = A ? -0.28 : -0.42;
      G.tr(0, -0.05, -0.22).rx(0.18 - al * 0.1);
      cadena(n, L, (i) => G.rx((-0.05 + (i > (A ? 3 : 2) ? 0.13 : 0)) * (A ? 1 : 1.4)).ry(sen(c.t * 2 - i * 0.55) * 0.12),
        (i) => G.en(() => { const s = 1.1 - i * (A ? 0.11 : 0.17); G.es(s, s, A ? 1 : 1.5); pon("cola"); }));
    });
    pon("torso");
    for (const l of [-1, 1]) G.en(() => { G.tr(l * 0.27, 0.62, 0.26).es(l, 1, 1).rx(-0.2 - Math.max(al, c.ruge) * 0.9 - (g < 0 ? -g * 0.7 : -g * 0.4)).rz(0.35 + c.ruge * 0.6); pon("brazo"); });
    G.tr(0, 0.92, 0.22).rx(-0.12 - g * 0.3 - c.ruge * 0.3).ry(c.mira).rz(c.dolor * 0.4 * c.lado);
    G.en(() => {
      G.tr(0, 0.12, -0.08).rx(-0.5 + cr * 0.32);
      const n = A ? 9 : 7;
      for (let i = 0; i < n; i++) G.en(() => {
        const u = (i - (n - 1) / 2) / ((n - 1) / 2);
        G.rz(-u * mez(0.22, 1.75, cr)).rx(-0.12 * (1 - Math.abs(u))).es(1.15 - Math.abs(u) * 0.3);
        if (i === n - 1) G.es(0.55, 1, 1);
        pon("varilla");
      });
    });
    G.es(1.35);
    pon("cabeza");
    G.rx(0.05 + c.boca * 0.8);
    pon("quijada");
  },
};

/** Pone la Grande `cuerpo` con estos canales (medida "grande", frente +Z). `alto`: detalle alto (si no, el liviano). */
export function posar(cuerpo: Cuerpo, c: Canales, alto: boolean, o: Postura): Postura {
  out = o;
  out.n = 0;
  G.ini();
  BESTIA[cuerpo](c, alto);
  return o;
}
