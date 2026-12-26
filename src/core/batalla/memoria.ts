/**
 * La guerra, parte 3: lo que un pueblo recuerda de una guerra a otra (decisión "Guerra, parte 3" en
 * `docs/decisiones.md`). Solo entra lo que contaron los que volvieron: si no vuelve nadie, no aprenden. Es memoria del
 * pueblo sobre lugares y costumbres (las bocas que vieron, cuántos les cayeron en cada una, si solemos cerrar la boca o
 * salir), nunca de un jefe que asciende ni de una persona nuestra. En Calmo dura solo esa guerra (no se escribe); en
 * Clásico, `PENSAR_DIF.memoriaAnios` = 10 años; en Desquiciado, 60.
 *
 * Bloque "guerra-memoria" (JSON, FORMAT 1): no existe hasta que alguien vuelve a contar (una partida sin eso tiene el
 * mismo `stateHash` que antes). Se registra justo después del bloque "defensa".
 */
import type { Sim } from "../sim";
import { TICKS_PER_YEAR } from "../calendar";
import { DEFENSA_BLOB } from "../guerra/api";
import { PENSAR_DIF } from "../../content/batalla";
import type { DificultadId } from "../../content/dificultad";
import type { Creencia, EntradaVista } from "./pensar";

export const MEMORIA_BLOB = "guerra-memoria";
const FORMAT = 1;

/** Lo que recuerda un pueblo (por clave de bando: "clan:3"). */
export interface MemPueblo {
  /** Tick en que volvieron a contarlo. */
  t: number;
  ent: EntradaVista[];
  hab: [number, number];
  /** Lados mirados (los que contaron). */
  mir: number[];
}

export class MemoriaGuerra {
  m: Record<string, MemPueblo> = {};
  private registrado = false;

  constructor(readonly sim: Sim) {}

  /** Lo que recuerda `clave` hoy (null si nada o si ya lo olvidó por los años del modo). */
  de(clave: string, dif: DificultadId): MemPueblo | null {
    const r = this.m[clave];
    const anios = PENSAR_DIF[dif].memoriaAnios;
    if (!r || anios <= 0 || this.sim.tick - r.t > anios * TICKS_PER_YEAR) return null;
    return r;
  }

  /** Los que volvieron cuentan lo que saben (no en Calmo, ni si no volvió nadie). */
  contar(clave: string, cr: Creencia, dif: DificultadId, vuelven: number): boolean {
    if (vuelven <= 0 || PENSAR_DIF[dif].memoriaAnios <= 0) return false;
    this.m[clave] = { t: this.sim.tick, ent: cr.ent.map((e) => ({ ...e })), hab: [cr.hab[0], cr.hab[1]], mir: cr.mir.map((t) => (t >= 0 ? this.sim.tick : -1)) };
    this.registrar();
    return true;
  }

  /** El bloque va justo después de "defensa" (o al final): el mismo lugar jugando de corrido o cargando. */
  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    const hooks = this.sim.saveHooks;
    const f = () => this.serialize();
    if (!hooks.has(DEFENSA_BLOB)) return void hooks.set(MEMORIA_BLOB, f);
    const todos = [...hooks].filter(([k]) => k !== MEMORIA_BLOB);
    hooks.clear();
    for (const [k, g] of todos) {
      hooks.set(k, g);
      if (k === DEFENSA_BLOB) hooks.set(MEMORIA_BLOB, f);
    }
  }

  serialize(): ArrayBuffer {
    return new TextEncoder().encode(JSON.stringify({ f: FORMAT, m: this.m })).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    try {
      const d = JSON.parse(new TextDecoder().decode(buf));
      if (d && d.f === FORMAT && d.m && typeof d.m === "object") {
        this.m = d.m;
        this.registrar();
      }
    } catch {
      /* dañado: el pueblo empieza sin recuerdos */
    }
  }
}
