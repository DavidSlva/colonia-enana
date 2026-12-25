/**
 * Fase 11, tramo 11i: SUCESOS RAROS Y CADENAS DE LAS ERAS 7 A 9 (docs/diseno.md, "Fase 11: tramos paralelos y sus
 * contratos": "Sucesos raros de la era" de cada ficha, "Cadenas con causa de las eras 7 a 9 (11i)", "La dificultad" y la
 * "Ficha 11i"; decisión "Fase 11, tramo 11i" en docs/decisiones.md; catálogo, cadenas, ritmo y textos en
 * src/content/rarezas-industria.ts). Sigue el patrón de src/core/edades/rarezas.ts (10h).
 *
 *  - SOLO OYE `oirIndustria`: los tramos 11a a 11g publican lo que pasa (la señal que se ve: el chorro de la caldera,
 *    el velo gris, la cuenca turbia, el barrio a oscuras, la puerta con su luz roja) y aquí queda como EXPOSICIÓN con su
 *    causa en las palabras de quien lo publicó. No importa a ningún tramo; del núcleo lee solo lo público (personas, el
 *    mundo, el calendario).
 *  - SUCESOS: mientras un hecho está en su ventana se tira por día el ritmo de la dificultad (por mil por día con la
 *    causa cumplida); sin el hecho (o el suceso de antes, `tras`) no puede pasar. Lo que el suceso afirma y no se mide
 *    desde aquí tiene que estar en la causa publicada (`dice`). Cada carta lleva su "¿Por qué?" con una cláusula por
 *    eslabón, todas verdaderas al salir (las pruebas las vuelven a evaluar con `onCarta`).
 *  - CADENAS: las seis de la ficha. Lo que calza con el paso siguiente de una cadena viva la alarga (lo del medio que
 *    llegó antes se busca hacia atrás dentro de sus días); mientras una cadena espera un suceso, ese suceso tira más
 *    (`cadenaPct`). Al llegar a su largo o a `cadenaMax` se cierra con su capítulo `ind:cadena:*` y una carta.
 *  - DAÑO: un hecho que ya hirió en su tramo (la caldera que revienta) no vuelve a herir aquí. En calmo un peligro a la
 *    vista trae carta de aviso antes; lo invisible (el calor de lo hondo) avisa siempre. Calmo nunca mata;
 *    clásico hiere grave (la muerte, si llega, va por la fiebre); desquiciado puede matar con la cadena contada después.
 *
 * Determinismo: azar solo de "industria-rarezas" (qué suceso toca, a quién) e "industria-cadena" (el dado del
 * desquiciado y si mata), pedidos la primera vez que hacen falta. El bloque "industria-rarezas" (JSON, FORMAT 1) nace con
 * el primer hecho oído: una partida en la que nadie publica no lo tiene, no crea flujos y su `stateHash` no cambia.
 * Costo: un sistema por día que sale al instante sin hechos; con ellos, una pasada por 21 sucesos sobre ≤ 128 hechos.
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_YEAR, SEASONS, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import type { Rng } from "../rng";
import { People } from "../people";
import { ADULT_AGE } from "../people/life";
import { worldOf } from "../world";
import { exteriorOf } from "../exterior";
import { eventsOf } from "../events";
import { addMoodThought, injure } from "../events/effects";
import { GRADOS } from "../../content/rarezas";
import {
  SUCESOS_INDUSTRIA, SUCESO_INDUSTRIA_DE, CADENAS_INDUSTRIA, HECHO_TEXTO_INDUSTRIA, TX_INDUSTRIA, AVISO_INDUSTRIA,
  OPCIONES_INDUSTRIA, REGLAS_INDUSTRIA, CADENA_TX_INDUSTRIA, ritmoRarezasIndustria,
  type SucesoIndustriaDef, type CadenaIndustriaDef, type DanoIndustria, type PasoCadenaIndustria,
} from "../../content/rarezas-industria";
import {
  INDUSTRIA_RAREZAS_BLOB, INDUSTRIA_RAREZAS_STREAM, INDUSTRIA_CADENA_STREAM, INDUSTRIA_FORMAT, PREFIJO_CRONICA_INDUSTRIA,
  oirIndustria, type EventoIndustria, type HechoIndustria,
} from "./api";

const DAY = TICKS_PER_DAY;
const YEAR = TICKS_PER_YEAR;
const OFFSET = 743;
const EX_MAX = 128;
const VIS_MAX = 200;
const HIST_MAX = 16;
/** Hechos de las ciudades selladas (la primera vez que se oye uno, el barrio ya estaba sellado). */
const HECHOS_SELLADO: readonly HechoIndustria[] = ["aire:bajo", "aire:falta", "agua_cerrada:baja", "tanque:enfermo"];
const corto = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");
/** La fecha corta de un eslabón ("Año 2, otoño 3"). */
export function fechaIndustria(t: number): string {
  const d = dateOf(Math.max(0, t));
  return `Año ${d.year}, ${SEASONS[d.season]} ${d.day}`;
}

/** Una cláusula del "¿Por qué?" con su prueba contra el estado. */
export interface ClI {
  t: string;
  ok: () => boolean;
}
/** Lo que el módulo deja a las pruebas en cada carta (no se guarda). */
export interface RegistroIndustria {
  tick: number;
  id: string;
  des: string;
  clausulas: ClI[];
  /** Carta de aviso o señal antes (todavía no pasó nada). */
  senal: boolean;
  dano?: DanoIndustria;
  mato?: boolean;
  /** Eslabones de la cadena que cita (0 si no viene de una). */
  cadena: number;
}

interface Expo { n: number; k: HechoIndustria; t: number; p: number; i: number; c: number; x: string; pc: string[]; u: string[] }
interface Visto { n: number; id: string; des: string; t: number; p: number; i: number; c: number; x: string; u: string[] }
interface Senal { id: string; card: number; t0: number; t1: number; ex: number; vn: number }
interface Pend { card: number; id: string; des: string; p: number; c: number }
interface Eslab { k: string; t: number; x: string; p: number }
interface CadViva { d: string; t: number; es: Eslab[]; ci: number }
export interface EstadoRarezasIndustria {
  f: number;
  nx: number;
  ex: Expo[];
  /** Primera vez que se oyó cada hecho (desde cuándo hay telégrafo, fábrica, barrio sellado). */
  pri: Record<string, number>;
  vis: Visto[];
  sen: Senal[];
  pend: Pend[];
  cad: CadViva[];
  hist: CadViva[];
  ult: number;
  reg: string[];
}

function vacio(): EstadoRarezasIndustria {
  return { f: INDUSTRIA_FORMAT, nx: 1, ex: [], pri: {}, vis: [], sen: [], pend: [], cad: [], hist: [], ult: -1_000_000_000, reg: [] };
}

interface Pieza {
  d: SucesoIndustriaDef;
  e: Expo | null;
  v: Visto | null;
  con: Expo[];
  quizas: Expo[];
  cl: ClI[];
  p: number;
  q: number;
  c: number;
}

interface EvCadena { k: string; id: string; des: string; t: number; x: string; p: number; ci: number }

export class RarezasIndustria {
  onCarta: ((r: RegistroIndustria) => void) | null = null;
  /** Pruebas: toda tirada sale y no hace falta esperar entre dos sucesos. */
  siempre = false;
  private st0: EstadoRarezasIndustria | null = null;
  private registrado = false;
  private _rng: Rng | null = null;
  private _rngC: Rng | null = null;
  private cierres: CadViva[] = [];

  constructor(
    readonly sim: Sim,
    readonly difId: string | undefined,
    st?: EstadoRarezasIndustria,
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
    this.sim.saveHooks.set(INDUSTRIA_RAREZAS_BLOB, () => new TextEncoder().encode(JSON.stringify(this.st0)).buffer as ArrayBuffer);
  }
  get estado(): EstadoRarezasIndustria | null {
    return this.st0;
  }
  private get st(): EstadoRarezasIndustria {
    if (!this.st0) {
      this.st0 = vacio();
      this.registrar();
    }
    return this.st0;
  }
  private get rng(): Rng {
    if (!this._rng) this._rng = this.sim.stream(INDUSTRIA_RAREZAS_STREAM);
    return this._rng;
  }
  private get rngC(): Rng {
    if (!this._rngC) this._rngC = this.sim.stream(INDUSTRIA_CADENA_STREAM);
    return this._rngC;
  }
  get dif(): string {
    return exteriorOf(this.sim)?.dif.id ?? this.difId ?? "clasico";
  }
  get ritmo() {
    return ritmoRarezasIndustria(this.dif);
  }
  /** Las reglas que la colonia aprendió (vista pública: 11a puede leer "fogonero", 11g "puerta"…). */
  regla(id: string): boolean {
    return !!this.st0?.reg.includes(id);
  }
  /** Cadenas vivas y cerradas (las últimas), para la pantalla y las pruebas. */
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
  private vivos(adultos: boolean): number[] {
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (this.adulto(p) === adultos && !out.includes(p)) out.push(p);
    }
    return out;
  }
  private adultos(): number[] {
    return this.vivos(true);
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
  oir(e: EventoIndustria): void {
    const st = this.st;
    const x = corto((e.causa || HECHO_TEXTO_INDUSTRIA[e.k] || e.k).trim(), 96);
    const ex: Expo = { n: st.nx++, k: e.k, t: e.tick, p: e.persona, i: e.casilla, c: e.ciudad, x, pc: (e.cadena ?? []).slice(-3).map((s) => corto(s.causa, 96)), u: [] };
    st.ex.push(ex);
    if (st.ex.length > EX_MAX) st.ex.splice(0, st.ex.length - EX_MAX);
    if (st.pri[e.k] === undefined) st.pri[e.k] = e.tick;
    this.encadenar({ k: "h", id: e.k, des: "", t: e.tick, x, p: e.persona, ci: e.ciudad });
    this.flushCierres();
  }

  // ------------------------------------------------------------------ cadenas

  private calza(paso: PasoCadenaIndustria | undefined, ev: { k: string; id: string; des: string }): boolean {
    if (!paso) return false;
    if (ev.k === "h") return !!paso.h && paso.h.includes(ev.id as HechoIndustria);
    return paso.s === ev.id && (!paso.des || paso.des === ev.des);
  }
  private largo(d: CadenaIndustriaDef): number {
    return Math.max(2, Math.min(d.pasos.length, this.ritmo.cadenaMax));
  }
  /** Busca el eslabón `m` de una cadena entre lo oído y lo visto, antes de `t` y a lo sumo sus días antes. */
  private atras(d: CadenaIndustriaDef, m: number, t: number, ci: number): Eslab | null {
    const st = this.st;
    const paso = d.pasos[m];
    const ciudadOk = (c: number) => d.entreCiudades || c === ci;
    if (paso.h) {
      for (let k = st.ex.length - 1; k >= 0; k--) {
        const e = st.ex[k];
        if (e.t <= t && t - e.t <= d.dias * DAY && paso.h.includes(e.k) && ciudadOk(e.c)) return { k: `h:${e.k}`, t: e.t, x: e.x, p: e.p };
      }
    } else {
      for (let k = st.vis.length - 1; k >= 0; k--) {
        const v = st.vis[k];
        if (v.t <= t && t - v.t <= d.dias * DAY && v.id === paso.s && (!paso.des || paso.des === v.des) && ciudadOk(v.c)) return { k: `s:${v.id}:${v.des}`, t: v.t, x: v.x, p: v.p };
      }
    }
    return null;
  }
  /** Alarga o abre las cadenas que calzan con lo que pasó; devuelve las que alargó (antes de cerrarlas). */
  private encadenar(ev: EvCadena): CadViva[] {
    const st = this.st;
    const out: CadViva[] = [];
    const es: Eslab = { k: ev.k === "h" ? `h:${ev.id}` : `s:${ev.id}:${ev.des}`, t: ev.t, x: ev.x, p: ev.p };
    for (const d of CADENAS_INDUSTRIA) {
      const viva = st.cad.find((c) => c.d === d.id && (d.entreCiudades || c.ci === ev.ci));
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
        const a = this.atras(d, m, t, ev.ci);
        if (!a) {
          ok = false;
          break;
        }
        lista.unshift(a);
        t = a.t;
      }
      if (!ok) continue;
      // Lo que ya contó una cadena igual no se cuenta otra vez (ni se pasa de su largo).
      const usados = new Set(st.hist.filter((h) => h.d === d.id).flatMap((h) => h.es.map((e) => `${e.k}@${e.t}`)));
      if (lista.some((e) => usados.has(`${e.k}@${e.t}`))) continue;
      if (lista.length > this.largo(d)) lista.splice(0, lista.length - this.largo(d));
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
    return corto(`${fechaIndustria(e.t)}: ${e.x}`, 120);
  }
  /** Las cartas que cuentan las cadenas que se cerraron (después de la carta del suceso que las cerró). */
  private flushCierres(): void {
    const sim = this.sim;
    while (this.cierres.length) {
      const c = this.cierres.shift()!;
      const d = CADENAS_INDUSTRIA.find((x) => x.id === c.d)!;
      const cl: ClI[] = c.es.map((e) => ({ t: this.lineaEslabon(e), ok: () => this.esViva(c, e) }));
      this.onCarta?.({ tick: sim.tick, id: `cadena:${d.id}`, des: "cierre", clausulas: cl, senal: false, cadena: c.es.length });
      const porque = cl.map((x) => x.t);
      const p = c.es.map((e) => e.p).find((q) => q >= 0);
      sim.addCard({
        title: corto(d.titulo, 32),
        text: corto(CADENA_TX_INDUSTRIA.texto, 230),
        options: [],
        personId: p,
        gravity: "neutra",
        cause: porque.join(" "),
        porque,
        rareza: { grado: CADENA_TX_INDUSTRIA.titulo, linea: `${c.es.length} eslabones, uno detrás del otro.`, sello: CADENA_TX_INDUSTRIA.sello },
        source: `${PREFIJO_CRONICA_INDUSTRIA}cadena:${d.id}`,
      });
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: `${PREFIJO_CRONICA_INDUSTRIA}cadena:${d.id}`, a: p, n: c.es.length, x: corto(d.cierre, 100) });
      sim.say(corto(d.cierre, 100));
    }
  }
  /** La cadena viva que espera este suceso como paso siguiente. */
  private cadenaQueEspera(d: SucesoIndustriaDef): CadViva | null {
    const g = this.st0;
    if (!g) return null;
    for (const c of g.cad) {
      const def = CADENAS_INDUSTRIA.find((x) => x.id === c.d)!;
      if (def.pasos[c.es.length]?.s === d.id) return c;
    }
    return null;
  }

  // ------------------------------------------------------------------ la pasada del día

  run(): void {
    const g = this.st0;
    if (!g) return;
    const sim = this.sim;
    const now = sim.tick;
    for (const p of g.pend.slice()) if (!sim.cards.some((c) => c.id === p.card)) this.choose(p.card, 0, true);
    for (const s of g.sen.slice()) if (s.t1 <= now) this.vencerSenal(s);
    if (g.ex.length && now - g.ex[0].t > 3 * YEAR) g.ex = g.ex.filter((e) => now - e.t <= 3 * YEAR);
    for (const c of g.cad.slice()) {
      const d = CADENAS_INDUSTRIA.find((x) => x.id === c.d)!;
      if (now - c.t > d.dias * DAY) this.cerrar(c);
    }
    this.flushCierres();
    if (sim.agents.alive === 0) return;
    for (const d of SUCESOS_INDUSTRIA) {
      if (!this.separados()) break;
      this.probar(d);
    }
    this.flushCierres();
  }

  private separados(): boolean {
    if (this.siempre) return true;
    return this.sim.tick - this.st.ult >= this.ritmo.separacionDias * DAY;
  }
  private reciente(d: SucesoIndustriaDef): boolean {
    const v = this.st.vis;
    for (let k = v.length - 1; k >= 0; k--) if (v[k].id === d.id) return this.sim.tick - v[k].t < d.anios * YEAR;
    return false;
  }
  private diceBien(d: SucesoIndustriaDef, x: Expo): boolean {
    if (!d.dice) return true;
    // Por palabra (el comienzo): "pan" no calza en "campana".
    const pal = x.x.toLowerCase().split(/[^a-záéíóúüñ]+/);
    return d.dice.some((w) => pal.some((q) => q.startsWith(w)));
  }

  /** Arma la pieza de un suceso si su causa está (sin tirar). */
  pieza(d: SucesoIndustriaDef, dado?: { e: Expo | null; v: Visto | null; desde: number }): Pieza | null {
    const st = this.st;
    const now = this.sim.tick;
    // Después de un aviso, la ventana se cuenta desde el aviso (la causa ya estaba dicha).
    const ven = d.ventanaDias * DAY + (dado ? now - dado.desde : 0);
    let e: Expo | null = null;
    let v: Visto | null = null;
    if (dado) {
      e = dado.e;
      v = dado.v;
    } else {
      for (let k = st.ex.length - 1; k >= 0 && d.hecho.length; k--) {
        const x = st.ex[k];
        if (x.t <= now && now - x.t <= ven && d.hecho.includes(x.k) && !x.u.includes(d.id) && this.diceBien(d, x)) {
          e = x;
          break;
        }
      }
      if (!e && d.tras) {
        for (let k = st.vis.length - 1; k >= 0; k--) {
          const x = st.vis[k];
          if (d.tras.includes(x.id) && now - x.t >= (d.trasDias ?? 0) * DAY && now - x.t <= ven && !x.u.includes(d.id)) {
            v = x;
            break;
          }
        }
      }
      if (!e && !v) return null;
    }
    const busca = (k: HechoIndustria) => {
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
    const base = (e ?? v)!;
    const pz: Pieza = { d, e, v, con, quizas, cl: [], p: -1, q: -1, c: -1 };
    const viva = (x: Expo) => () => this.expoViva(x);
    if (e) {
      pz.cl.push({ t: corto(`${fechaIndustria(e.t)}: ${e.x}`, 120), ok: viva(e) });
      for (const s of e.pc) pz.cl.unshift({ t: corto(s, 120), ok: viva(e) });
    }
    if (v) {
      const vv = v;
      pz.cl.push({ t: corto(`${fechaIndustria(vv.t)}: ${vv.x}`, 120), ok: () => this.st.vis.includes(vv) });
    }
    for (const x of con) pz.cl.push({ t: corto(`${fechaIndustria(x.t)}: ${x.x}`, 120), ok: viva(x) });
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
    const st = this.st;
    const now = sim.tick;
    switch (pz.d.cond) {
      case undefined:
        return true;
      case "invierno": {
        if (dateOf(now).season !== 3) return false;
        const t0 = now;
        pz.cl.push({ t: "Es invierno y hiela.", ok: () => dateOf(t0).season === 3 });
        return true;
      }
      case "clan": {
        const w = worldOf(sim);
        if (!w) return false;
        const clan = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0];
        if (!clan) return false;
        pz.c = clan.id;
        pz.cl.push({ t: corto(`${clan.name} es el pueblo más cercano, río abajo de nosotros.`, 120), ok: () => !w.gone[clan.id] });
        return true;
      }
      case "tres_silbidos": {
        const e = pz.e;
        if (!e) return false;
        const silbos = st.ex.filter((x) => x.k === "caldera:silba" && x.t <= e.t && e.t - x.t <= 2 * DAY && (e.i < 0 || x.i === e.i));
        if (silbos.length < 3) return false;
        const n = silbos.length;
        const t1 = silbos[0].t;
        pz.cl.splice(pz.cl.length - 1, 0, {
          t: corto(`Desde el ${fechaIndustria(t1)} la caldera silbó ${n} veces antes de reventar.`, 120),
          ok: () => silbos.every((x) => this.expoViva(x)),
        });
        return true;
      }
      case "telegrafo":
      case "fabrica": {
        const k: HechoIndustria = pz.d.cond === "telegrafo" ? "telegrafo:noticia" : "fabrica:patron";
        const t0 = st.pri[k];
        if (t0 === undefined || t0 > now) return false;
        const t = pz.d.cond === "telegrafo" ? `Hay telégrafo entre las ciudades desde el ${fechaIndustria(t0)}.` : `Hay fábrica con patrón desde el ${fechaIndustria(t0)}.`;
        pz.cl.push({ t: corto(t, 120), ok: () => st.pri[k] === t0 });
        return true;
      }
      case "sellados": {
        const pe = this.pe;
        if (!pe) return false;
        let t0 = Infinity;
        for (const k of HECHOS_SELLADO) if (st.pri[k] !== undefined) t0 = Math.min(t0, st.pri[k]);
        if (!Number.isFinite(t0)) return false;
        const desde = t0;
        const cand = this.adultos().filter((p) => pe.born[p] >= desde && pe.age0[p] < ADULT_AGE);
        if (!cand.length) return false;
        const p = cand[this.rng.int(cand.length)];
        pz.p = p;
        pz.cl.push({ t: corto(`El barrio vive sellado desde el ${fechaIndustria(desde)}.`, 120), ok: () => HECHOS_SELLADO.some((k) => st.pri[k] === desde) });
        pz.cl.push({ t: corto(`${this.nombre(p)} llegó niño después y creció detrás de las puertas selladas.`, 120), ok: () => pe.born[p] >= desde && pe.age0[p] < ADULT_AGE });
        return true;
      }
      case "dos_veces": {
        const e = pz.e;
        if (!e) return false;
        const antes = [...st.ex].reverse().find((x) => x !== e && x.k === e.k && x.t <= e.t - 3 * DAY && e.t - x.t <= pz.d.ventanaDias * DAY);
        if (!antes) return false;
        pz.cl.splice(pz.cl.length - 1, 0, { t: corto(`${fechaIndustria(antes.t)}: ${antes.x}`, 120), ok: () => this.expoViva(antes) });
        return true;
      }
    }
    return false;
  }

  private tirar(d: SucesoIndustriaDef, viva: CadViva | null): boolean {
    if (this.siempre) return true;
    const r = this.ritmo;
    let p = Math.floor((r.porMil * d.peso) / 100);
    if (viva) p = Math.floor((p * r.cadenaPct) / 100);
    if (d.regla && this.regla(d.regla)) p >>= 1;
    if (r.dado) p = Math.floor((p * (r.dado[0] + this.rngC.int(r.dado[1] - r.dado[0] + 1))) / 100);
    return this.rng.int(1000) < Math.min(1000, p);
  }

  private avisoDias(pz: Pieza): number {
    const d = pz.d;
    if (d.invisible) return Math.max(1, this.ritmo.avisoInvisibleDias);
    if (d.peligro !== "ninguno") return this.ritmo.avisoDias;
    return 0;
  }

  private probar(d: SucesoIndustriaDef): void {
    const st = this.st;
    if (this.reciente(d) || st.sen.some((s) => s.id === d.id)) return;
    const pz = this.pieza(d);
    if (!pz) return;
    const viva = this.cadenaQueEspera(d);
    if (!this.tirar(d, viva)) return;
    if (pz.e) pz.e.u.push(d.id);
    if (pz.v) pz.v.u.push(d.id);
    st.ult = this.sim.tick;
    const dias = this.avisoDias(pz);
    if (dias > 0 && AVISO_INDUSTRIA[d.id]) this.avisar(pz, dias);
    else this.desenlace(pz, false);
  }

  // ------------------------------------------------------------------ aviso

  private avisar(pz: Pieza, dias: number): void {
    const sim = this.sim;
    const d = pz.d;
    const a = AVISO_INDUSTRIA[d.id];
    const cl = pz.cl.slice();
    cl.push({ t: `Si nadie lo arregla, puede pasar en ${dias} días.`, ok: () => true });
    this.onCarta?.({ tick: sim.tick, id: d.id, des: "aviso", clausulas: cl, senal: true, cadena: 0 });
    const porque = cl.map((c) => c.t);
    const card = sim.addCard({
      title: corto(a.titulo, 32),
      text: corto(a.texto, 230),
      options: [],
      personId: pz.p >= 0 ? pz.p : undefined,
      gravity: "mala",
      cause: porque.join(" "),
      porque,
      rareza: { grado: GRADOS[d.grado].nombre, linea: d.linea, senal: true },
      source: `${PREFIJO_CRONICA_INDUSTRIA}${d.id}`,
      lugar: pz.e && pz.e.i >= 0 ? pz.e.i : undefined,
    });
    this.st.sen.push({ id: d.id, card, t0: sim.tick, t1: sim.tick + dias * DAY, ex: pz.e?.n ?? -1, vn: pz.v?.n ?? -1 });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: `${PREFIJO_CRONICA_INDUSTRIA}${d.id}:aviso`, a: pz.p >= 0 ? pz.p : undefined, x: corto(a.titulo + ".", 100) });
  }

  private vencerSenal(s: Senal): void {
    const st = this.st;
    st.sen = st.sen.filter((x) => x !== s);
    this.sim.cards = this.sim.cards.filter((c) => c.id !== s.card);
    const d = SUCESO_INDUSTRIA_DE.get(s.id);
    if (!d) return;
    const e = st.ex.find((x) => x.n === s.ex) ?? null;
    const vv = st.vis.find((x) => x.n === s.vn) ?? null;
    if (!e && !vv) return; // la causa se olvidó: no pasa
    // Se rearma la pieza con la causa de entonces (las cláusulas siguen verdaderas).
    const pz = this.pieza(d, { e, v: vv, desde: s.t0 });
    if (!pz) return;
    const t0 = s.t0;
    pz.cl.push({ t: corto(`Hubo aviso el ${fechaIndustria(t0)}.`, 120), ok: () => t0 < this.sim.tick });
    this.desenlace(pz, true);
  }

  // ------------------------------------------------------------------ daño

  private nivelDano(avisado: boolean): DanoIndustria {
    if (this.dif === "calmo") return "leve";
    // Con aviso de días, lo que hiere en clásico baja a leve; en desquiciado sigue pudiendo herir grave, nunca matar.
    if (avisado) return this.ritmo.dano === "muerte" ? "grave" : "leve";
    return this.ritmo.dano;
  }
  /** Hiere (o mata, en desquiciado) a `p`; devuelve la cláusula verdadera de lo que le pasó. */
  private danar(p: number, nivel: DanoIndustria, origen: string): { cl: ClI; mato: boolean } {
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

  private desenlace(pz: Pieza, avisado: boolean): void {
    const sim = this.sim;
    const d = pz.d;
    const v: Record<string, string> = { p: pz.p >= 0 ? this.nombre(pz.p) : "alguien", q: "", c: "", x: pz.e?.x ?? pz.v?.x ?? "" };
    if (pz.c >= 0) v.c = worldOf(sim)?.world.clans[pz.c]?.name ?? "otro pueblo";
    let des = Object.keys(TX_INDUSTRIA[d.id])[0];
    let grav: "buena" | "mala" | "neutra" = "neutra";
    let dano: DanoIndustria | undefined;
    let mato = false;
    let aprende = !!d.regla;
    const herir = (q: number) => {
      dano = this.nivelDano(avisado);
      const r = this.danar(q, dano, d.nombre.toLowerCase());
      pz.cl.push(r.cl);
      mato ||= r.mato;
      grav = "mala";
    };
    const quien = (r: number) => {
      const c = pz.e ? this.cerca(pz.e.i, r) : [];
      if (pz.e && this.vivo(pz.e.p) && this.adulto(pz.e.p) && !c.includes(pz.e.p)) c.unshift(pz.e.p);
      return c;
    };
    const tomar = (q: number) => {
      pz.p = q;
      v.p = this.nombre(q);
    };
    switch (d.id) {
      case "veta_no_se_apaga":
        this.aTodos("La veta arde debajo", -2, 15);
        grav = "mala";
        break;
      case "canario_callo": {
        // 11b ya hizo lo suyo: con el pájaro, los mineros salieron; sin él, el gas ya tumbó a alguien (no se hiere otra vez).
        if (pz.e?.k === "pajaro:callo") {
          des = "salieron";
          this.pensar(pz.p, "El pájaro nos salvó", 4, 10);
          grav = "buena";
          aprende = false;
        } else {
          des = "cayo";
          this.aTodos("El gas sin pájaro", -2, 8);
          grav = "mala";
        }
        break;
      }
      case "bestia_sola":
      case "luz_no_se_apago":
      case "calor_subio":
      case "tren_sin_frenos": {
        const c = quien(6);
        if (c.length) {
          des = d.id === "calor_subio" ? "sofocado" : d.id === "tren_sin_frenos" ? "golpe" : "quemado";
          tomar(c[0]);
          herir(c[0]);
        } else {
          des = d.id === "bestia_sola" ? "nadie" : d.id === "luz_no_se_apago" ? "apagada" : d.id === "calor_subio" ? "vacio" : "carga";
          grav = "mala";
        }
        break;
      }
      case "caldera_tres_veces":
        this.aTodos("La caldera silbó y nadie fue", -2, 8);
        grav = "mala";
        break;
      case "rio_colores":
        this.aTodos("El río bajó de colores", -1, 6);
        grav = "mala";
        break;
      case "silbato_no_sono":
        des = pz.e ? "pan" : "oscuro";
        this.aTodos("La fábrica parada", -1, 6);
        break;
      case "mina_ahogada":
        this.aTodos("La mina se ahogó", -2, 8);
        grav = "mala";
        break;
      case "noche_sin_luz": {
        const t = pz.quizas.find((x) => x.k === "tormenta:viene");
        if (t && pz.e && t.t <= pz.e.t) {
          des = "tormenta";
          pz.cl.splice(pz.cl.length - 1, 0, { t: corto(`${fechaIndustria(t.t)}: ${t.x}`, 120), ok: () => this.expoViva(t) });
        } else des = "corte";
        this.aTodos("Una noche sin luz", -2, 4);
        grav = "mala";
        break;
      }
      case "hilo_equivoco":
        this.pensar(pz.p, "Mandé un cero de más", -4, 10);
        break;
      case "grano_oscuras":
        this.aTodos("Se perdió el grano de abajo", -2, 8);
        grav = "mala";
        break;
      case "jarra_seca":
        this.aTodos("Las jarras se secaron", -1, 4);
        grav = "mala";
        break;
      case "puerta_fiesta":
        des = (pz.e?.x ?? "").toLowerCase().includes("fiesta") ? "fiesta" : "abierta";
        this.pensar(pz.p, "Dejé la puerta abierta", -4, 10);
        grav = "mala";
        break;
      case "subir_ninos": {
        const ninos = this.vivos(false);
        for (const q of ninos) this.pensar(q, "Vi el cielo", 4, 15);
        const n = ninos.length;
        pz.cl.push({ t: corto(n ? `Subieron ${n} niños.` : "No había niños abajo; subieron los más débiles.", 120), ok: () => true });
        grav = "neutra";
        break;
      }
      case "tanque_verde": {
        const s = pz.quizas.find((x) => x.k === "cuenca:sucia");
        if (s) {
          des = "sucia";
          pz.cl.push({ t: corto(`${fechaIndustria(s.t)}: ${s.x}`, 120), ok: () => this.expoViva(s) });
        } else des = "quieta";
        grav = "mala";
        break;
      }
      case "nunca_cielo":
        this.pensar(pz.p, "Quiero ver el cielo", -2, 15);
        break;
      case "agua_no_volvio":
        this.aTodos("El agua no volvió", -1, 6);
        grav = "mala";
        break;
      case "telegrafo_calla":
        this.aTodos("El hilo calló", -1, 4);
        grav = "mala";
        break;
      case "comida_no_llega":
        this.aTodos("La comida no llegó", -2, 6);
        grav = "mala";
        break;
    }
    const tx = TX_INDUSTRIA[d.id][des];
    const linea = corto(fill(tx.cronica, v), 100);
    const ci = pz.e?.c ?? pz.v?.c ?? 0;
    const rec: Visto = { n: this.st.nx++, id: d.id, des, t: sim.tick, p: pz.p, i: pz.e?.i ?? pz.v?.i ?? -1, c: ci, x: linea, u: [] };
    // Cadena: lo que viene de antes va primero en el "¿Por qué?".
    const antes = this.cadenaQueEspera(d);
    const largas = this.encadenar({ k: "s", id: d.id, des, t: sim.tick, x: linea, p: pz.p, ci });
    let ncad = 0;
    const cadCl: ClI[] = [];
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
    const ops = OPCIONES_INDUSTRIA[d.id]?.op ?? [];
    const porque = cl.map((c) => c.t);
    const card = sim.addCard({
      title: corto(fill(tx.titulo, v), 32),
      text: corto(fill(tx.texto, v), 230),
      options: ops.map((o) => corto(o, 40)),
      personId: pz.p >= 0 ? pz.p : undefined,
      gravity: grav,
      cause: porque.join(" "),
      porque,
      rareza: {
        grado: GRADOS[d.grado].nombre, linea: d.linea, ...(cadCl.length ? { sello: CADENA_TX_INDUSTRIA.sello } : {}),
        ...(grav === "mala" ? { suerte: "mala" as const } : grav === "buena" ? { suerte: "buena" as const } : {}),
      },
      source: `${PREFIJO_CRONICA_INDUSTRIA}${d.id}`,
      lugar: pz.e && pz.e.i >= 0 ? pz.e.i : undefined,
      auto: ops.length ? 0 : undefined,
    });
    if (ops.length) this.st.pend.push({ card, id: d.id, des, p: pz.p, c: pz.c });
    const imp = d.grado === "rarisimo" ? 3 : 2;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: imp, s: `${PREFIJO_CRONICA_INDUSTRIA}${d.id}:${des}`, a: pz.p >= 0 ? pz.p : undefined, x: linea });
    if (!ops.length) sim.say(linea);
    this.ctx?.lore?.rareStory?.({ e: `${PREFIJO_CRONICA_INDUSTRIA}${d.id}`, x: linea, ti: d.nombre, tono: d.tono, i: imp, p: pz.p >= 0 ? [pz.p] : [], my: d.mito });
    if (aprende && d.regla && !this.st.reg.includes(d.regla)) {
      this.st.reg.push(d.regla);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: `${PREFIJO_CRONICA_INDUSTRIA}regla:${d.regla}`, x: corto(cap(REGLAS_INDUSTRIA[d.regla]) + ".", 100) });
    }
  }

  // ------------------------------------------------------------------ decidir

  choose(card: number, option: number, solo = false): void {
    const g = this.st0;
    if (!g) return;
    const p = g.pend.find((x) => x.card === card);
    if (!p) return;
    g.pend = g.pend.filter((x) => x !== p);
    if (!solo) this.sim.cards = this.sim.cards.filter((c) => c.id !== card);
    const o = option === 1 ? 1 : 0;
    const w = worldOf(this.sim);
    const v = { p: p.p >= 0 ? this.nombre(p.p) : "alguien", c: p.c >= 0 ? (w?.world.clans[p.c]?.name ?? "otro pueblo") : "" };
    const linea = fill(OPCIONES_INDUSTRIA[p.id].cronica[o], v);
    switch (p.id) {
      case "rio_colores":
        if (w && p.c >= 0) w.relate(p.c, o === 0 ? 3 : -3);
        if (o === 0) this.sim.stock.food = Math.max(0, this.sim.stock.food - 5);
        break;
      case "silbato_no_sono":
        this.aTodos(o === 0 ? "Nos escucharon" : "Nos hicieron esperar", o === 0 ? 2 : -2, 6);
        break;
      case "nunca_cielo":
        if (o === 0) for (const q of this.adultos()) this.pensar(q, "Subimos a ver el cielo", 2, 10);
        else this.pensar(p.p, "Abajo se vive, dijeron", -3, 15);
        break;
    }
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: `${PREFIJO_CRONICA_INDUSTRIA}${p.id}:${p.des}:${o}`, a: p.p >= 0 ? p.p : undefined, x: corto(linea, 100) });
    this.sim.say(corto(linea, 100));
  }
}

const modules = new WeakMap<Sim, RarezasIndustria>();

/** Los sucesos raros de las eras 7 a 9 de una simulación (undefined si no se instalaron). */
export function rarezasIndustriaOf(sim: Sim): RarezasIndustria | undefined {
  return modules.get(sim);
}

/**
 * Lo instala registerSystems al final de todo (después de los tramos 11a a 11g, que publican). Solo se anota como
 * oyente del canal y pone su sistema del día; su bloque nace con el primer hecho oído.
 */
export function installRarezasIndustria(sim: Sim, dificultad?: string): RarezasIndustria {
  let st: EstadoRarezasIndustria | undefined;
  const blob = sim.restoreBlobs?.[INDUSTRIA_RAREZAS_BLOB];
  if (blob) {
    try {
      const j = JSON.parse(new TextDecoder().decode(blob)) as EstadoRarezasIndustria;
      if (j && j.f === INDUSTRIA_FORMAT) st = j;
    } catch {
      st = undefined; // bloque dañado: empieza de cero (la partida carga igual)
    }
    delete sim.restoreBlobs![INDUSTRIA_RAREZAS_BLOB];
  }
  const mod = new RarezasIndustria(sim, dificultad, st);
  modules.set(sim, mod);
  oirIndustria(sim, (e) => mod.oir(e));
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "industria-rarezas", period: TICKS_PER_DAY, offset: OFFSET, run: () => mod.run() });
  return mod;
}
