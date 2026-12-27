/**
 * La guerra, parte 3: lo que un pueblo recuerda de una guerra a otra (decisión "Guerra, parte 3" en
 * `docs/decisiones.md`). Solo entra lo que contaron los que volvieron: si no vuelve nadie, no aprenden. Es memoria del
 * pueblo sobre lugares y costumbres (las bocas que vieron, cuántos les cayeron en cada una, si solemos cerrar la boca o
 * salir), nunca de un jefe que asciende ni de una persona nuestra. En Calmo dura solo esa guerra (no se escribe); en
 * Clásico, `PENSAR_DIF.memoriaAnios` = 10 años; en Desquiciado, 60.
 *
 * Bloque "guerra-memoria" (JSON, FORMAT 1): no existe hasta que alguien vuelve a contar (una partida sin eso tiene el
 * mismo `stateHash` que antes). Se registra justo después del bloque "defensa".
 *
 * La guerra, parte 7 (jefes con carácter): el pueblo recuerda también a su jefe de guerra (`j`): nombre, carácter y
 * rasgos (los de su nacimiento, que nunca cambian), cuántas veces vino y perdió, y lo que le falló (lecciones por plan).
 * Solo se escribe si el jefe vuelve vivo; si cae o no vuelve nadie, queda anotado que no volvió y la próxima guerra trae
 * un jefe nuevo (otra generación). Con algún jefe el bloque pasa a FORMAT 2 (el 1 carga igual; sin jefes se escribe el 1).
 */
import type { Sim } from "../sim";
import { TICKS_PER_YEAR } from "../calendar";
import { DEFENSA_BLOB } from "../guerra/api";
import { PENSAR_DIF } from "../../content/batalla";
import type { DificultadId } from "../../content/dificultad";
import type { Creencia, EntradaVista } from "./pensar";
import type { JefeH } from "./jefes";

export const MEMORIA_BLOB = "guerra-memoria";
const FORMAT = 1;
const FORMAT_JEFES = 2;

/** Lo que un pueblo recuerda de su jefe de guerra (parte 7). `muere`: no volvió de la última guerra (cayó, o nadie volvió). */
export interface JefeMem {
  n: string;
  car: number;
  r: number[];
  g: number;
  ve: number;
  de: number;
  f?: number[];
  t: number;
  muere?: 1;
}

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
  /** Parte 7: el jefe de guerra de cada pueblo (por clave de bando). */
  j: Record<string, JefeMem> = {};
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

  /**
   * Parte 7: el jefe que recuerda `clave` y si es el mismo que vuelve (vivo y dentro de los años del modo). Si no, la
   * generación del próximo y el nombre del que no volvió ("" si se olvidó por los años).
   */
  jefe(clave: string, dif: DificultadId): { mem: JefeMem | null; vigente: boolean; g: number; muerto: string } {
    const r = this.j[clave];
    if (!r) return { mem: null, vigente: false, g: 0, muerto: "" };
    const anios = PENSAR_DIF[dif].memoriaAnios;
    const vigente = !r.muere && anios > 0 && this.sim.tick - r.t <= anios * TICKS_PER_YEAR;
    return { mem: r, vigente, g: vigente ? r.g : r.g + 1, muerto: r.muere ? r.n : "" };
  }

  /** Parte 7: al irse, lo que el pueblo recordará de su jefe (no en Calmo). `vuelve`: el jefe volvió vivo. */
  contarJefe(clave: string, j: JefeH, dif: DificultadId, vuelve: boolean, derrota: boolean, f: number[] | undefined): void {
    if (PENSAR_DIF[dif].memoriaAnios <= 0) return;
    const r: JefeMem = { n: j.n, car: j.car, r: j.r.slice(), g: j.g, ve: j.ve + 1, de: j.de + (derrota ? 1 : 0), t: this.sim.tick };
    if (vuelve && f) r.f = f.slice();
    if (!vuelve) r.muere = 1;
    this.j[clave] = r;
    this.registrar();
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
    const d: Record<string, unknown> = { f: FORMAT, m: this.m };
    if (Object.keys(this.j).length) {
      d.f = FORMAT_JEFES;
      d.j = this.j;
    }
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    try {
      const d = JSON.parse(new TextDecoder().decode(buf));
      if (d && (d.f === FORMAT || d.f === FORMAT_JEFES) && d.m && typeof d.m === "object") {
        this.m = d.m;
        this.j = d.j && typeof d.j === "object" ? d.j : {};
        this.registrar();
      }
    } catch {
      /* dañado: el pueblo empieza sin recuerdos */
    }
  }
}
