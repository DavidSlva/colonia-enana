/**
 * La enfermería por era, tramo E6 (2026-12-25; "Enfermería y zonas" en docs/diseno.md, reglas E4, E8 y E9, y fila E6
 * de "Fase 10: tramos paralelos y sus contratos"; decisión "Enfermería E6: la medicina por era" en docs/decisiones.md).
 * Lo que la medicina gana con las eras, sobre E1 a E3:
 *
 *  - CUCHILLO LIMPIO (Bronce): quien lo sabe saca la punta clavada (la clase "punta" deja de quedar sin su tratamiento)
 *    y, con una herida de brazo o pierna cuya fiebre no cede en 12 horas, la colonia pregunta con la carta de dos
 *    caminos de E9 (David la aprobó el 24 de diciembre): "Si se corta: a de cada 100 mueren y queda sin la pierna. Si
 *    no: b de cada 100 mueren de la fiebre". Cortar quita la fiebre y deja la secuela (cojera o mano); el riesgo del corte
 *    sale de la atención de quien corta, y es 0 donde la dificultad no mata por desatención (calmo).
 *  - SACAR LA SANGRE MALA (Bronce, saber equivocado y raro, aprobado ese día): quien lo sabe sangra al febril que
 *    atiende: la atención baja un grado (la sangría borra lo bueno de la atención de la fiebre) y la convalecencia dura
 *    un día más. Cuando mueren tres sangrados y hay un curandero de medicina 6, se abre "La sangre no se saca"
 *    (`exponer`, con la métrica `sangrados_muertos` del saber); sabida, nadie vuelve a sangrar y la crónica guarda quién
 *    la desmintió y a quiénes vio morir.
 *  - PATA DE ROBLE (Bronce): el cojo recibe una pierna de madera de quien la sabe tallar (dos haces de leña); anda sin
 *    muleta (se ve en 3D: `SEC_PATA` de tres/modelos/secuelas.ts).
 *  - MANO DE BRONCE (Hierro), CASA DE CURAR (Gremios) y EL LIBRO DEL QUE CURA (Pólvora): sus saberes siguen en
 *    SABER_FUTURO hasta que su era esté en ERAS (lo hace otra rama); aquí ya funcionan con la clave abierta o, en las
 *    pruebas, dados (`darE6`). La mano se cuela de un lingote de bronce (10a) por quien sabe fundir; la casa de curar
 *    hace jabón de ceniza y grasa (+5 de remedio) y pide una cama de curar cada 8 enanos; el libro enseña cada 5 días un
 *    saber de curar que la colonia sabe a alguien de medicina que no lo tiene, sin maestro.
 *
 * Determinismo: azar solo del flujo "enfermeria" y solo al cortar donde el corte puede matar. Estado en la clave `e6`
 * del bloque "enfermeria", solo si hay algo (sin E6 en juego el bloque es el de antes byte a byte, mismo `stateHash`).
 * Costo: con la clave de amputar abierta, una vuelta por los heridos con fiebre en la pasada de E1 (cada hora); lo demás
 * una vez por día.
 */
import { Activity, Tier } from "../agents";
import type { Sim, Command } from "../sim";
import { People } from "../people";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import type { Injury } from "../events/state";
import { feverRisk } from "../events/heridas";
import { saberOf } from "../saber";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf } from "../systems/vista";
import { vistaGanchos } from "../systems/vista-ganchos";
import { SKILL_ARTESANIA, SKILL_MEDICINA } from "../systems/worktypes";
import { metalOf } from "../metal";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { AMPUTAR, CLAVE_E6, E6, GRADO_NOMBRE, HECHO, PROTESIS, SABER_CURAR_FUTURO, SANGRIA } from "../../content/enfermeria";
import { FLUJO_ENFERMERIA, PUNTOS, gradoDe, type Atencion, type ClaseHerida } from "./api";
import type { Lugar, Tratamiento0 } from "./atencion";
import type { Tratamientos } from "./tratar";
import { amputarRiesgo, conCuchillo, enPierna, secuelasConProtesis, SEC_PATA, SEC_MANO_BRONCE } from "./tratar";

const DIA = TICKS_PER_DAY;
const HORA = Math.floor(DIA / 24);

const idx = (id: string) => DESCUBRIMIENTOS.findIndex((d) => d.id === id);
const IDX_CUCHILLO = idx("cuchillo_limpio");
const IDX_SANGRIA = idx("sangria");
const IDX_DESMENTIDA = idx("sangre_no_se_saca");
const IDX_PATA = idx("pata_roble");
const IDX_HERVIDA = idx("agua_hervida");
const IDX_FUNDICION = idx("fundicion");
/** Los saberes de curar que el libro puede enseñar (en este orden). */
const CURAR_LIBRO = ["hierba_herida", "hueso_derecho", "hilo_carne", "agua_hervida", "mirar_antes", "cuchillo_limpio", "sangre_no_se_saca"].map(idx).filter((d) => d >= 0);

/** Lo que E6 necesita de la enfermería de E1 (sin importar su clase). */
export interface EnfermeriaE6 {
  readonly sim: Sim;
  readonly e2: Tratamientos;
  readonly muerte: { dif: () => { muerteDesatencion: boolean } };
  readonly rec: Map<number, { qf: number; a: Atencion | null }>;
  lugarEn(i: number): Lugar;
  activar(): void;
  version: number;
}

/** El estado guardado (clave `e6` del bloque "enfermeria"). */
export interface GuardadoE6 {
  /** Cartas de cortar: [persona, carta, tick de la fiebre, pierna 0/1, decisión 0 espera, 1 cortar, 2 no, 3 pasó]. */
  amp: number[][];
  /** Sangrados que todavía pelean la fiebre: [persona, quien sangró, tick]. */
  sang: number[][];
  /** Sangrados que murieron (personas), quien lo desmintió (−1) y si ya se abrió la línea. */
  muertos: number[];
  des: number;
  abierta: number;
  /** Prótesis: [persona, autor, día]. */
  patas: number[][];
  manos: number[][];
  /** Cortes hechos: [persona, pierna 0/1, quien, día]. */
  cortes: number[][];
  jabon: number;
  libro: number;
  dados: string[];
  dichos: number;
}

const D_JABON = 1,
  D_PATA = 2,
  D_LIBRO = 4,
  D_CORTE = 8;

interface Amp {
  p: number;
  card: number;
  f: number;
  pierna: number;
  dec: number;
}

const modulos = new WeakMap<Sim, ErasE6>();
/** El tramo E6 de una partida (con la enfermería instalada). */
export function erasE6Of(sim: Sim): ErasE6 | undefined {
  return modulos.get(sim);
}

export class ErasE6 {
  amp: Amp[] = [];
  sang = new Map<number, { q: number; t: number }>();
  muertos: number[] = [];
  des = -1;
  abierta = 0;
  patas = new Map<number, { autor: number; dia: number }>();
  manos = new Map<number, { autor: number; dia: number }>();
  cortes: { p: number; pierna: number; quien: number; dia: number }[] = [];
  jabon = 0;
  libro = 0;
  /** Saberes de las eras 4 a 6 dados en las pruebas mientras su era no exista (`darE6`). */
  dados = new Set<string>();
  dichos = 0;

  constructor(readonly e: EnfermeriaE6) {}

  private get sim(): Sim {
    return this.e.sim;
  }
  private get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }
  private agentOf(p: number): number {
    const ag = this.sim.agents;
    const a = this.people?.agentOf[p] ?? -1;
    return a >= 0 && a < ag.count && ag.nameId[a] === p && ag.activity[a] !== Activity.Dead ? a : -1;
  }
  private nombre(p: number): string {
    return (p >= 0 ? (this.sim.names[p] ?? "Alguien") : "Alguien").split(" ")[0];
  }
  private conoce(p: number, d: number): boolean {
    return d >= 0 && (saberOf(this.sim)?.knows(p, d) ?? false);
  }
  private cambio(): void {
    this.e.activar();
    this.e.version++;
  }

  /** ¿La colonia sabe el saber `id` de E6? (su clave abierta o, los de las eras 4 a 6, dado en una prueba). */
  sabe(id: string): boolean {
    return this.dados.has(id) || this.sim.saber?.unlocked(CLAVE_E6[id] ?? id) === true;
  }
  /** ¿Hay algo que guardar? */
  hay(): boolean {
    return (
      this.amp.length > 0 || this.sang.size > 0 || this.muertos.length > 0 || this.des >= 0 || this.patas.size > 0 || this.manos.size > 0 ||
      this.cortes.length > 0 || this.jabon > 0 || this.libro > 0 || this.dados.size > 0 || this.dichos !== 0
    );
  }
  /** Una cama de curar cada tantos enanos: con la casa de curar, más camas. */
  enanosPorCama(base: number): number {
    return this.sabe("casa_curar") ? Math.min(base, E6.enanosPorCama) : base;
  }

  /** Las pruebas: la colonia sabe estos saberes de las eras 4 a 6 (siguen en SABER_FUTURO). */
  dar(ids: readonly string[]): void {
    for (const id of ids) if (SABER_CURAR_FUTURO.includes(id)) this.dados.add(id);
    this.cambio();
  }

  // ---------------------------------------------------------------- atender (la costura `Enfermeria.tratar` y lo hecho)

  /** Lo que E6 cambia del tratamiento elegido: sacar la punta con el cuchillo limpio y el jabón de la casa de curar. */
  tratar(quien: number, clase: ClaseHerida | null, el: Tratamiento0): Tratamiento0 {
    let out = el;
    if (clase === "punta" && this.conoce(quien, IDX_CUCHILLO)) out = conCuchillo(out);
    if (this.jabon > 0 && this.sabe("casa_curar")) out = { ...out, remedio: Math.min(PUNTOS.remedio, out.remedio + E6.jabonRemedio), jabon: true } as Tratamiento0;
    return out;
  }

  /**
   * Terminó una atención de herida (E1 ya anotó la atención `at` y la de la fiebre en `r.qf`): gasta el jabón, la
   * primera punta sacada y, si quien atiende cree en la sangría y la herida tiene fiebre, la sangría.
   */
  atendido(p: number, i: Injury, r: { qf: number }, at: Atencion, el: Tratamiento0, agente: number): void {
    const sim = this.sim;
    const quien = at.quien;
    const pos = agente >= 0 ? sim.agents.pos[agente] : -1;
    if ((el as { jabon?: boolean }).jabon && this.jabon > 0) {
      this.jabon--;
      this.cambio();
    }
    if (el.trat.includes("sacar")) vistaGanchos(sim)?.usar("cuchillo_limpio", agente, pos);
    if (i.f === undefined || !this.conoce(quien, IDX_SANGRIA) || this.sim.saber?.unlocked("sangre_limpia") === true) return;
    // La sangría: un grado menos de atención; lo bueno de la atención de la fiebre se pierde con la sangre.
    at.puntos = Math.max(0, at.puntos - E6.sangriaPena);
    at.grado = gradoDe(at.puntos);
    at.causas = [at.causas[0] ?? SANGRIA.causa(this.nombre(quien)), SANGRIA.causa(this.nombre(quien))].slice(0, 2);
    if (at.causas[0] === at.causas[1]) at.causas.length = 1;
    at.trat = [...(at.trat ?? []), "sangrar"];
    at.hecho = [...at.hecho, HECHO.sangrar];
    r.qf = Math.min(r.qf, at.puntos);
    i.q = at.puntos;
    i.u += E6.sangriaDias * DIA;
    if (!this.sang.has(p)) this.sang.set(p, { q: quien, t: sim.tick });
    sim.say(SANGRIA.dice(this.nombre(quien), sim.names[p] ?? "alguien"));
    vistaGanchos(sim)?.usar("sangria", agente, pos);
    this.cambio();
  }

  // ---------------------------------------------------------------- cada hora (la pasada de E1)

  pasada(): void {
    if (this.amp.length || this.sim.saber?.unlocked("amputar")) this.cartasCortar();
    if (this.sang.size) this.mirarSangrados();
    if (this.muertos.length >= E6.desmentidaMuertos || this.abierta) this.desmentida();
  }

  /** La carta de cortar para salvar (E9): fiebre en un brazo o una pierna que no cede y alguien que sabe cortar. */
  private cartasCortar(): void {
    const sim = this.sim;
    const ev = eventsOf(sim);
    if (!ev) return;
    const inj = ev.state.injuries;
    const now = sim.tick;
    // Lo que ya se preguntó: si la fiebre pasó, la carta se va sola (la pregunta ya no tiene sentido).
    for (const a of this.amp.slice()) {
      const i = inj.get(a.p);
      const sigue = !!i && i.f === a.f && this.agentOf(a.p) >= 0;
      if (sigue) continue;
      if (a.dec === 0) {
        const k = sim.cards.findIndex((c) => c.id === a.card);
        if (k >= 0) sim.cards.splice(k, 1);
        if (this.agentOf(a.p) >= 0) sim.say(AMPUTAR.tarde(this.nombre(a.p)));
      }
      this.amp.splice(this.amp.indexOf(a), 1);
      this.e.version++;
    }
    if (!sim.saber?.unlocked("amputar")) return;
    for (const [p, i] of inj) {
      if (i.f === undefined || i.g < 1 || i.u <= now || now - i.f < E6.ampEsperaHoras * HORA) continue;
      if (this.amp.some((a) => a.p === p)) continue;
      const pierna = enPierna(i.k ?? null, p);
      if (pierna < 0) continue;
      const a = this.agentOf(p);
      if (a < 0 || sim.agents.tier[a] !== Tier.Detailed) continue;
      const c = this.cirujano(p);
      if (c < 0) continue;
      const riesgo = this.riesgoCorte(c, p);
      const lethal = !ev.ctx.safetyNet && ev.ctx.dureza.eventosMatan;
      const fiebre = lethal ? feverRisk(ev.ctx, p).pct : 0;
      const n = this.nombre(p);
      const card = sim.addCard({
        title: AMPUTAR.titulo(n, pierna === 1),
        text: AMPUTAR.texto(sim.names[p] ?? n, this.nombre(c), pierna === 1, riesgo, fiebre),
        options: [...AMPUTAR.opciones],
        gravity: "mala",
        personId: p,
        cause: i.o || AMPUTAR.causa,
        source: "enfermeria:amputar",
        auto: 1,
      });
      this.amp.push({ p, card, f: i.f, pierna, dec: 0 });
      this.cambio();
    }
  }

  /** El que corta: quien sabe el cuchillo limpio, sano, adulto, con más medicina (empates: el orden de los colonos). */
  private cirujano(p: number): number {
    const sim = this.sim;
    const people = this.people;
    if (!people) return -1;
    const ag = sim.agents;
    ag.tierLists();
    let best = -1,
      bl = -1;
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      const x = ag.nameId[a];
      if (x === p || ag.activity[a] === Activity.Dead || people.ageOf(x) < 16 || eventsOf(sim)?.ctx.injured(x)) continue;
      if (!this.conoce(x, IDX_CUCHILLO)) continue;
      const l = people.skillLevel(x, SKILL_MEDICINA);
      if (l > bl) (bl = l), (best = x);
    }
    return best;
  }

  /** Los puntos del corte (mano, saber, lugar donde está el herido, agua hervida, jabón) y su riesgo en %. */
  private puntosCorte(c: number, p: number): number {
    const people = this.people;
    const a = this.agentOf(p);
    const l = a >= 0 ? this.e.lugarEn(this.sim.agents.pos[a]) : { cama: false, limpia: false, agua: false, luz: false, limpio: false };
    const mano = Math.min(PUNTOS.mano, (people?.skillLevel(c, SKILL_MEDICINA) ?? 0) * PUNTOS.manoPorNivel);
    const lugar = (l.cama && l.limpia ? PUNTOS.cama : 0) + (l.agua ? PUNTOS.agua : 0) + (l.luz ? PUNTOS.luz : 0) + (l.limpio ? PUNTOS.limpio : 0);
    const remedio = (this.conoce(c, IDX_HERVIDA) && l.agua && l.luz ? PUNTOS.hervida : 0) + (this.jabon > 0 && this.sabe("casa_curar") ? E6.jabonRemedio : 0);
    return Math.min(100, mano + PUNTOS.saber + lugar + remedio);
  }
  private riesgoCorte(c: number, p: number): number {
    return this.e.muerte.dif().muerteDesatencion ? amputarRiesgo(this.puntosCorte(c, p)) : 0;
  }

  /** La respuesta a la carta de cortar. */
  choose(card: number, option: number): void {
    const a = this.amp.find((x) => x.card === card);
    if (!a || a.dec !== 0) return;
    const sim = this.sim;
    const i = eventsOf(sim)?.state.injuries.get(a.p);
    if (!i || i.f !== a.f || this.agentOf(a.p) < 0) {
      a.dec = 3;
      sim.say(AMPUTAR.tarde(this.nombre(a.p)));
      this.cambio();
      return;
    }
    if (option !== 0) {
      a.dec = 2;
      sim.say(AMPUTAR.noSe(this.nombre(a.p)));
      this.cambio();
      return;
    }
    const c = this.cirujano(a.p);
    if (c < 0) {
      a.dec = 3;
      sim.say(AMPUTAR.sinQuien(this.nombre(a.p)));
      this.cambio();
      return;
    }
    a.dec = 1;
    this.cortar(a.p, i, a.pierna === 1, c);
    this.cambio();
  }

  private cortar(p: number, i: Injury, pierna: boolean, c: number): void {
    const sim = this.sim;
    const ev = eventsOf(sim)!;
    const pts = this.puntosCorte(c, p);
    const riesgo = this.riesgoCorte(c, p);
    const ac = this.agentOf(c);
    const ap = this.agentOf(p);
    const pos = ap >= 0 ? sim.agents.pos[ap] : -1;
    const g = GRADO_NOMBRE[gradoDe(pts)];
    if (this.jabon > 0 && this.sabe("casa_curar")) this.jabon--;
    this.people?.addXp(c, SKILL_MEDICINA, 40);
    vistaGanchos(sim)?.usar("cuchillo_limpio", ac, pos);
    // El corte mata solo donde la dificultad mata por desatención (calmo: riesgo 0, sin tirar el azar).
    if (riesgo > 0 && sim.stream(FLUJO_ENFERMERIA).int(100) < riesgo && ev.ctx.hooks.kill && ap >= 0) {
      ev.state.injuries.delete(p);
      ev.ctx.hooks.kill(ap, "sus heridas", AMPUTAR.murio(this.nombre(c), pierna, g));
      return;
    }
    // Vive: la fiebre se va con lo cortado; queda la secuela (sin la pierna, cojea; sin la mano, la mano) y el reposo.
    delete i.f;
    delete i.w;
    i.u = Math.max(i.u, sim.tick + E6.ampDias * DIA);
    const k = pierna ? "cojera" : "mano";
    const e2 = this.e.e2;
    e2.r.delete(p); // lo que E2 iba a decidir al sanar ya se decidió aquí
    if (!e2.secs.some((s) => s.p === p && s.k === k)) e2.secs.push({ p, k, dia: Math.floor(sim.tick / DIA) + 1, mu: -1 });
    const dia = Math.floor(sim.tick / DIA) + 1;
    this.cortes.push({ p, pierna: pierna ? 1 : 0, quien: c, dia });
    const x = AMPUTAR.corto(this.nombre(c), sim.names[p] ?? "alguien", pierna);
    sim.say(x);
    addMoodThought(ev.ctx, p, AMPUTAR.pensamiento(pierna), -8, 60 * DIA);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: c, b: p, s: "enfermeria:amputar", x });
    this.dichos |= D_CORTE;
  }

  // ---------------------------------------------------------------- la sangría y su desmentida

  /** Los sangrados: quien venció la fiebre sale de la cuenta; quien murió entra en la de la desmentida. */
  private mirarSangrados(): void {
    const sim = this.sim;
    const people = this.people;
    const inj = eventsOf(sim)?.state.injuries;
    for (const [p] of this.sang) {
      const muerto = !!people && p < people.deathTick.length && people.deathTick[p] > 0;
      if (muerto) {
        this.sang.delete(p);
        if (!this.muertos.includes(p)) this.muertos.push(p);
        this.cambio();
        continue;
      }
      const i = inj?.get(p);
      if (this.agentOf(p) < 0 || !i || i.f === undefined) {
        this.sang.delete(p);
        this.cambio();
      }
    }
  }

  /** Tres sangrados muertos y un curandero de mano larga: se abre "La sangre no se saca"; sabida, se dice quién. */
  private desmentida(): void {
    const sim = this.sim;
    const s = saberOf(sim);
    if (!s || IDX_DESMENTIDA < 0) return;
    const ns = this.muertos.slice(0, E6.desmentidaMuertos).map((p) => this.nombre(p)).join(", ");
    if (this.des < 0 && this.sim.saber?.unlocked("sangre_limpia") === true) {
      // Quien la dijo: un portador vivo (el de más medicina).
      const people = this.people;
      const ag = sim.agents;
      ag.tierLists();
      let best = -1,
        bl = -1;
      for (let q = 0; q < ag.n0Count; q++) {
        const x = ag.nameId[ag.n0[q]];
        if (ag.activity[ag.n0[q]] === Activity.Dead || !this.conoce(x, IDX_DESMENTIDA)) continue;
        const l = people?.skillLevel(x, SKILL_MEDICINA) ?? 0;
        if (l > bl) (bl = l), (best = x);
      }
      if (best < 0) return;
      this.des = best;
      const D = SANGRIA.desmentida;
      const x = D.texto(sim.names[best] ?? "Alguien", ns);
      sim.addCard({ title: D.titulo, text: x, options: [], gravity: "buena", personId: best, cause: D.causa, source: "enfermeria:desmentida" });
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: best, s: "enfermeria:desmentida", x });
      this.sang.clear();
      this.cambio();
      return;
    }
    if (this.abierta || this.des >= 0 || this.muertos.length < E6.desmentidaMuertos) return;
    // Hace falta quien lo vea: alguien vivo de medicina 6 o más.
    const people = this.people;
    if (!people) return;
    const ag = sim.agents;
    ag.tierLists();
    let hay = false;
    for (let q = 0; q < ag.n0Count && !hay; q++) {
      const a = ag.n0[q];
      if (ag.activity[a] !== Activity.Dead && people.skillLevel(ag.nameId[a], SKILL_MEDICINA) >= E6.desmentidaMedicina) hay = true;
    }
    if (!hay) return;
    const r = s.exponer("sangre_no_se_saca", E6.desmentidaExpone, SANGRIA.desmentida.porque(ns));
    if (r === "abierta" || r === "adelanta" || r === "sabido") {
      this.abierta = 1;
      this.cambio();
    }
  }

  // ---------------------------------------------------------------- una vez por día

  delDia(): void {
    const ex = this.e2Secs();
    if (ex.cojos.length && this.sabe("pata_roble")) this.tallarPata(ex.cojos);
    if (ex.mancos.length && this.sabe("mano_bronce")) this.colarMano(ex.mancos);
    if (this.sabe("casa_curar")) this.hacerJabon();
    if (this.sabe("libro_cura")) this.leerLibro();
  }

  private e2Secs(): { cojos: number[]; mancos: number[] } {
    const cojos: number[] = [],
      mancos: number[] = [];
    for (const s of this.e.e2.secs) {
      if (this.agentOf(s.p) < 0) continue;
      if (s.k === "cojera" && !this.patas.has(s.p)) cojos.push(s.p);
      else if (s.k === "mano" && !this.manos.has(s.p)) mancos.push(s.p);
    }
    return { cojos, mancos };
  }

  /** El de mejor mano (artesanía) que cumple `ok`, adulto y sano, distinto de `p`; −1 si nadie. */
  private mejorMano(p: number, ok: (x: number) => boolean): number {
    const sim = this.sim;
    const people = this.people;
    if (!people) return -1;
    const ag = sim.agents;
    ag.tierLists();
    let best = -1,
      bl = -1;
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      const x = ag.nameId[a];
      if (x === p || ag.activity[a] === Activity.Dead || people.ageOf(x) < 16 || !ok(x)) continue;
      const l = people.skillLevel(x, SKILL_ARTESANIA);
      if (l > bl) (bl = l), (best = x);
    }
    return best;
  }

  /** La pata de roble (E8, E-V6): la talla quien sabe, de dos haces de leña; una por día. */
  private tallarPata(cojos: number[]): void {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    if (!sa || sa.fuel < E6.pataLena) return;
    const p = cojos[0];
    const autor = this.mejorMano(p, (x) => this.conoce(x, IDX_PATA));
    if (autor < 0) return;
    sa.fuel -= E6.pataLena;
    this.patas.set(p, { autor, dia: Math.floor(sim.tick / DIA) + 1 });
    const x = PROTESIS.pata(this.nombre(autor), sim.names[p] ?? "alguien");
    sim.say(x);
    const a = this.agentOf(autor);
    vistaGanchos(sim)?.usar("pata_roble", a, a >= 0 ? sim.agents.pos[a] : -1);
    if (!(this.dichos & D_PATA)) {
      this.dichos |= D_PATA;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: autor, b: p, s: "enfermeria:pata", x });
    }
    this.cambio();
  }

  /** La mano de bronce (Hierro): la cuela quien sabe fundir, de un lingote de bronce guardado (10a); una por día. */
  private colarMano(mancos: number[]): void {
    const sim = this.sim;
    const mo = metalOf(sim);
    if (!mo) return;
    const k = mo.lingotes.bronce >= E6.manoLingote ? "bronce" : mo.lingotes.bronce_gris >= E6.manoLingote ? "bronce_gris" : null;
    if (!k) return;
    const p = mancos[0];
    const autor = this.mejorMano(p, (x) => this.conoce(x, IDX_FUNDICION));
    if (autor < 0) return;
    mo.lingotes[k] -= E6.manoLingote;
    mo.version++;
    const primera = this.manos.size === 0;
    this.manos.set(p, { autor, dia: Math.floor(sim.tick / DIA) + 1 });
    const x = PROTESIS.mano(this.nombre(autor), sim.names[p] ?? "alguien");
    sim.say(x);
    if (primera) {
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: autor, b: p, s: "enfermeria:mano_bronce", x });
      const a = this.agentOf(autor);
      vistaOf(sim)?.momentoOtro("mano_bronce", PROTESIS.manoMomento.nombre, PROTESIS.manoMomento.tira(this.nombre(autor), this.nombre(p)), autor, a >= 0 ? sim.agents.pos[a] : -1);
    }
    this.cambio();
  }

  /** La casa de curar (Gremios): jabón de ceniza (un haz de leña) y grasa (una ración asada), hasta llenar la repisa. */
  private hacerJabon(): void {
    const sa = stoneAgeOf(this.sim);
    if (!sa || this.jabon >= E6.jabonMax || sa.fuel < 1 || sa.cooked < 1) return;
    sa.fuel--;
    sa.cooked--;
    this.jabon++;
    if (!(this.dichos & D_JABON)) {
      this.dichos |= D_JABON;
      this.sim.say(PROTESIS.jabon(this.jabon));
    }
    this.cambio();
  }

  /** El libro del que cura (Pólvora): cada tantos días alguien de medicina aprende un saber de curar sin maestro. */
  private leerLibro(): void {
    const sim = this.sim;
    const s = saberOf(sim);
    const people = this.people;
    if (!s || !people || sim.tick - this.libro < E6.libroDias * DIA) return;
    const ag = sim.agents;
    ag.tierLists();
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      const x = ag.nameId[a];
      if (ag.activity[a] === Activity.Dead || people.ageOf(x) < 16 || people.skillLevel(x, SKILL_MEDICINA) < 1) continue;
      for (const d of CURAR_LIBRO) {
        if (!s.has(DESCUBRIMIENTOS[d].id) || s.knows(x, d)) continue;
        s.darSaber(x, d);
        this.libro = sim.tick;
        const t = PROTESIS.libro(sim.names[x] ?? "Alguien", DESCUBRIMIENTOS[d].name);
        sim.say(t);
        if (!(this.dichos & D_LIBRO)) {
          this.dichos |= D_LIBRO;
          sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: x, s: "enfermeria:libro", x: t });
        }
        this.cambio();
        return;
      }
    }
  }

  // ---------------------------------------------------------------- lo que se ve

  /** Las secuelas para la vista 3D con las prótesis: pata de roble (sin muleta) y mano de bronce. */
  secuelasVista(base: number[]): number[] {
    if (!this.patas.size && !this.manos.size) return base;
    const pr = new Map<number, number>();
    for (const p of this.patas.keys()) {
      const a = this.agentOf(p);
      if (a >= 0) pr.set(a, SEC_PATA);
    }
    for (const p of this.manos.keys()) {
      const a = this.agentOf(p);
      if (a >= 0 && !pr.has(a)) pr.set(a, SEC_MANO_BRONCE);
    }
    return secuelasConProtesis(base, pr);
  }

  // ---------------------------------------------------------------- guardado

  guardar(): GuardadoE6 {
    return {
      amp: this.amp.map((a) => [a.p, a.card, a.f, a.pierna, a.dec]),
      sang: [...this.sang].map(([p, s]) => [p, s.q, s.t]),
      muertos: this.muertos.slice(),
      des: this.des,
      abierta: this.abierta,
      patas: [...this.patas].map(([p, x]) => [p, x.autor, x.dia]),
      manos: [...this.manos].map(([p, x]) => [p, x.autor, x.dia]),
      cortes: this.cortes.map((c) => [c.p, c.pierna, c.quien, c.dia]),
      jabon: this.jabon,
      libro: this.libro,
      dados: [...this.dados].sort(),
      dichos: this.dichos,
    };
  }

  cargar(o: unknown): void {
    this.amp = [];
    this.sang.clear();
    this.muertos = [];
    this.des = -1;
    this.abierta = 0;
    this.patas.clear();
    this.manos.clear();
    this.cortes = [];
    this.jabon = this.libro = this.dichos = 0;
    this.dados.clear();
    if (!o || typeof o !== "object") return;
    const g = o as Partial<GuardadoE6>;
    const n = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x | 0 : d);
    const filas = (v: unknown, k: number) => (Array.isArray(v) ? (v as unknown[]).filter((x): x is number[] => Array.isArray(x) && x.length >= k) : []);
    for (const x of filas(g.amp, 5)) this.amp.push({ p: n(x[0]), card: n(x[1]), f: n(x[2]), pierna: n(x[3]) & 1, dec: n(x[4]) & 3 });
    for (const x of filas(g.sang, 3)) this.sang.set(n(x[0]), { q: n(x[1], -1), t: n(x[2]) });
    if (Array.isArray(g.muertos)) for (const p of g.muertos) if (typeof p === "number") this.muertos.push(p | 0);
    this.des = n(g.des, -1);
    this.abierta = n(g.abierta) & 1;
    for (const x of filas(g.patas, 3)) this.patas.set(n(x[0]), { autor: n(x[1], -1), dia: n(x[2]) });
    for (const x of filas(g.manos, 3)) this.manos.set(n(x[0]), { autor: n(x[1], -1), dia: n(x[2]) });
    for (const x of filas(g.cortes, 4)) this.cortes.push({ p: n(x[0]), pierna: n(x[1]) & 1, quien: n(x[2], -1), dia: n(x[3]) });
    this.jabon = Math.max(0, Math.min(E6.jabonMax, n(g.jabon)));
    this.libro = n(g.libro);
    if (Array.isArray(g.dados)) for (const id of g.dados) if (typeof id === "string" && SABER_CURAR_FUTURO.includes(id)) this.dados.add(id);
    this.dichos = n(g.dichos);
  }
}

/**
 * Lo que E6 engancha al instalarse la enfermería: la respuesta a la carta de cortar y la métrica de los sangrados
 * muertos (la condición de "La sangre no se saca"). Solo mira: sin carta ni sangrados, nada cambia.
 */
export function instalarErasE6(sim: Sim, e6: ErasE6): void {
  modulos.set(sim, e6);
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") e6.choose(c.card, c.option);
  });
  saberOf(sim)?.metricaExtra.set("sangrados_muertos", () => e6.muertos.length);
}

/** Pruebas: la colonia sabe estos saberes de curar de las eras 4 a 6 (siguen en SABER_FUTURO mientras su era no exista). */
export function darE6(sim: Sim, ids: readonly string[] = SABER_CURAR_FUTURO): ErasE6 {
  const e6 = erasE6Of(sim);
  if (!e6) throw new Error("La enfermería no está instalada (registerSystems con enfermeria: false).");
  e6.dar(ids);
  return e6;
}
