/**
 * El lugar de la partida (fase 4): los parámetros del sitio que eligió el jugador (src/core/world/site.ts) y lo que
 * la colonia sacó de su roca, guardados en el bloque "sitio" de la partida (entra en la huella de estado por
 * sim.saveHooks). Partidas viejas, sin bloque: DEFAULT_SITE.
 *
 * Formato del bloque: JSON UTF-8 { v: 1, site: SiteParams, mined: [material, cuenta][] }.
 */
import { DEFAULT_SITE, type SiteParams } from "./world/site";
import { NUM_MATERIALS } from "./materials";

export const SITE_BLOB = "sitio";
/** Lugar para el contador de excavado por material (holgado: los materiales se agregan al final). */
export const NUM_MATERIALS_CAP = Math.max(64, NUM_MATERIALS);

/** Copia saneada de un lugar (enteros donde corresponde y cavernas ordenadas sin repetir). */
export function cleanSite(s: Partial<SiteParams> | undefined): SiteParams {
  const d = DEFAULT_SITE;
  const int = (v: unknown, def: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : def);
  const src = s ?? {};
  const out: SiteParams = {
    seed: int(src.seed, d.seed, -0x80000000, 0xffffffff),
    biome: int(src.biome, d.biome, 0, 255),
    geology: int(src.geology, d.geology, 0, 255),
    temperature: int(src.temperature, d.temperature, -60, 60),
    rainfall: int(src.rainfall, d.rainfall, 0, 100),
    elevation: int(src.elevation, d.elevation, 0, 100),
    cavernDepths: [...new Set((Array.isArray(src.cavernDepths) ? src.cavernDepths : d.cavernDepths).filter((z) => Number.isInteger(z) && z >= 1 && z < 256))].sort((a, b) => a - b),
    surfaceWater: typeof src.surfaceWater === "boolean" ? src.surfaceWater : d.surfaceWater,
    life: int(src.life, d.life, 0, 100),
    danger: int(src.danger, d.danger, 0, 100),
    worldX: int(src.worldX, d.worldX, -1, 1 << 20),
    worldY: int(src.worldY, d.worldY, -1, 1 << 20),
  };
  if (typeof src.worldSeed === "number" && Number.isFinite(src.worldSeed)) out.worldSeed = src.worldSeed;
  if (typeof src.placeName === "string") out.placeName = src.placeName.slice(0, 80);
  if (src.historiaLargo === "corta" || src.historiaLargo === "larga") out.historiaLargo = src.historiaLargo; // fase 8d
  if (Array.isArray(src.ruinas)) {
    const TIPOS = ["aldea", "fortaleza", "mina", "santuario"];
    const CAUSAS = ["guerra", "hambre", "peste", "crecida", "derrumbe", "frio", "abandono", "bestia", "fuego"]; // "bestia": 8e (historia v2); "fuego": la colonia que cayó (historia/caida.ts)
    const RESTOS = ["tiestos", "escoria", "pesas", "muescas", "huesos", "muro", "tumbas", "hogar", "garras"]; // "garras": 8e
    const rs = src.ruinas
      .filter((r) => r && TIPOS.includes(r.t) && CAUSAS.includes(r.c) && Array.isArray(r.r) && Number.isInteger(r.s) && r.s >= 0)
      .slice(0, 8)
      .map((r) => ({
        s: r.s, t: r.t, c: r.c, r: r.r.filter((x) => RESTOS.includes(x)),
        dx: int(r.dx, 0, -5, 5), dy: int(r.dy, 0, -5, 5), n: int(r.n, 1, 1, 3), p: r.p === true,
        ...(r.q === true ? { q: true as const } : {}),
      }));
    if (rs.length) out.ruinas = rs;
  }
  return out;
}

export function encodeSiteBlob(site: SiteParams, mined: Uint32Array): ArrayBuffer {
  const m: [number, number][] = [];
  for (let k = 0; k < mined.length; k++) if (mined[k] > 0) m.push([k, mined[k]]);
  const u8 = new TextEncoder().encode(JSON.stringify({ v: 1, site, mined: m }));
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
}

export function decodeSiteBlob(buf: ArrayBuffer): { site: SiteParams; mined: Uint32Array } {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as { v?: number; site?: Partial<SiteParams>; mined?: [number, number][] };
  if (!o || typeof o !== "object" || o.v !== 1) throw new Error("bloque del sitio inválido");
  const mined = new Uint32Array(NUM_MATERIALS_CAP);
  for (const [k, n] of o.mined ?? []) if (Number.isInteger(k) && k >= 0 && k < NUM_MATERIALS_CAP && n > 0) mined[k] = n >>> 0;
  return { site: cleanSite(o.site), mined };
}
