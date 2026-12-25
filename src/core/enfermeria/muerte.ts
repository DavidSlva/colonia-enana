/**
 * La enfermería, tramo E3 (2026-12-24): la muerte que decide la atención ("Enfermería y zonas" en docs/diseno.md, "Cómo
 * esto habilita la muerte"; decisión "Enfermería E3: la muerte" en docs/decisiones.md; cimientos 16 y 18). David: "Quiero
 * que puedan morir, pero para eso tenemos que desarrollar todo el tema de enfermería".
 *
 *  - EL DESENLACE de la herida de muerte (`EnfermeriaHook.desenlace`, lo piden la 9b, la 9d, la 9e y las Grandes al
 *    vencer el plazo): según la dificultad (`content/dificultad.ts`) y lo que la enfermería hizo. Si la dificultad no
 *    mata (`muerteDesatencion` falso: calmo), o no pasó el aviso mínimo (`muerteAvisoMin` horas desde el golpe:
 *    24 en clásico por la pregunta 17, "Normal, deberian ser 24"; 6 en caótico; "en el acto" no cuenta), o la red de seguridad o la dureza no
 *    dejan, vive. Si no: atendido después del golpe, muere con `riesgoHeridaMuerte(atención)` (60 − atención / 2, piso
 *    5); nadie lo atendió, muere al vencer el plazo. Lejos del mapa (la marcha), lo atiende el mejor de los que van si
 *    sabe algo de curar (solo lava y aprieta).
 *  - LA CAUSA, SIEMPRE: una frase con cláusulas verdaderas del momento (qué lo hirió, quién lo atendió y a las cuántas
 *    horas o que nadie llegó, qué faltó, con quién estaba el que cura). La misma frase arma la muerte por fiebre de
 *    heridas.ts (`porqueFiebre`), que sigue matando como antes (mismo riesgo y misma tirada del flujo "heridas").
 *  - EL TRAMO "muerte" DEL TRIAGE: quien recibió una herida de muerte va primero (el de menos horas antes) hasta que lo
 *    atiendan (`deMuerte`, que llaman la 9b y las Grandes al dar el golpe). Solo donde puede matar (`muerteDesatencion`):
 *    en calmo el triage y el `stateHash` son los de antes.
 *  - DESANGRARSE (solo caótico, `desangra`): un corte grave (`Injury.k === "corte"`, la clase que pone E2) que nadie
 *    apretó en dos horas pasa a herida de muerte con su carta y su plazo; aquí mismo se decide al vencer.
 *  - LA MORDIDA QUE EMPEORA (solo Desquiciado, `mordidaMata`; caos en tres, 2026-12-25): igual, una mordida grave que
 *    nadie atendió en `MORDIDA_HORAS`.
 *
 * Determinismo: la tirada del desenlace sale del flujo "enfermeria" y solo cuando la dificultad puede matar (en calmo no
 * se tira nada). Lo que se recuerda (las heridas de muerte abiertas) va en el bloque
 * "enfermeria" bajo `m`, que solo se escribe si hay alguna: sin heridas de muerte el bloque es el de E1 byte a byte.
 * Costo: una mirada por herido y por hora (la pasada de E1); nada sin heridos.
 */
import type { Sim } from "../sim";
import { TICKS_PER_DAY } from "../calendar";
import { People } from "../people";
import { eventsOf } from "../events";
import { heridaDeMuerte, salvadoDeMuerte } from "../events/heridas";
import { exteriorOf } from "../exterior";
import { SKILL_MEDICINA } from "../systems/worktypes";
import { dificultadDe, dificultadDeDureza, type Dificultad } from "../../content/dificultad";
import { FLUJO_ENFERMERIA, PUNTOS, gradoDe, riesgoHeridaMuerte, riesgoMal, type Atencion, type Desenlace } from "./api";
import * as T from "../../content/enfermeria";

const DIA = TICKS_PER_DAY;
const HORA = DIA / 24;
/** Horas sin apretar tras las que un corte grave se desangra (caótico). */
export const DESANGRA_HORAS = 2;
/**
 * Horas sin atender tras las que una mordida grave pasa a herida de muerte (Desquiciado, `mordidaMata`; caos en tres,
 * 2026-12-25). Más que el corte: la mordida no se vacía de sangre, se ensucia y se hincha.
 */
export const MORDIDA_HORAS = 4;

/** Una herida de muerte abierta: desde cuándo, hasta cuándo, qué la dio, si el plazo lo lleva la enfermería (desangrarse)
 *  y con quién estaba el que cura mientras tanto (quien cura, a quién atendió). */
export interface DeMuerte {
  t0: number;
  hasta: number;
  de: string;
  propio: boolean;
  antes: [number, number] | null;
}

/** Lo que la muerte le pide a la enfermería de E1 (sin abrir sus tripas). */
export interface MuerteCtx {
  rec(p: number): { a: Atencion | null; ta: number; d: number } | undefined;
  agente(p: number): number;
  sabenCurar(): boolean;
  hayCama(): boolean;
  activar(p: number): void;
}

const primerNombre = (sim: Sim, p: number) => (p >= 0 ? (sim.names[p] ?? "Alguien") : "Alguien").split(" ")[0];
const sinPunto = (s: string) => s.trim().replace(/[.\s]+$/, "");
const mayus = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "en 9 horas" / "en 3 días" (desde 48 horas, en días). */
function cuanto(ticks: number): string {
  const h = Math.max(1, Math.round(ticks / HORA));
  return h >= 48 ? T.MUERTE.dias(Math.round(h / 24)) : T.MUERTE.horas(h);
}

/** "las 3 horas" / "la hora" / "los 2 días", tras "a". */
function aLas(ticks: number): string {
  const h = Math.max(1, Math.round(ticks / HORA));
  if (h === 1) return "la hora";
  return h >= 48 ? `los ${T.MUERTE.dias(Math.round(h / 24))}` : `las ${T.MUERTE.horas(h)}`;
}

/** La dificultad de la partida: la del mundo exterior o, sin mundo, la que tiene la dureza del director (si no, clásico). */
export function dificultadDeSim(sim: Sim): Dificultad {
  const ex = exteriorOf(sim)?.dif;
  if (ex) return ex;
  return dificultadDe(dificultadDeDureza(eventsOf(sim)?.ctx.dureza.id));
}

export class Muertes {
  m = new Map<number, DeMuerte>();
  /** La dificultad que manda (se puede cambiar en las pruebas: clásico con `muerteDesatencion` encendido). */
  dif: () => Dificultad;

  constructor(
    readonly sim: Sim,
    readonly e: MuerteCtx,
  ) {
    this.dif = () => dificultadDeSim(sim);
  }

  private get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  // ---------------------------------------------------------------- el golpe y el triage

  /** Una herida de muerte en el mapa (la 9b, las Grandes o el corte que se desangra). */
  deMuerte(p: number, de: string, hasta: number, propio = false): void {
    // Solo donde la herida de muerte puede matar: en calmo (campo apagado) todo queda como antes (mismo triage,
    // mismo `stateHash`); al encender `muerteDesatencion` se enciende también su tramo del triage.
    if (p < 0 || this.e.agente(p) < 0 || !this.dif().muerteDesatencion) return;
    this.e.activar(p);
    this.m.set(p, { t0: this.sim.tick, hasta, de, propio, antes: null });
  }

  /** ¿Espera atención por su herida de muerte? (nadie lo atendió desde el golpe). Horas que le quedan, o −1. */
  horasDeMuerte(p: number): number {
    const x = this.m.get(p);
    if (!x) return -1;
    const r = this.e.rec(p);
    if (r && r.ta >= x.t0) return -1;
    return Math.max(0, Math.ceil((x.hasta - this.sim.tick) / HORA));
  }

  /** Ticks que le quedan a la herida de muerte de `p` (−1 si no tiene). */
  quedan(p: number): number {
    const x = this.m.get(p);
    return x ? Math.max(0, x.hasta - this.sim.tick) : -1;
  }

  /** Terminó una atención a `p` por `quien`: los otros de muerte sin atender lo esperaban ("Ovo estaba con Durna"). */
  alAtender(p: number, quien: number): void {
    for (const [q, x] of this.m) if (q !== p && this.horasDeMuerte(q) >= 0) x.antes = [quien, p];
  }

  // ---------------------------------------------------------------- la causa

  /** Qué lo hirió, como cláusula ("Lo hirió uno de los suyos en el choque"). */
  private hirio(p: number, de: string): string {
    const o = eventsOf(this.sim)?.state.injuries.get(p)?.o;
    if (o && o.includes(" ")) return sinPunto(o);
    if (o) return T.MUERTE.origenCorto(o); // "guerra", "hueste": el origen de una sola palabra
    if (!de) return "";
    const d = sinPunto(de);
    return /[A-ZÁÉÍÓÚÑ]/.test(d[0] ?? "") ? d : T.MUERTE.hirio(d);
  }

  /** La atención que cuenta para el desenlace (puntos) y lo que se dice de ella. */
  private atencion(p: number, horas: number, acompanan?: readonly number[]): { pts: number | null; dicho: string[] } {
    const sim = this.sim;
    const now = sim.tick;
    const x = this.m.get(p);
    const t0 = x ? x.t0 : now - horas * HORA;
    const enMapa = this.e.agente(p) >= 0;
    if (!enMapa && acompanan && acompanan.length) {
      // Lejos (la marcha de la 9d): el mejor de los que van, si sabe algo de curar, lava y aprieta.
      const pp = this.people;
      let best = -1,
        lv = 0;
      if (pp) for (const q of acompanan) if (q !== p && q >= 0 && q < pp.dead.length && !pp.dead[q]) {
        const l = pp.skillLevel(q, SKILL_MEDICINA);
        if (l > lv) (lv = l), (best = q);
      }
      if (best < 0) return { pts: null, dicho: [T.MUERTE.campoNadie] };
      const pts = Math.min(PUNTOS.mano, lv * PUNTOS.manoPorNivel) + PUNTOS.saberSolo;
      return { pts, dicho: [T.MUERTE.campo(primerNombre(sim, best), T.GRADO_NOMBRE[gradoDe(pts)])] };
    }
    const r = this.e.rec(p);
    const a = r && r.ta >= t0 ? r.a : null;
    if (a && r) {
      const hecho = a.hecho.length ? a.hecho.join(" y ") : "lo vio";
      const out = [T.MUERTE.atendio(primerNombre(sim, a.quien), aLas(r.ta - t0), hecho, T.GRADO_NOMBRE[a.grado])];
      if (a.falto) out.push(T.MUERTE.faltaba(a.falto));
      return { pts: a.puntos, dicho: out };
    }
    const out = [T.MUERTE.nadie(cuanto(now - t0))];
    if (x?.antes) out.push(T.MUERTE.antes(primerNombre(sim, x.antes[0]), primerNombre(sim, x.antes[1])));
    else if (!this.e.sabenCurar()) out.push(T.MUERTE.sinCurandero);
    if (enMapa && !this.e.hayCama()) out.push(T.MUERTE.sinCama);
    return { pts: null, dicho: out };
  }

  /**
   * ¿La dificultad deja que una herida de muerte mate ahora, pasado el aviso? `enLance`: el golpe "en el acto" de un
   * choque cuya carta dijo antes que se podía morir; solo Desquiciado (`muerteEnLance`, 2026-12-24) lo deja sin plazo.
   */
  puedeMatar(horas: number, enLance = false): boolean {
    const d = this.dif();
    const ctx = eventsOf(this.sim)?.ctx;
    const plazo = horas >= d.muerteAvisoMin || (enLance && d.muerteEnLance);
    return d.muerteDesatencion && plazo && !!ctx && !ctx.safetyNet && ctx.dureza.eventosMatan;
  }

  // ---------------------------------------------------------------- el desenlace

  desenlace(p: number, de: string, horas: number, propuesta?: string, acompanan?: readonly number[], enLance = false): Desenlace {
    const hirio = p >= 0 ? this.hirio(p, de) : de ? T.MUERTE.hirio(sinPunto(de)) : "";
    const at = p >= 0 ? this.atencion(p, horas, acompanan) : { pts: null, dicho: [] as string[] };
    const causa = at.dicho;
    const partes = [hirio, ...causa].filter(Boolean);
    const porque = partes.length ? `${mayus(partes.join("; "))}.` : "";
    const out: Desenlace = { muere: false, secuela: propuesta ?? null, causa, porque };
    const propio = this.m.get(p)?.propio ?? false;
    if (p >= 0 && !propio) this.m.delete(p);
    if (p < 0 || !this.puedeMatar(horas, enLance)) return out;
    const pct = at.pts === null ? 100 : riesgoHeridaMuerte(at.pts);
    out.muere = pct >= 100 || this.sim.stream(FLUJO_ENFERMERIA).int(100) < pct;
    if (out.muere) out.secuela = null;
    return out;
  }

  /** La muerte por fiebre (heridas.ts), con la misma frase: qué la hirió, qué pasó, quién la atendió, qué faltó. */
  porqueFiebre(p: number, origen: string, sinHoguera: boolean, anciano: boolean, qf: number): string {
    const sim = this.sim;
    const r = this.e.rec(p);
    const partes: string[] = [];
    if (origen) partes.push(origen.includes(" ") ? sinPunto(origen) : T.MUERTE.origenCorto(origen));
    partes.push(T.MUERTE.fiebre);
    const a = r?.a ?? null;
    if (a && qf >= 0) {
      partes.push(T.MUERTE.fiebreAtendio(primerNombre(sim, a.quien), T.GRADO_NOMBRE[a.grado]));
      if (a.falto) partes.push(T.MUERTE.faltaba(a.falto));
    } else if (a) partes.push(T.MUERTE.fiebreAntes(primerNombre(sim, a.quien), T.GRADO_NOMBRE[a.grado]));
    else {
      partes.push(T.MUERTE.fiebreNadie(cuanto(sim.tick - (r ? r.d : sim.tick))));
      if (!this.e.sabenCurar()) partes.push(T.MUERTE.sinCurandero);
    }
    if (sinHoguera) partes.push(T.MUERTE.sinHoguera);
    return `${mayus(partes.join("; "))}.${anciano ? ` ${T.MUERTE.anciano}` : ""}`;
  }

  // ---------------------------------------------------------------- la pasada (cada hora, desde la de E1)

  pasada(): void {
    const sim = this.sim;
    const ev = eventsOf(sim);
    if (!ev) return;
    const inj = ev.state.injuries;
    const now = sim.tick;
    // Lo que ya no está (murió de otra cosa, sanó, se fue del mapa) se suelta.
    for (const [p, x] of this.m) {
      const i = inj.get(p);
      if (!i || i.u <= now || this.e.agente(p) < 0) this.m.delete(p);
      else if (x.propio && now >= x.hasta) this.vencer(p, x);
    }
    // Caótico: el corte grave que nadie apretó en dos horas se desangra; la mordida grave sin atender, en cuatro.
    const d = this.dif();
    if ((!d.desangra && !d.mordidaMata) || inj.size === 0 || !this.puedeMatar(d.muerteAvisoMin)) return;
    for (const [p, i] of inj) {
      if (i.g !== 1 || i.u <= now || this.m.has(p)) continue;
      const corte = i.k === "corte" && d.desangra;
      if (!corte && !(i.k === "mordida" && d.mordidaMata)) continue;
      const r = this.e.rec(p);
      if (!r || r.ta >= r.d || now - r.d < (corte ? DESANGRA_HORAS : MORDIDA_HORAS) * HORA) continue;
      const a = this.e.agente(p);
      if (a < 0) continue;
      this.desangra(p, d.muerteAvisoMin, !corte);
    }
  }

  /**
   * E4 (males.ts): el desenlace de un mal agravado de alguien débil, por la misma vía que la herida de muerte: solo si
   * la dificultad mata (`muerteDesatencion`), pasó el aviso mínimo (`horas` desde la carta del agravado ≥
   * `muerteAvisoMin`) y la red de seguridad y la dureza dejan; con `riesgoMal(atención)`. En calmo no se tira nada.
   */
  desenlaceMal(horas: number, atencion: number | null): boolean {
    if (!this.puedeMatar(horas)) return false;
    return this.sim.stream(FLUJO_ENFERMERIA).int(100) < riesgoMal(atencion);
  }

  /** El corte que se desangra o, con `mordida`, la mordida que empeora: herida de muerte con su carta y su plazo. */
  private desangra(p: number, horas: number, mordida = false): void {
    const sim = this.sim;
    const ev = eventsOf(sim);
    if (!ev) return;
    const inj = ev.state.injuries.get(p);
    const causa = mordida ? T.MORDIDA_MUERTE.causa(MORDIDA_HORAS) : T.DESANGRA.causa;
    const origen = inj?.o ?? causa;
    heridaDeMuerte(ev.ctx, p, origen);
    this.deMuerte(p, origen, sim.tick + horas * HORA, true);
    const n = sim.names[p] ?? "Alguien";
    const t = mordida ? T.MORDIDA_MUERTE : T.DESANGRA;
    sim.addCard({
      title: t.titulo(primerNombre(sim, p)),
      text: t.texto(n, horas),
      options: [],
      personId: p,
      gravity: "mala",
      source: "herida:muerte", // de vida o muerte: pausa en "Solo lo importante"
      cause: causa,
    });
    sim.say(t.dice(n));
  }

  /** Vence el plazo de una herida de muerte que lleva la enfermería (desangrarse). */
  private vencer(p: number, x: DeMuerte): void {
    const sim = this.sim;
    const ev = eventsOf(sim);
    this.m.delete(p);
    if (!ev) return;
    const a = this.e.agente(p);
    const d = this.desenlace(p, x.de, Math.round((sim.tick - x.t0) / HORA));
    if (!d.muere || a < 0 || !ev.ctx.hooks.kill) {
      const mordida = ev.state.injuries.get(p)?.k === "mordida";
      salvadoDeMuerte(ev.ctx, p);
      sim.say((mordida ? T.MORDIDA_MUERTE : T.DESANGRA).salvado(sim.names[p] ?? "Alguien"));
      return;
    }
    ev.state.injuries.delete(p);
    ev.ctx.hooks.kill(a, "sus heridas", d.porque ?? "");
  }

  // ---------------------------------------------------------------- guardado (dentro del bloque "enfermeria", clave `m`)

  guardar(): [number, number, number, string, number, number, number][] {
    return [...this.m].map(([p, x]) => [p, x.t0, x.hasta, x.de, x.propio ? 1 : 0, x.antes ? x.antes[0] : -1, x.antes ? x.antes[1] : -1]);
  }

  cargar(v: unknown): void {
    this.m.clear();
    if (!Array.isArray(v)) return;
    const n = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x | 0 : d);
    for (const r of v) {
      if (!Array.isArray(r) || r.length < 7) continue;
      const aq = n(r[5], -1),
        ap = n(r[6], -1);
      this.m.set(n(r[0]), { t0: n(r[1]), hasta: n(r[2]), de: typeof r[3] === "string" ? r[3] : "", propio: !!r[4], antes: aq >= 0 && ap >= 0 ? [aq, ap] : null });
    }
  }
}
