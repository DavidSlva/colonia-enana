/**
 * Peleas y monstruos, parte 7 ("Huellas y fama", 2026-12-26): el director PURO de lo que queda después de una pelea
 * (sin three). De `Snapshot.huellas3d` (src/client/huellas-vista.ts) y el tick de la foto saca, para cada cuadro:
 *  - EL LUGAR: pasto revuelto (terrones), armas rotas (astas partidas y rodelas de ellos) y una marca de tierra pisada;
 *    cuánto hay sale de cuánto se peleó y se va borrando con los días: cada cosa tiene su día de irse (de un hash fijo
 *    de la huella y la cosa) y la marca se achica hasta desaparecer al final de la huella;
 *  - EL CUERPO: en qué fase está la Grande muerta (tendida, huesos, restos chicos o nada) y cuánto se hundió.
 * Nada pide azar ni depende del reloj: lo mismo con la misma foto (la pausa congela, guardar no lo cambia).
 */
import type { CuerpoTres, HuellaTres, HuellasTres } from "../client/huellas-vista";

export type DetalleH = "alto" | "bajo" | "minimo";
/** Topes por cuadro según el detalle (lo de todas las huellas a la vista juntas). */
export const TOPE_HUELLAS: Record<DetalleH, { terrones: number; armas: number; marcas: number; huesos: number }> = {
  alto: { terrones: 96, armas: 32, marcas: 36, huesos: 40 },
  bajo: { terrones: 40, armas: 16, marcas: 16, huesos: 20 },
  minimo: { terrones: 16, armas: 8, marcas: 6, huesos: 10 },
};
/** Por huella como mucho (según cuánto se peleó). */
export const TERRONES_HUELLA = 16, ARMAS_HUELLA = 8, MARCAS_HUELLA = 6;

export const hashH = (a: number, b: number, c: number): number => {
  let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12;
  return x >>> 0;
};
const u = (h: number) => (h % 10007) / 10007;

/** Una cosa del suelo: dónde (mundo), giro, escala y qué. */
export interface CosaH { X: number; Y: number; Z: number; giro: number; s: number; k: "terron" | "asta" | "rodela" | "marca" | "costilla" | "craneo" | "cuero" | "hueso"; ladea?: number }

/** Cuánto de la huella ya pasó (0 recién, 1 se borró). */
export const edadDe = (h: HuellaTres, tick: number, dura: number): number => Math.max(0, Math.min(1, (tick - h.t) / Math.max(1, dura)));

/** El radio de la marca: más golpes, más tierra pisada. */
export const radioDe = (h: HuellaTres): number => Math.min(2.6, 1.1 + h.golpes * 0.07 + (h.caidos + h.bajas) * 0.05);

/** Lo que deja una huella en el cuadro (en orden fijo: terrones, armas, marca). */
export function cosasDeHuella(h: HuellaTres, tick: number, dura: number, out: CosaH[], quedan: { terrones: number; armas: number; marcas: number }): void {
  const e = edadDe(h, tick, dura);
  if (e >= 1) return;
  const semilla = hashH(h.x, h.y, h.t);
  const R = radioDe(h);
  const cx = h.x + 0.5, cz = h.y + 0.5, Y = -h.z;
  // La marca: manchas de tierra pisada alrededor del centro, que se achican con los días (a la mitad de su vida, la
  // mitad) y se van de a una (la última, al final de la huella).
  const nM = Math.min(MARCAS_HUELLA, 2 + Math.floor(h.golpes / 4));
  for (let k = 0; k < nM && quedan.marcas > 0; k++) {
    const hk = hashH(semilla, k, 3);
    if (k > 0 && e > 0.5 + 0.5 * u(hk >>> 3)) continue;
    const a = u(hk) * 6.28, r = k === 0 ? 0 : (0.25 + 0.45 * u(hk >>> 7)) * R;
    quedan.marcas--;
    out.push({ X: cx + Math.cos(a) * r, Y: Y + 0.01 + k * 0.002, Z: cz + Math.sin(a) * r, giro: u(hk >>> 11) * 6.28, s: (0.45 + 0.35 * u(hk >>> 5)) * (k === 0 ? 1.3 : 1) * (1 - e), k: "marca" });
  }
  // El pasto revuelto: cada terrón se va en su día (los primeros, antes).
  const nT = Math.min(TERRONES_HUELLA, 4 + Math.floor(h.golpes / 2));
  for (let k = 0; k < nT && quedan.terrones > 0; k++) {
    const hk = hashH(semilla, k, 1);
    if (e > 0.25 + 0.75 * u(hk >>> 3)) continue;
    const a = u(hk) * 6.28, r = Math.sqrt(u(hk >>> 7)) * R;
    quedan.terrones--;
    out.push({ X: cx + Math.cos(a) * r, Y: Y + 0.02, Z: cz + Math.sin(a) * r, giro: u(hk >>> 11) * 6.28, s: (0.7 + 0.6 * u(hk >>> 5)) * (1 - e * 0.5), k: "terron" });
  }
  // Las armas rotas: una por cada caído (de los dos lados) y alguna más si se peleó mucho; se las van llevando.
  const nA = Math.min(ARMAS_HUELLA, h.caidos + h.bajas + (h.golpes >= 6 ? 1 : 0));
  for (let k = 0; k < nA && quedan.armas > 0; k++) {
    const hk = hashH(semilla, k, 2);
    if (e > 0.35 + 0.6 * u(hk >>> 3)) continue;
    const a = u(hk) * 6.28, r = (0.3 + 0.7 * u(hk >>> 7)) * R * 0.9;
    // Las rodelas son de ellos (los que cayeron de su lado); en la cacería, solo astas.
    const rodela = !h.bestia && k >= h.caidos && u(hk >>> 9) < 0.45;
    quedan.armas--;
    out.push({ X: cx + Math.cos(a) * r, Y: Y + 0.02, Z: cz + Math.sin(a) * r, giro: u(hk >>> 11) * 6.28, s: 1, k: rodela ? "rodela" : "asta", ladea: rodela ? 0.2 + 0.3 * u(hk >>> 13) : 0 });
  }
}

/** La fase del cuerpo en el tick: tendida, huesos (con lo que se hundió, 0..1), restos chicos o nada. */
export function faseCuerpo(c: CuerpoTres, tick: number): { fase: "tendida" | "huesos" | "chicos" | "nada"; hunde: number } {
  if (tick < c.t || tick >= c.fin) return { fase: "nada", hunde: 0 };
  if (tick < c.huesos) return { fase: "tendida", hunde: 0 };
  const q = (tick - c.huesos) / Math.max(1, c.fin - c.huesos);
  // En el último tercio la tierra se los va llevando.
  return { fase: c.chicos ? "chicos" : "huesos", hunde: Math.max(0, (q - 0.66) / 0.34) };
}

/** Escala del esqueleto por tamaño (la misma que el cuerpo: 2, 3 y 4 casillas = 1, 1,5 y 2). */
export const ESCALA_HUESOS: Record<CuerpoTres["tamano"], number> = { grande: 1, enorme: 1.5, colosal: 2 };

/** Los huesos de una Grande (o los restos chicos): costillas en fila, el cráneo y algún hueso suelto. */
export function cosasDeCuerpo(c: CuerpoTres, tick: number, out: CosaH[], quedan: { huesos: number }): void {
  const f = faseCuerpo(c, tick);
  if (f.fase !== "huesos" && f.fase !== "chicos") return;
  const s = ESCALA_HUESOS[c.tamano];
  const yaw = (hashH(c.g, c.t, 3) % 628) / 100;
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const X0 = c.x + 0.5, Z0 = c.y + 0.5, Y = -c.z - f.hunde * 0.25 * s;
  // Con giro θ, la X local de una pieza queda en (cos θ, −sin θ): el espinazo va por ahí.
  const pon = (along: number, side: number, k: CosaH["k"], giro: number, esc: number, ladea = 0) => {
    if (quedan.huesos <= 0) return;
    quedan.huesos--;
    out.push({ X: X0 + (cs * along + sn * side) * s, Y, Z: Z0 + (cs * side - sn * along) * s, giro: yaw + giro, s: esc * s * (1 - f.hunde * 0.4), k, ladea });
  };
  if (f.fase === "chicos") {
    pon(0, 0, "cuero", 0.3, 1);
    pon(0.5, 0.3, "hueso", 1.1, 1);
    pon(-0.4, -0.2, "hueso", -0.6, 0.8);
    return;
  }
  const n = 6;
  for (let k = 0; k < n; k++) pon(-0.6 + (k * 1.2) / (n - 1), 0, "costilla", 0, 1 - Math.abs(k - (n - 1) / 2) * 0.08);
  pon(1.0, 0.05, "craneo", 0, 1);
  pon(-1.1, 0.4, "hueso", 0.9, 1);
  pon(0.2, -0.9, "hueso", -0.4, 0.9);
}

/** Todo lo de las huellas a la vista en este cuadro (sin los cuerpos tendidos: esos los dibuja criaturas.ts). */
export function cosasDe(h3: HuellasTres, tick: number, detalle: DetalleH, corte: number, hasta: number): CosaH[] {
  const out: CosaH[] = [];
  const t = TOPE_HUELLAS[detalle];
  const q = { terrones: t.terrones, armas: t.armas, marcas: t.marcas, huesos: t.huesos };
  // Las más nuevas primero (si hay que recortar, se recorta lo viejo).
  const hs = h3.huellas.filter((h) => h.z >= corte && h.z <= hasta).sort((a, b) => b.t - a.t);
  for (const h of hs) cosasDeHuella(h, tick, h3.dura, out, q);
  for (const c of h3.cuerpos) if (c.z >= corte && c.z <= hasta) cosasDeCuerpo(c, tick, out, q);
  return out;
}
