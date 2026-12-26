/**
 * Peleas y monstruos, parte 7 ("Huellas y fama", 2026-12-26; decisión en docs/decisiones.md): dónde hubo pelea. Al
 * terminar un choque en la ciudad (`Defensa.alChoque`) anota la casilla del frente, el tick, dónde fue, cuántos golpes
 * hubo, cuántos de los nuestros cayeron, cuántos de ellos y quién cedió. La vista 3D lo lee para dibujar el pasto
 * revuelto, las armas rotas y la marca que se borra con los días (src/client/huellas-vista.ts, src/tres/huellas.ts).
 *
 * NADIE LO LEE PARA DECIDIR: no pide azar, no mueve a nadie, no cambia el choque ni la crónica. Es estado solo para
 * que la huella siga ahí después de guardar (guardar y seguir = no guardar).
 *
 * Bloque "huellas" (JSON, FORMAT 1) solo desde la primera huella: una partida sin choques no lo tiene y su
 * `stateHash` no cambia. Como mucho `HUELLAS_MAX` filas; al anotar se olvidan las de más de `HUELLA_DIAS` días.
 * La casilla está en marco/remapeo-bloques.ts (tomar tierra la renumera).
 */
import type { Sim } from "../sim";
import { TICKS_PER_DAY } from "../calendar";
import type { ChoqueResultado } from "../guerra/api";
import { defensaOf } from ".";

export const HUELLAS_BLOB = "huellas";
const FORMAT = 1;
/** Días que dura una huella (la marca se borra del todo al final). */
export const HUELLA_DIAS = 20;
export const HUELLAS_MAX = 12;

export const DONDE_HUELLA = ["campo", "boca", "puerta"] as const;
export type DondeHuella = (typeof DONDE_HUELLA)[number];

/** Una huella: dónde y cuándo, cuánto se peleó y cómo terminó (0 parejo, 1 cedimos, 2 cedieron ellos). */
export interface Huella {
  t: number;
  pos: number;
  donde: DondeHuella;
  golpes: number;
  caidos: number;
  bajas: number;
  cede: 0 | 1 | 2;
}

export class Huellas {
  lista: Huella[] = [];
  private registrado = false;
  constructor(private readonly sim: Sim) {}

  /** Lo llama la defensa al terminar el choque (ya sabe dónde fue: `ultimoChoque`). */
  alChoque(res: ChoqueResultado, donde: DondeHuella, pos: number): void {
    if (pos < 0 || pos >= this.sim.map.size) return;
    const t = this.sim.tick;
    const lim = (n: number) => Math.max(0, Math.min(99, n));
    const caidos = res.golpes.filter((g) => g.bando === 0 && g.grado !== "leve").length;
    const bajas = res.golpes.filter((g) => g.bando === 1).length;
    this.lista = this.lista.filter((h) => t - h.t < HUELLA_DIAS * TICKS_PER_DAY);
    this.lista.push({ t, pos, donde, golpes: lim(res.golpes.length), caidos: lim(caidos), bajas: lim(bajas), cede: res.cede === "nosotros" ? 1 : res.cede === "ellos" ? 2 : 0 });
    if (this.lista.length > HUELLAS_MAX) this.lista.splice(0, this.lista.length - HUELLAS_MAX);
    this.registrar();
  }

  /** Las que todavía se ven en el tick `t` (de la más vieja a la más nueva). */
  vivas(t = this.sim.tick): Huella[] {
    return this.lista.filter((h) => t >= h.t && t - h.t < HUELLA_DIAS * TICKS_PER_DAY);
  }

  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(HUELLAS_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const o = { v: FORMAT, h: this.lista.map((h) => [h.t, h.pos, DONDE_HUELLA.indexOf(h.donde), h.golpes, h.caidos, h.bajas, h.cede]) };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as { v?: unknown; h?: unknown };
    // Un bloque de otro formato empieza de cero (solo son huellas: no cambian nada de la partida).
    const filas = o && o.v === FORMAT && Array.isArray(o.h) ? o.h : [];
    this.lista = filas
      .filter((f): f is number[] => Array.isArray(f) && f.length === 7 && f.every((v) => Number.isInteger(v)))
      .map((f) => ({ t: f[0], pos: f[1], donde: DONDE_HUELLA[f[2]] ?? "campo", golpes: f[3], caidos: f[4], bajas: f[5], cede: (f[6] === 1 ? 1 : f[6] === 2 ? 2 : 0) as 0 | 1 | 2 }));
    this.registrar();
  }
}

const modules = new WeakMap<Sim, Huellas>();
export function huellasOf(sim: Sim): Huellas | undefined {
  return modules.get(sim);
}

/** Lo instala registerSystems después de la defensa (sin defensa no hace nada). */
export function installHuellas(sim: Sim): Huellas | null {
  const de = defensaOf(sim);
  if (!de) return null;
  const hu = new Huellas(sim);
  modules.set(sim, hu);
  const blob = sim.restoreBlobs?.[HUELLAS_BLOB];
  if (blob) {
    hu.restore(blob);
    delete sim.restoreBlobs![HUELLAS_BLOB];
  }
  de.alChoque.push((res) => {
    const u = de.ultimoChoque;
    if (u) hu.alChoque(res, u.donde, u.pos);
  });
  return hu;
}
