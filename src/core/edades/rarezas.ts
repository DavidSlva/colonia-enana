/**
 * Fase 10, tramo 10h: SUCESOS RAROS Y CADENAS DE LAS ERAS 3 A 6 (docs/diseno.md, "Fase 10: tramos paralelos y sus
 * contratos", "Sucesos raros y cadenas de la fase 10" y "Ficha 10h"; decisión "Fase 10, tramo 10h" en
 * docs/decisiones.md; catálogo, cadenas, ritmo y textos en src/content/rarezas-edades.ts).
 *
 *  - SOLO OYE el canal `oirEdades` del contrato: los tramos 10a a 10g publican lo que pasa (la señal que se ve en el
 *    mundo: el humo negro, el molde mojado, la mina que cruje) y aquí se guarda como EXPOSICIÓN con su causa en palabras.
 *    No importa a ningún tramo; del núcleo lee solo lo público (personas, el mundo, el calendario, lo cavado).
 *  - SUCESOS: mientras un hecho está en su ventana, cada día se tira el ritmo de la dificultad (por mil por día con la
 *    causa cumplida); sin el hecho no puede pasar. Cada carta lleva su "¿Por qué?" con una cláusula por eslabón, todas
 *    verdaderas al salir (las pruebas las vuelven a evaluar con `onCarta`).
 *  - CADENAS: las siete de la sección de tramos. Un hecho o un suceso que calza con el paso siguiente de una cadena viva
 *    la alarga; mientras la cadena espera un suceso, ese suceso tira más (`cadenaPct`). Al llegar a su largo (o a
 *    `cadenaMax` de la dificultad) se cierra con su capítulo en la crónica (familia `edad:`) y una carta que la cuenta.
 *  - AVISOS: en calmo, un peligro que nace de algo a la vista trae carta de aviso días antes; lo invisible avisa
 *    siempre. Calmo nunca mata; clásico hiere grave (la muerte, si llega, va por la fiebre); desquiciado puede matar.
 *
 * Determinismo: azar solo de "edades-rarezas" (qué suceso toca) y "edades-cadena" (lo que decide un eslabón y el dado
 * del desquiciado), pedidos la primera vez que hacen falta. El bloque "edades-rarezas" (JSON, FORMAT 1) nace con el
 * primer hecho oído: una partida en la que nadie publica no lo tiene, no crea flujos y su `stateHash` no cambia.
 * Costo: un sistema por día que sale al instante sin hechos; con ellos, una pasada por el catálogo sobre ≤ 128 hechos.
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_YEAR, SEASONS, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import type { Rng } from "../rng";
import { People } from "../people";
import { V, NUM_VALUES } from "../people/data";
import { ADULT_AGE } from "../people/life";
import { DEATH_CAUSES } from "../people/people";
import { SKILL_ARTESANIA } from "../systems/worktypes";
import { Mat } from "../materials";
import { worldOf } from "../world";
import { exteriorOf } from "../exterior";
import { eventsOf } from "../events";
import { addMoodThought, injure } from "../events/effects";
import { enfermarDe } from "../events/heridas";
import { GRADOS } from "../../content/rarezas";
import { edadesDe } from "../../content/edades";
import {
  SUCESOS_EDADES, SUCESO_EDAD_DE, CADENAS_EDADES, HECHO_TEXTO, TX_EDADES, AVISO_EDADES, OPCIONES_EDADES, RUEDA_DESPUES,
  REGLAS_EDADES, CADENA_TX, ritmoRarezasEdades, type SucesoEdadDef, type CadenaEdadDef, type DanoEdad, type PasoCadena,
} from "../../content/rarezas-edades";
import {
  EDADES_RAREZAS_BLOB, EDADES_RAREZAS_STREAM, EDADES_CADENA_STREAM, EDADES_FORMAT, PREFIJO_CRONICA_EDADES, oirEdades,
  type EventoEdad, type HechoEdad,
} from "./api";

const DAY = TICKS_PER_DAY;
const YEAR = TICKS_PER_YEAR;
const OFFSET = 677;
const EX_MAX = 128;
const VIS_MAX = 200;
const HIST_MAX = 16;
const corto = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");
/** La fecha corta de un eslabón ("Año 2, otoño 3"). */
export function fechaEdad(t: number): string {
  const d = dateOf(Math.max(0, t));
  return `Año ${d.year}, ${SEASONS[d.season]} ${d.day}`;
}

/** Una cláusula del "¿Por qué?" con su prueba contra el estado. */
export interface ClE {
  t: string;
  ok: () => boolean;
}
/** Lo que el módulo deja a las pruebas en cada carta (no se guarda). */
export interface RegistroEdad {
  tick: number;
  id: string;
  des: string;
  clausulas: ClE[];
  senal: boolean;
  /** Daño que tocó (si hubo), y si mató. */
  dano?: DanoEdad;
  mato?: boolean;
  /** Eslabones de la cadena que cita (0 si no viene de una). */
  cadena: number;
}

interface Expo { n: number; k: HechoEdad; t: number; p: number; i: number; c: number; x: string; pc: string[]; u: string[] }
interface Visto { n: number; id: string; des: string; t: number; p: number; i: number; c: number; x: string; u: string[] }
interface Senal { id: string; card: number; t0: number; t1: number; ex: number; vn: number; dec: number }
interface Pend { card: number; id: string; des: string; p: number; c: number; au: number }
interface Eslab { k: string; t: number; x: string; p: number }
interface CadViva { d: string; t: number; es: Eslab[]; ci: number }
export interface EstadoRarezasEdades {
  f: number;
  nx: number;
  ex: Expo[];
  /** Primera vez que se oyó cada hecho (la mina vieja del minero). */
  pri: Record<string, number>;
  vis: Visto[];
  sen: Senal[];
  pend: Pend[];
  cad: CadViva[];
  hist: CadViva[];
  ult: number;
  reg: string[];
}

function vacio(): EstadoRarezasEdades {
  return { f: EDADES_FORMAT, nx: 1, ex: [], pri: {}, vis: [], sen: [], pend: [], cad: [], hist: [], ult: -1_000_000_000, reg: [] };
}

interface Pieza {
  d: SucesoEdadDef;
  e: Expo | null;
  v: Visto | null;
  con: Expo[];
  quizas: Expo[];
  cl: ClE[];
  p: number;
  q: number;
  c: number;
}

interface EvCadena { k: string; id: string; des: string; t: number; x: string; p: number; ci: number }

export class RarezasEdades {
  onCarta: ((r: RegistroEdad) => void) | null = null;
  /** Pruebas: toda tirada sale y no hace falta esperar entre dos sucesos. */
  siempre = false;
  private st0: EstadoRarezasEdades | null = null;
  private registrado = false;
  private _rng: Rng | null = null;
  private _rngC: Rng | null = null;
  private cierres: CadViva[] = [];

  constructor(
    readonly sim: Sim,
    readonly difId: string | undefined,
    st?: EstadoRarezasEdades,
  ) {
    if (st) {
      this.st0 = st;
      this.registrar();
    }
  }

  // ------------------------------------------------------------------ estado (perezoso)

  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(EDADES_RAREZAS_BLOB, () => new TextEncoder().encode(JSON.stringify(this.st0)).buffer as ArrayBuffer);
  }
  get estado(): EstadoRarezasEdades | null {
    return this.st0;
  }
  private get st(): EstadoRarezasEdades {
    if (!this.st0) {
      this.st0 = vacio();
      this.registrar();
    }
    return this.st0;
  }
  private get rng(): Rng {
    if (!this._rng) this._rng = this.sim.stream(EDADES_RAREZAS_STREAM);
    return this._rng;
  }
  private get rngC(): Rng {
    if (!this._rngC) this._rngC = this.sim.stream(EDADES_CADENA_STREAM);
    return this._rngC;
  }
  get dif(): string {
    return exteriorOf(this.sim)?.dif.id ?? this.difId ?? "clasico";
  }
  get ritmo() {
    return ritmoRarezasEdades(this.dif);
  }
  /** Las reglas que la colonia aprendió (vista pública: otros tramos pueden leerla). */
  regla(id: string): boolean {
    return !!this.st0?.reg.includes(id);
  }
  /** Cadenas cerradas (las últimas) y vivas, para la pantalla y las pruebas. */
  cadenas(): { vivas: { d: string; n: number }[]; cerradas: { d: string; n: number; t: number }[] } {
    const g = this.st0;
    return {
      vivas: (g?.cad ?? []).map((c) => ({ d: c.d, n: c.es.length })),
      cerradas: (g?.hist ?? []).map((c) => ({ d: c.d, n: c.es.length, t: c.t })),
    };
  }

  // ------------------------------------------------------------------ personas

  private get pe(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }
  private get ctx() {
    return eventsOf(this.sim)?.ctx ?? null;
  }
  private nombre(p: number): string {
    return (this.sim.names[p] ?? "Alguien").split(" ")[0];
  }
  agenteDe(p: number): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) return a;
    return -1;
  }
  private vivo(p: number): boolean {
    if (p < 0) return false;
    const pe = this.pe;
    if (pe && pe.dead[p]) return false;
    const a = this.agenteDe(p);
    return a >= 0 && this.sim.agents.tier[a] === Tier.Detailed;
  }
  private adulto(p: number): boolean {
    const pe = this.pe;
    return !pe || pe.ageOf(p) >= ADULT_AGE;
  }
  private adultos(): number[] {
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (this.adulto(p) && !out.includes(p)) out.push(p);
    }
    return out;
  }
  /** Los adultos a `r` casillas de `i` en su nivel, del más cerca al más lejos. */
  private cerca(i: number, r: number): number[] {
    const m = this.sim.map, ag = this.sim.agents;
    if (i < 0 || i >= m.tiles.length) return [];
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    const out: [number, number][] = [];
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const q = ag.pos[a];
      if (m.zOf(q) !== z) continue;
      const dd = Math.max(Math.abs(m.xOf(q) - x), Math.abs(m.yOf(q) - y));
      const p = ag.nameId[a];
      if (dd <= r && this.adulto(p)) out.push([dd * 100_000 + p, p]);
    }
    out.sort((a, b) => a[0] - b[0]);
    return out.map((o) => o[1]);
  }
  /** Quien vive el suceso: el del hecho si está; si no, el adulto más cerca; si no, uno cualquiera. */
  private persona(e: { p: number; i: number } | null): number {
    if (e && this.vivo(e.p) && this.adulto(e.p)) return e.p;
    if (e) {
      const c = this.cerca(e.i, 12);
      if (c.length) return c[0];
    }
    const ad = this.adultos();
    return ad.length ? ad[this.rng.int(ad.length)] : -1;
  }
  private pensar(p: number, label: string, v: number, dias: number): void {
    const ctx = this.ctx;
    if (ctx && p >= 0 && this.vivo(p)) addMoodThought(ctx, p, corto(label, 40), v, dias * DAY);
  }
  private aTodos(label: string, v: number, dias: number): void {
    for (const p of this.adultos()) this.pensar(p, label, v, dias);
  }

  // ------------------------------------------------------------------ oír

  /** Lo llama el canal del contrato por cada hecho publicado. */
  oir(e: EventoEdad): void {
    const st = this.st;
    const x = corto((e.causa || HECHO_TEXTO[e.k] || e.k).trim(), 96);
    const ex: Expo = { n: st.nx++, k: e.k, t: e.tick, p: e.persona, i: e.casilla, c: e.ciudad, x, pc: (e.cadena ?? []).slice(-3).map((s) => corto(s.causa, 96)), u: [] };
    st.ex.push(ex);
    if (st.ex.length > EX_MAX) st.ex.splice(0, st.ex.length - EX_MAX);
    if (st.pri[e.k] === undefined) st.pri[e.k] = e.tick;
    this.encadenar({ k: "h", id: e.k, des: "", t: e.tick, x, p: e.persona, ci: e.ciudad });
    this.flushCierres();
  }

  // ------------------------------------------------------------------ cadenas

  private calza(paso: PasoCadena | undefined, ev: { k: string; id: string; des: string }): boolean {
    if (!paso) return false;
    if (ev.k === "h") return !!paso.h && paso.h.includes(ev.id as HechoEdad);
    return paso.s === ev.id && (!paso.des || paso.des === ev.des);
  }
  private largo(d: CadenaEdadDef): number {
    return Math.max(2, Math.min(d.pasos.length, this.ritmo.cadenaMax));
  }
  /** Busca el eslabón `m` de una cadena entre lo oído y lo visto, antes de `t` y a lo sumo `dias` antes. */
  private atras(d: CadenaEdadDef, m: number, t: number): Eslab | null {
    const st = this.st;
    const paso = d.pasos[m];
    if (paso.h) {
      for (let k = st.ex.length - 1; k >= 0; k--) {
        const e = st.ex[k];
        if (e.t <= t && t - e.t <= d.dias * DAY && paso.h.includes(e.k)) return { k: `h:${e.k}`, t: e.t, x: e.x, p: e.p };
      }
    } else {
      for (let k = st.vis.length - 1; k >= 0; k--) {
        const v = st.vis[k];
        if (v.t <= t && t - v.t <= d.dias * DAY && v.id === paso.s && (!paso.des || paso.des === v.des)) return { k: `s:${v.id}:${v.des}`, t: v.t, x: v.x, p: v.p };
      }
    }
    return null;
  }
  /** Alarga o abre las cadenas que calzan con lo que pasó; devuelve las que alargó (antes de cerrarlas). */
  private encadenar(ev: EvCadena): CadViva[] {
    const st = this.st;
    const out: CadViva[] = [];
    const es: Eslab = { k: ev.k === "h" ? `h:${ev.id}` : `s:${ev.id}:${ev.des}`, t: ev.t, x: ev.x, p: ev.p };
    for (const d of CADENAS_EDADES) {
      const viva = st.cad.find((c) => c.d === d.id && c.ci === ev.ci);
      if (viva) {
        if (ev.t - viva.t <= d.dias * DAY && this.calza(d.pasos[viva.es.length], ev)) {
          viva.es.push(es);
          viva.t = ev.t;
          out.push(viva);
          if (viva.es.length >= this.largo(d)) this.cerrar(viva);
        }
        continue;
      }
      const j = d.pasos.findIndex((p) => this.calza(p, ev));
      if (j < 0) continue;
      const lista: Eslab[] = [es];
      let t = ev.t;
      let ok = true;
      for (let m = j - 1; m >= 0; m--) {
        const a = this.atras(d, m, t);
        if (!a) {
          ok = false;
          break;
        }
        lista.unshift(a);
        t = a.t;
      }
      if (!ok) continue;
      const c: CadViva = { d: d.id, t: ev.t, es: lista, ci: ev.ci };
      st.cad.push(c);
      out.push(c);
      if (c.es.length >= this.largo(d)) this.cerrar(c);
    }
    return out;
  }
  private cerrar(c: CadViva): void {
    const st = this.st;
    st.cad = st.cad.filter((x) => x !== c);
    if (c.es.length < 2) return;
    st.hist.push(c);
    if (st.hist.length > HIST_MAX) st.hist.splice(0, st.hist.length - HIST_MAX);
    this.cierres.push(c);
  }
  private esViva(c: CadViva, e: Eslab): boolean {
    const st = this.st0;
    return !!st && (st.cad.includes(c) || st.hist.includes(c)) && c.es.includes(e);
  }
  private lineaEslabon(e: Eslab): string {
    return corto(`${fechaEdad(e.t)}: ${e.x}`, 120);
  }
  /** Las cartas que cuentan las cadenas que se cerraron (después de la carta del suceso que las cerró). */
  private flushCierres(): void {
    const sim = this.sim;
    while (this.cierres.length) {
      const c = this.cierres.shift()!;
      const d = CADENAS_EDADES.find((x) => x.id === c.d)!;
      const cl: ClE[] = c.es.map((e) => ({ t: this.lineaEslabon(e), ok: () => this.esViva(c, e) }));
      this.onCarta?.({ tick: sim.tick, id: `cadena:${d.id}`, des: "cierre", clausulas: cl, senal: false, cadena: c.es.length });
      const porque = cl.map((x) => x.t);
      const p = c.es.map((e) => e.p).find((q) => q >= 0);
      sim.addCard({
        title: corto(d.titulo, 32),
        text: corto(CADENA_TX.texto, 230),
        options: [],
        personId: p,
        gravity: "neutra",
        cause: porque.join(" "),
        porque,
        rareza: { grado: CADENA_TX.titulo, linea: `${c.es.length} eslabones, uno detrás del otro.`, sello: CADENA_TX.sello },
        source: `${PREFIJO_CRONICA_EDADES}cadena:${d.id}`,
      });
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: `${PREFIJO_CRONICA_EDADES}cadena:${d.id}`, a: p, n: c.es.length, x: corto(d.cierre, 100) });
      sim.say(corto(d.cierre, 100));
    }
  }
  /** La cadena viva que espera este suceso como paso siguiente (o la exigida por `soloCadena`). */
  private cadenaQueEspera(d: SucesoEdadDef): CadViva | null {
    const g = this.st0;
    if (!g) return null;
    for (const c of g.cad) {
      if (d.soloCadena && c.d !== d.soloCadena) continue;
      const def = CADENAS_EDADES.find((x) => x.id === c.d)!;
      const paso = def.pasos[c.es.length];
      if (paso?.s === d.id) return c;
    }
    return null;
  }

  // ------------------------------------------------------------------ la pasada del día

  run(): void {
    const g = this.st0;
    if (!g) return;
    const sim = this.sim;
    const now = sim.tick;
    for (const p of g.pend.slice()) if (!sim.cards.some((c) => c.id === p.card)) this.choose(p.card, p.au, true);
    for (const s of g.sen.slice()) if (s.t1 <= now) this.vencerSenal(s);
    if (g.ex.length && now - g.ex[0].t > 3 * YEAR) g.ex = g.ex.filter((e) => now - e.t <= 3 * YEAR);
    for (const c of g.cad.slice()) {
      const d = CADENAS_EDADES.find((x) => x.id === c.d)!;
      if (now - c.t > d.dias * DAY) this.cerrar(c);
    }
    this.flushCierres();
    if (sim.agents.alive === 0) return;
    for (const d of SUCESOS_EDADES) {
      if (!this.separados()) break;
      this.probar(d);
    }
    this.flushCierres();
  }

  private separados(): boolean {
    if (this.siempre) return true;
    return this.sim.tick - this.st.ult >= this.ritmo.separacionDias * DAY;
  }
  private reciente(d: SucesoEdadDef): boolean {
    const v = this.st.vis;
    for (let k = v.length - 1; k >= 0; k--) if (v[k].id === d.id) return this.sim.tick - v[k].t < d.anios * YEAR;
    return false;
  }

  /** Arma la pieza de un suceso si su causa está (sin tirar). */
  pieza(d: SucesoEdadDef, dado?: { e: Expo | null; v: Visto | null; desde: number }): Pieza | null {
    const st = this.st;
    const now = this.sim.tick;
    // Después de un aviso, la ventana se cuenta desde el aviso (la causa ya estaba dicha).
    const ven = d.ventanaDias * DAY + (dado ? now - dado.desde : 0);
    let e: Expo | null = null;
    let v: Visto | null = null;
    if (dado) {
      e = dado.e;
      v = dado.v;
    } else if (d.hecho.length) {
      for (let k = st.ex.length - 1; k >= 0; k--) {
        const x = st.ex[k];
        if (x.t <= now && now - x.t <= ven && d.hecho.includes(x.k) && !x.u.includes(d.id)) {
          e = x;
          break;
        }
      }
      if (!e) return null;
    }
    if (d.tras && !dado) {
      for (let k = st.vis.length - 1; k >= 0; k--) {
        const x = st.vis[k];
        if (x.id === d.tras && now - x.t >= (d.trasDias ?? 0) * DAY && now - x.t <= ven && !x.u.includes(d.id)) {
          v = x;
          break;
        }
      }
      if (!v) return null;
    }
    const busca = (k: HechoEdad) => {
      for (let j = st.ex.length - 1; j >= 0; j--) if (st.ex[j].k === k && st.ex[j].t <= now && now - st.ex[j].t <= ven && st.ex[j] !== e) return st.ex[j];
      return null;
    };
    const con: Expo[] = [];
    for (const k of d.con ?? []) {
      const x = busca(k);
      if (!x) return null;
      con.push(x);
    }
    const quizas: Expo[] = [];
    for (const k of d.quizas ?? []) {
      const x = busca(k);
      if (x) quizas.push(x);
    }
    if (d.soloCadena && !this.cadenaQueEspera(d)) return null;
    const base = e ?? v!;
    const pz: Pieza = { d, e, v, con, quizas, cl: [], p: -1, q: -1, c: -1 };
    const viva = (x: Expo) => () => this.expoViva(x);
    if (e) {
      pz.cl.push({ t: corto(`${fechaEdad(e.t)}: ${e.x}`, 120), ok: viva(e) });
      for (const s of e.pc) pz.cl.unshift({ t: s, ok: viva(e) });
    }
    if (v) pz.cl.push({ t: corto(`${fechaEdad(v.t)}: ${v.x}`, 120), ok: () => this.st.vis.includes(v!) });
    for (const x of con) pz.cl.push({ t: corto(`${fechaEdad(x.t)}: ${x.x}`, 120), ok: viva(x) });
    if (!this.cond(pz)) return null;
    if (pz.p < 0) pz.p = this.persona(base.p >= 0 || base.i >= 0 ? { p: base.p, i: base.i } : null);
    return pz;
  }
  private expoViva(x: Expo): boolean {
    return !!this.st0 && this.st0.ex.includes(x) && x.t <= this.sim.tick;
  }

  /** Las condiciones del núcleo, con su cláusula verdadera. */
  private cond(pz: Pieza): boolean {
    const sim = this.sim;
    const now = sim.tick;
    switch (pz.d.cond) {
      case undefined:
        return true;
      case "invierno": {
        if (dateOf(now).season !== 3) return false;
        const t0 = now;
        pz.cl.push({ t: "Es invierno.", ok: () => dateOf(t0).season === 3 });
        return true;
      }
      case "clan": {
        const w = worldOf(sim);
        if (!w) return false;
        const clan = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0];
        if (!clan) return false;
        pz.c = clan.id;
        pz.cl.push({ t: corto(`${clan.name} es el pueblo más cercano, río abajo de nosotros en el mapa.`, 120), ok: () => !w.gone[clan.id] });
        return true;
      }
      case "iman": {
        const n = sim.mined[Mat.PiedraIman] ?? 0;
        if (n <= 0) return false;
        pz.cl.push({ t: `Se cavó piedra imán (${n} casillas).`, ok: () => (sim.mined[Mat.PiedraIman] ?? 0) >= n });
        return true;
      }
      case "gente": {
        const n = this.adultos().length;
        if (n < 3) return false;
        pz.cl.push({ t: `Hay ${n} adultos en el consejo.`, ok: () => n >= 3 });
        return true;
      }
      case "herrero_visita": {
        const w = worldOf(sim);
        const pe = this.pe;
        if (!w || !pe) return false;
        const vis = w.visitors.find((x) => !w.gone[x.c]);
        if (!vis) return false;
        let best = -1, lv = 5;
        const cand = pz.e && this.vivo(pz.e.p) ? [pz.e.p, ...this.adultos()] : this.adultos();
        for (const p of cand) {
          const s = pe.skillLevel(p, SKILL_ARTESANIA);
          if (s > lv) (lv = s), (best = p);
        }
        if (best < 0) return false;
        pz.p = best;
        pz.c = vis.c;
        const clan = w.world.clans[vis.c].name;
        const p = best;
        pz.cl.push({ t: corto(`${this.nombre(p)} trabaja el metal con mano hábil (artesanía ${lv}).`, 120), ok: () => pe.skillLevel(p, SKILL_ARTESANIA) >= lv });
        pz.cl.push({ t: corto(`Hay visitantes de ${clan} en la colonia.`, 120), ok: () => w.visitors.includes(vis) });
        return true;
      }
      case "desaparecido": {
        const pe = this.pe;
        if (!pe) return false;
        const vieja = Math.min(this.st.pri["veta_gris:abierta"] ?? now, this.st.pri["mina:acuifero"] ?? now);
        if (now - vieja < YEAR) return false;
        const causas = ["un accidente", "causas desconocidas"];
        let muerto = -1;
        for (let p = 0; p < pe.count; p++) {
          if (!pe.dead[p] || pe.deathTick[p] <= 0 || now - pe.deathTick[p] < 10 * YEAR) continue;
          if (!causas.includes(DEATH_CAUSES[pe.deathCause[p]] ?? "")) continue;
          if (muerto < 0 || pe.deathTick[p] < pe.deathTick[muerto]) muerto = p;
        }
        if (muerto < 0 || this.st.vis.some((x) => x.id === pz.d.id && x.p === muerto)) return false;
        const m = muerto;
        const anios = Math.floor((now - pe.deathTick[m]) / YEAR);
        pz.p = m;
        pz.cl.push({ t: corto(`La mina se abrió hace ${Math.floor((now - vieja) / YEAR)} años y su agua lleva cobre.`, 120), ok: () => now - vieja >= YEAR });
        pz.cl.push({ t: corto(`${this.nombre(m)} murió hace ${anios} años por ${DEATH_CAUSES[pe.deathCause[m]]} y no se lo encontró.`, 120), ok: () => !!pe.dead[m] });
        let q = -1, op = 19;
        for (const r of this.adultos()) {
          const o = pe.isKin(r, m) ? 100 : pe.opinion(r, m);
          if (o > op) (op = o), (q = r);
        }
        pz.q = q;
        return true;
      }
    }
    return false;
  }

  private tirar(d: SucesoEdadDef, viva: CadViva | null): boolean {
    if (this.siempre) return true;
    const r = this.ritmo;
    let p = Math.floor((r.porMil * d.peso) / 100);
    if (viva) p = Math.floor((p * r.cadenaPct) / 100);
    if (d.regla && this.regla(d.regla)) p >>= 1;
    if (r.dado) p = Math.floor((p * (r.dado[0] + this.rngC.int(r.dado[1] - r.dado[0] + 1))) / 100);
    return this.rng.int(1000) < Math.min(1000, p);
  }

  private avisoDias(d: SucesoEdadDef): number {
    if (d.invisible) return Math.max(1, this.ritmo.avisoInvisibleDias);
    if (d.id === "montana_rugio") return edadesDe(this.dif).minaCrujeDias;
    if (d.peligro !== "ninguno") return this.ritmo.avisoDias;
    return 0;
  }

  private probar(d: SucesoEdadDef): void {
    const st = this.st;
    if (this.reciente(d) || st.sen.some((s) => s.id === d.id)) return;
    const pz = this.pieza(d);
    if (!pz) return;
    const viva = this.cadenaQueEspera(d);
    if (!this.tirar(d, viva)) return;
    if (pz.e) pz.e.u.push(d.id);
    if (pz.v) pz.v.u.push(d.id);
    st.ult = this.sim.tick;
    const dias = this.avisoDias(d);
    if (dias > 0 && AVISO_EDADES[d.id]) this.avisar(pz, dias);
    else this.desenlace(pz, -1);
  }

  // ------------------------------------------------------------------ aviso

  private avisar(pz: Pieza, dias: number): void {
    const sim = this.sim;
    const d = pz.d;
    const a = AVISO_EDADES[d.id];
    const cl = pz.cl.slice();
    cl.push({ t: `Si nadie lo arregla, puede pasar en ${dias} días.`, ok: () => true });
    this.onCarta?.({ tick: sim.tick, id: d.id, des: "aviso", clausulas: cl, senal: true, cadena: 0 });
    const ops = d.id === "montana_rugio" ? OPCIONES_EDADES.montana_rugio.op : [];
    const porque = cl.map((c) => c.t);
    const card = sim.addCard({
      title: corto(a.titulo, 32),
      text: corto(a.texto, 230),
      options: ops.map((o) => corto(o, 40)),
      personId: pz.p >= 0 ? pz.p : undefined,
      gravity: "mala",
      cause: porque.join(" "),
      porque,
      rareza: { grado: GRADOS[d.grado].nombre, linea: d.linea, senal: true },
      source: `${PREFIJO_CRONICA_EDADES}${d.id}`,
      lugar: pz.e && pz.e.i >= 0 ? pz.e.i : undefined,
      auto: ops.length ? 0 : undefined,
    });
    this.st.sen.push({ id: d.id, card, t0: sim.tick, t1: sim.tick + dias * DAY, ex: pz.e?.n ?? -1, vn: pz.v?.n ?? -1, dec: -1 });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: `${PREFIJO_CRONICA_EDADES}${d.id}:aviso`, a: pz.p >= 0 ? pz.p : undefined, x: corto(a.titulo + ".", 100) });
  }

  private vencerSenal(s: Senal): void {
    const st = this.st;
    st.sen = st.sen.filter((x) => x !== s);
    this.sim.cards = this.sim.cards.filter((c) => c.id !== s.card || c.options.length > 0);
    const d = SUCESO_EDAD_DE.get(s.id);
    if (!d) return;
    const e = st.ex.find((x) => x.n === s.ex) ?? null;
    if (d.hecho.length && !e) return; // la causa se olvidó: no pasa
    // Se rearma la pieza con la causa de entonces (las cláusulas siguen verdaderas).
    const vv = st.vis.find((x) => x.n === s.vn) ?? null;
    if (d.tras && !vv) return;
    const pz = this.pieza(d, { e, v: vv, desde: s.t0 });
    if (!pz) return;
    const t0 = s.t0;
    pz.cl.push({ t: corto(`Hubo aviso el ${fechaEdad(t0)}.`, 120), ok: () => t0 < this.sim.tick });
    this.desenlace(pz, s.dec);
  }

  // ------------------------------------------------------------------ daño

  private nivelDano(d: SucesoEdadDef, avisado: boolean): DanoEdad {
    if (this.dif === "calmo" || avisado) return "leve";
    const E = edadesDe(this.dif);
    if (d.id === "colada_salto") return E.coladaDano;
    if (d.id === "carro_solo") return E.carroDano;
    if (d.peligro === "derrumbe") return E.hondoMata ? "muerte" : "grave";
    return this.ritmo.dano;
  }
  /** Hiere (o mata, en desquiciado) a `p`; devuelve la cláusula verdadera de lo que le pasó. */
  private danar(p: number, nivel: DanoEdad, origen: string): { cl: ClE; mato: boolean } {
    const ctx = this.ctx;
    const n = this.nombre(p);
    if (!ctx) return { cl: { t: `${n} estaba ahí.`, ok: () => true }, mato: false };
    if (nivel === "muerte" && !ctx.safetyNet && this.rngC.int(100) < this.ritmo.mataPct) {
      const a = this.agenteDe(p);
      if (a >= 0 && ctx.hooks.kill) {
        ctx.hooks.kill(a, "un accidente", origen);
        return { cl: { t: corto(`${n} murió en el acto.`, 120), ok: () => !this.vivo(p) }, mato: true };
      }
    }
    const grave = nivel !== "leve";
    injure(ctx, p, grave, origen);
    return { cl: { t: corto(grave ? `${n} quedó con una herida grave.` : `${n} quedó con una herida leve.`, 120), ok: () => ctx.injured(p) || !this.vivo(p) }, mato: false };
  }

  // ------------------------------------------------------------------ el desenlace

  private desenlace(pz: Pieza, dec: number): void {
    const sim = this.sim;
    const d = pz.d;
    const p = pz.p;
    const v: Record<string, string> = { p: p >= 0 ? this.nombre(p) : "alguien", q: pz.q >= 0 ? this.nombre(pz.q) : "", c: "" };
    if (pz.c >= 0) v.c = worldOf(sim)?.world.clans[pz.c]?.name ?? "otro pueblo";
    let des = Object.keys(TX_EDADES[d.id])[0];
    let grav: "buena" | "mala" | "neutra" = "neutra";
    let dano: DanoEdad | undefined;
    let mato = false;
    const herir = (q: number, avisado = false) => {
      dano = this.nivelDano(d, avisado);
      const r = this.danar(q, dano, `${d.nombre.toLowerCase()}`);
      pz.cl.push(r.cl);
      mato ||= r.mato;
      grav = "mala";
    };
    const victima = () => {
      if (pz.e && this.vivo(pz.e.p) && this.adulto(pz.e.p)) return pz.e.p;
      const c = pz.e ? this.cerca(pz.e.i, 6) : [];
      return c.length ? c[0] : -1;
    };
    switch (d.id) {
      case "carbonera_abierta": {
        if (pz.quizas.length) {
          des = "bosque";
          const b = pz.quizas[0];
          pz.cl.push({ t: corto(`${fechaEdad(b.t)}: ${b.x}`, 120), ok: () => this.expoViva(b) });
          this.aTodos("El bosque ardió", -3, 6);
          grav = "mala";
        } else if (pz.e && this.vivo(pz.e.p)) {
          des = "tapada";
          const q = pz.e.p;
          pz.cl.push({ t: corto(`${this.nombre(q)}, la carbonera, estaba cerca y volvió.`, 120), ok: () => this.vivo(q) });
          this.pensar(q, "Tapé la carbonera a tiempo", 5, 8);
          grav = "buena";
        } else des = "ardio";
        break;
      }
      case "horno_frio":
        this.aTodos("Sin metal nuevo", -2, 10);
        grav = "mala";
        break;
      case "carro_solo":
      case "martillo_no_paraba": {
        const q = victima();
        if (q >= 0) {
          des = "herido";
          pz.p = q;
          v.p = this.nombre(q);
          herir(q);
        } else des = d.id === "carro_solo" ? "muro" : "yunque";
        break;
      }
      case "colada_salto": {
        const q = victima() >= 0 ? victima() : p;
        if (q >= 0) {
          pz.p = q;
          v.p = this.nombre(q);
          // El aprendiz: el humo blanco había enfermado a otro.
          const hb = [...this.st.vis].reverse().find((x) => x.id === "humo_blanco" && x.p >= 0 && x.p !== q);
          if (hb) pz.cl.push({ t: corto(`Coló ${this.nombre(q)}: ${this.nombre(hb.p)}, que sabía, estaba enfermo del humo.`, 120), ok: () => this.st.vis.includes(hb) });
          herir(q);
        }
        break;
      }
      case "humo_blanco": {
        if (p >= 0) {
          const enf = enfermarDe(sim, p, "tos", "el humo blanco de la veta gris");
          if (!enf) this.pensar(p, "El humo blanco en el pecho", -5, 20);
          pz.cl.push({ t: corto(`${this.nombre(p)} es quien funde.`, 120), ok: () => p >= 0 });
        }
        grav = "mala";
        break;
      }
      case "fuego_guardo":
        this.aTodos("Lo crudo quedó cocido", 3, 6);
        grav = "buena";
        break;
      case "lingote_rio":
        sim.stock.ore += 3;
        this.aTodos("El río trajo metal", 2, 4);
        grav = "buena";
        break;
      case "esponja_canto":
        this.pensar(p, "La aguja se movió sola", 4, 8);
        grav = "buena";
        break;
      case "polvo_blanco": {
        const q = victima();
        if (q >= 0) {
          des = "llamarada";
          pz.p = q;
          v.p = this.nombre(q);
          herir(q);
        } else des = "nadie";
        break;
      }
      case "molino_corrio": {
        if (this.dif === "calmo" && edadesDe(this.dif).velasSolas) {
          des = "velas";
          grav = "buena";
          break;
        }
        const c = pz.e ? this.cerca(pz.e.i, 8) : [];
        if (c.length >= 2) {
          des = "salvado";
          pz.p = c[0];
          v.p = this.nombre(c[0]);
          pz.cl.push({ t: corto(`${c.length} estaban cerca con baldes.`, 120), ok: () => true });
        } else if (c.length === 1) {
          des = "quemado";
          pz.p = c[0];
          v.p = this.nombre(c[0]);
          herir(c[0]);
        } else des = "salvado";
        break;
      }
      case "molino_estallo":
      case "montana_rugio": {
        const c = pz.e ? this.cerca(pz.e.i, 5).slice(0, 3) : [];
        if (d.id === "montana_rugio" && dec >= 0) {
          const t = OPCIONES_EDADES.montana_rugio.cronica[dec];
          pz.cl.push({ t: corto(`Al crujir, se eligió: «${OPCIONES_EDADES.montana_rugio.op[dec]}». ${t}`, 120), ok: () => true });
        }
        if (c.length) {
          des = d.id === "montana_rugio" ? "abajo" : "estallo";
          pz.p = c[0];
          v.p = this.nombre(c[0]);
          for (const q of c) herir(q, d.id === "montana_rugio" && dec === 0);
        } else des = d.id === "montana_rugio" ? "vacia" : "vacio";
        if (d.id === "montana_rugio") this.aTodos("La montaña se cerró", -3, 10);
        break;
      }
      case "minero_agua_verde": {
        des = pz.q >= 0 ? "reconocido" : "nadie";
        if (pz.q >= 0) {
          const q = pz.q;
          const pe = this.pe!;
          const m = p;
          pz.cl.push({ t: corto(`${this.nombre(q)} lo quería y sigue vivo.`, 120), ok: () => this.vivo(q) && (pe.isKin(q, m) || pe.opinion(q, m) > 19) });
          this.pensar(q, "Volví a ver su cara", 3, 20);
        }
        grav = "neutra";
        break;
      }
      case "campana_rajada": {
        const pe = this.pe;
        const t = pe ? pe.value[p * NUM_VALUES + V.tradicion] : 0;
        des = t > 0 ? "presagio" : "arreglo";
        const q = p;
        if (pe && q >= 0) pz.cl.push({ t: corto(t > 0 ? `${this.nombre(q)} cree en las señales.` : `${this.nombre(q)} no cree en señales.`, 120), ok: () => (pe.value[q * NUM_VALUES + V.tradicion] > 0) === t > 0 });
        if (des === "presagio") this.aTodos("La campana rajada", -2, 6);
        else this.pensar(p, "La refundiré", 2, 6);
        break;
      }
      case "lo_que_sube":
        this.aTodos("Algo subió de abajo", -4, 10);
        grav = "mala";
        break;
      case "ruido_hondo":
        this.aTodos("Golpes desde abajo", -2, 6);
        break;
    }
    const tx = TX_EDADES[d.id][des];
    const linea = corto(fill(tx.cronica, v), 100);
    const rec: Visto = { n: this.st.nx++, id: d.id, des, t: sim.tick, p: pz.p, i: pz.e?.i ?? pz.v?.i ?? -1, c: pz.c, x: linea, u: [] };
    // Cadena: lo que viene de antes va primero en el "¿Por qué?".
    const ci = pz.e?.c ?? pz.v?.c ?? 0;
    const antes = this.cadenaQueEspera(d);
    const largas = this.encadenar({ k: "s", id: d.id, des, t: sim.tick, x: linea, p: pz.p, ci });
    let ncad = 0;
    const cadCl: ClE[] = [];
    const usadas = new Set(pz.cl.map((c) => c.t));
    const c0 = largas.find((c) => c === antes) ?? largas[0];
    if (c0) {
      ncad = c0.es.length;
      for (const e of c0.es.slice(0, -1)) {
        const t = this.lineaEslabon(e);
        if (!usadas.has(t)) cadCl.push({ t, ok: () => this.esViva(c0, e) });
      }
    }
    const cl = [...cadCl, ...pz.cl];
    this.st.vis.push(rec);
    if (this.st.vis.length > VIS_MAX) this.st.vis.splice(0, this.st.vis.length - VIS_MAX);
    this.onCarta?.({ tick: sim.tick, id: d.id, des, clausulas: cl, senal: false, dano, mato, cadena: ncad });
    const ops = OPCIONES_EDADES[d.id] && d.id !== "montana_rugio" ? OPCIONES_EDADES[d.id].op : [];
    const porque = cl.map((c) => c.t);
    const card = sim.addCard({
      title: corto(fill(tx.titulo, v), 32),
      text: corto(fill(tx.texto, v), 230),
      options: ops.map((o) => corto(o, 40)),
      personId: pz.p >= 0 ? pz.p : undefined,
      gravity: grav,
      cause: porque.join(" "),
      porque,
      rareza: { grado: GRADOS[d.grado].nombre, linea: d.linea, ...(cadCl.length ? { sello: CADENA_TX.sello } : {}), ...(grav === "mala" ? { suerte: "mala" as const } : grav === "buena" ? { suerte: "buena" as const } : {}) },
      source: `${PREFIJO_CRONICA_EDADES}${d.id}`,
      lugar: pz.e && pz.e.i >= 0 ? pz.e.i : undefined,
      auto: ops.length ? 0 : undefined,
    });
    if (ops.length) this.st.pend.push({ card, id: d.id, des, p: pz.p, c: pz.c, au: 0 });
    const imp = d.grado === "rarisimo" ? 3 : 2;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: imp, s: `${PREFIJO_CRONICA_EDADES}${d.id}:${des}`, a: pz.p >= 0 ? pz.p : undefined, b: pz.q >= 0 ? pz.q : undefined, x: linea });
    if (!ops.length) sim.say(linea);
    this.ctx?.lore?.rareStory?.({ e: `${PREFIJO_CRONICA_EDADES}${d.id}`, x: linea, ti: d.nombre, tono: d.tono, i: imp, p: pz.p >= 0 ? [pz.p] : [], my: d.mito });
    if (d.regla && !this.st.reg.includes(d.regla) && !(d.id === "molino_corrio" && des === "velas")) {
      this.st.reg.push(d.regla);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: `${PREFIJO_CRONICA_EDADES}regla:${d.regla}`, x: corto(cap(REGLAS_EDADES[d.regla]) + ".", 100) });
    }
  }

  // ------------------------------------------------------------------ decidir

  choose(card: number, option: number, solo = false): void {
    const g = this.st0;
    if (!g) return;
    const s = g.sen.find((x) => x.card === card);
    if (s) {
      s.dec = option === 1 ? 1 : 0;
      const op = OPCIONES_EDADES.montana_rugio;
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, s: `${PREFIJO_CRONICA_EDADES}montana_rugio:dec`, x: corto(op.cronica[s.dec], 100) });
      this.sim.cards = this.sim.cards.filter((c) => c.id !== card);
      return;
    }
    const p = g.pend.find((x) => x.card === card);
    if (!p) return;
    g.pend = g.pend.filter((x) => x !== p);
    if (!solo) this.sim.cards = this.sim.cards.filter((c) => c.id !== card);
    const o = option === 1 ? 1 : 0;
    const w = worldOf(this.sim);
    const v = { p: p.p >= 0 ? this.nombre(p.p) : "alguien", c: p.c >= 0 ? (w?.world.clans[p.c]?.name ?? "otro pueblo") : "" };
    let linea = fill(OPCIONES_EDADES[p.id].cronica[o], v);
    switch (p.id) {
      case "agua_verde":
        if (o === 0) this.aTodos("Sin el pozo de siempre", -1, 6);
        else this.sim.stock.stone = Math.max(0, this.sim.stock.stone - 10);
        break;
      case "rueda_rio":
        if (w && p.c >= 0) {
          if (o === 1) {
            w.relate(p.c, 8);
            linea = fill(RUEDA_DESPUES.regalo, v);
          } else if (w.relation[p.c] >= 0) {
            w.relate(p.c, 5);
            linea = fill(RUEDA_DESPUES.devuelta, v);
          } else {
            w.relate(p.c, -5);
            linea = fill(RUEDA_DESPUES.negada, v);
            this.aTodos("No nos devolvieron la rueda", -2, 6);
          }
        }
        break;
      case "herradura_forastero":
        if (w && p.c >= 0) w.relate(p.c, o === 0 ? 10 : -3);
        if (o === 0) this.pensar(p.p, "Enseñé a forjar a un forastero", 3, 8);
        break;
      case "pleito_errata":
        this.pensar(p.p, o === 0 ? "Me multaron por la errata" : "Me perdonaron la errata", o === 0 ? -4 : 3, 10);
        break;
    }
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: `${PREFIJO_CRONICA_EDADES}${p.id}:${p.des}:${o}`, a: p.p >= 0 ? p.p : undefined, x: corto(linea, 100) });
    this.sim.say(corto(linea, 100));
  }

  // ------------------------------------------------------------------ demo (solo `?demo=rarezas` → demoRareza("edades"))

  /** Publica a mano la cadena de la carbonera y deja salir sus sucesos ya (la pantalla ve las cartas de verdad). */
  demo(publicar: (e: EventoEdad) => void): void {
    const sim = this.sim;
    const a = sim.agents.count ? 0 : -1;
    const p = a >= 0 ? sim.agents.nameId[a] : -1;
    const i = a >= 0 ? sim.agents.pos[a] : 0;
    const t = sim.tick;
    publicar({ k: "bosque:raleado", tick: t, persona: -1, casilla: i, ciudad: 0, causa: "se talaron 14 árboles del bosque de la leña dormida" });
    publicar({ k: "carbonera:sin_cuidar", tick: t, persona: p, casilla: i, ciudad: 0, causa: `${this.nombre(p)} fue a la fiesta y la carbonera quedó sin cuidar` });
    publicar({ k: "carbonera:ardio", tick: t, persona: p, casilla: i, ciudad: 0, causa: "la carbonera llevaba 14 horas sin cuidar y ardió" });
    this.siempre = true;
    try {
      this.probar(SUCESO_EDAD_DE.get("carbonera_abierta")!);
      this.flushCierres();
    } finally {
      this.siempre = false;
    }
  }
}

const modules = new WeakMap<Sim, RarezasEdades>();

/** Los sucesos raros de las eras de una simulación (undefined si no se instalaron). */
export function rarezasEdadesOf(sim: Sim): RarezasEdades | undefined {
  return modules.get(sim);
}

/**
 * Lo instala registerSystems al final de todo (después de los tramos 10a a 10g, que publican). Solo se anota como
 * oyente del canal y pone su sistema del día; su bloque nace con el primer hecho oído.
 */
export function installRarezasEdades(sim: Sim, dificultad?: string): RarezasEdades {
  let st: EstadoRarezasEdades | undefined;
  const blob = sim.restoreBlobs?.[EDADES_RAREZAS_BLOB];
  if (blob) {
    try {
      const j = JSON.parse(new TextDecoder().decode(blob)) as EstadoRarezasEdades;
      if (j && j.f === EDADES_FORMAT) st = j;
    } catch {
      st = undefined; // bloque dañado: empieza de cero (la partida carga igual)
    }
    delete sim.restoreBlobs![EDADES_RAREZAS_BLOB];
  }
  const mod = new RarezasEdades(sim, dificultad, st);
  modules.set(sim, mod);
  oirEdades(sim, (e) => mod.oir(e));
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "edades-rarezas", period: TICKS_PER_DAY, offset: OFFSET, run: () => mod.run() });
  return mod;
}
