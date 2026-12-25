/**
 * "Magia y dioses", tramo MD2: Ruego, Marcas y Vigilia (docs/diseno.md, "La magia: fuentes, mecánica y precio", fichas
 * M1 a M3, "Lo desquiciado" punto 2 y "Ficha de vista MD2"; decisión "MD2" de docs/decisiones.md).
 *
 *  - DON (sensibilidad 0..100, puro): sale de la semilla y la persona, más alto en los soñadores y los devotos; desde
 *    `DON_SUFICIENTE` (60) se puede usar lo arcano (más o menos uno de cada cuatro).
 *  - HONDURA (0..100, guardada solo de quien usó algo): sube con cada uso (la de su técnica), baja 5 por día de
 *    descanso; solos nunca pasan de 60; desde 60 "Le pesa lo hondo"; una orden del jugador la puede subir más (la carta
 *    lo dice) y desde 85 puede perder la cabeza (la crisis de siempre de people/).
 *  - LAS TÉCNICAS SON SABER (dominio "arcano" al final de content/saber.ts). Ninguna se indaga mientras la colonia no
 *    la vio: `Saber.arcanoAbre` las abre cuando se EXPONEN (un dios despierta: "La palabra que pide"; alguien con don
 *    pasa junto a un lugar de poder hallado: "Velar"; alguien con don graba la piedra: "La marca tallada"; las runas,
 *    con la era del Bronce). Ese es el primer uso.
 *  - EL AJUSTE "¿Cuánto usan lo arcano?": Nada / Lo de siempre / Cuando aprieta (orden `{type:"magia", act:"ajuste"}`).
 *  - RUEGO: quien sabe la palabra le pide a un dios despierto (`DiosesApi.pedir`, MD1) el favor que hace falta, uno por
 *    estación y dios, solo si el dios puede (poder ≥ 30) y quiere (favor ≥ 0, sin ofensa avisada).
 *  - MARCAS (marcas.ts) y LUGARES DE PODER (lugares.ts) con la VIGILIA: velar solo una noche adelanta su indagación
 *    un día; la vigilia larga la pide el jugador desde la ficha ("Que vele", orden `{act:"vigilia"}`) con su carta.
 *  - DESBORDES (lo desquiciado, flujo propio "magia-desborde": cambiar `desbordePct` no mueve lo demás): cada uso saca
 *    UN número; la probabilidad crece con la hondura, baja con la mano (el oficio de la técnica), se dobla en Caótico y
 *    se parte en Cuando aprieta. La carta dice después qué pesó. Lo que daña (la marca que se da vuelta) tiene SEÑAL
 *    antes (late al revés unos días, con la opción de borrarla). Nada de MD2 hiere ni mata.
 *  - LO QUE CONSULTAN LOS DEMÁS: `st.arcano` encadenado (derrumbe: firmeza; podrir: frescor; umbral: guarda;
 *    avisoExtra: la visión) y `MagiaHook` de la fase 9 (la guarda en la puerta).
 *
 * Mientras nada se expuso, este módulo solo mira (unas comparaciones por día) y no escribe nada: sin bloque, sin
 * flujos, sin azar de nadie. Bloque "magia" FORMAT 1 (JSON) desde el primer uso; flujo "magia" desde el primer uso
 * que lo pide, "magia-desborde" desde el primer uso que puede desbordarse. Se instala al final de `registerSystems`,
 * después de los dioses (su bloque, si nace en la partida, queda en el mismo lugar del archivo que al cargarlo).
 */
import type { Sim } from "../sim";
import type { Rng } from "../rng";
import { TICKS_PER_DAY, TICKS_PER_SEASON, DAYS_PER_SEASON, dateOf } from "../calendar";
import { Activity, Tier } from "../agents";
import { ESFERAS, type Esfera } from "../../content/types";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { MAGIA_MD2, DESBORDES, LUGARES_DEF, AJUSTE_ARCANO, TECNICAS } from "../../content/magia";
import { dificultadDe, type Dificultad, type DificultadId } from "../../content/dificultad";
import {
  MAGIA_BLOB, MAGIA_STREAM, MAGIA_DESBORDE_STREAM, DON_SUFICIENTE, HONDURA_SOLOS, HONDURA_PESA, HONDURA_CRISIS,
  HONDURA_DESCANSO, LUGARES_PODER, type AjusteArcano, type MagiaVista, type Escuela, type DesbordeK, type LugarPoderK,
} from "./api";
import { MagiaEstado, DESBORDES_LOG, type LanzadorG, type LugarG } from "./estado";
import { lugaresDeSemilla, hallado, distancia, type LugarSemilla } from "./lugares";
import { diaMarcas, responder, grabar, borrar, firmezaEn, hayFrescor, guardaEn, tarjetaMarcas, tramoDe, nombreMarca, fill, vetaCerca, SABER_MARCA, LLAVE_MARCA } from "./marcas";
import { saberOf, type SaberModule } from "../saber";
import { diosesOf, type Dioses } from "../dioses";
import { crisisDe, aplicarDobleFilo } from "../dioses/actos";
import { cadenaCorta, type Eslabon } from "../dioses/api";
import { loreOf } from "../lore";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import type { ArcanoGanchos } from "../events/state";
import { rarezasOf } from "../events/rarezas";
import { ganchoArcano } from "../events/rarezas/arcano";
import { HechoTipo } from "../cronica/api";
import { ganchosDe, type MagiaHook } from "../guerra/api";
import { exteriorOf } from "../exterior";
import { erasOf } from "../eras";
import { People } from "../people";
import { F, NUM_FACETS } from "../people/data";
import { construirOf } from "../systems/construir";
import { vistaOf } from "../systems/vista";
import { spoilageOf, keepPct } from "../systems/lugar";
import type { SystemsState } from "../systems/state";
import { enfermeriaOf } from "../enfermeria";
import { MAGIA_MD4 } from "../../content/magia";
import { diaMezcla, remedio, pedirBrebaje, elegirBrebaje, brebajePosible, velocidad, apartar, fichaMezcla, tarjetaMezcla, hayEsencia, ollaPos, SABER_OLLA, BREBAJE_IDX } from "./mezcla";
import { mirarCallada, pedirCallada, elegirCallada, fichaCallada, tarjetaCallada, SABER_CALLADA } from "./callada";

export { MagiaEstado } from "./estado";
import { crianzaOf } from "../criaturas/crianza";
import { MATERIALES } from "../../content/formas";

const DIA = TICKS_PER_DAY;
const ESF_INDEX = new Map<string, number>(ESFERAS.map((e, i) => [e, i]));
/** Oficios (SKILLS de people/api.ts): la mano de cada escuela. */
const SOCIAL = 6;
const HONDURA_DE = Object.fromEntries(TECNICAS.map((t) => [t.id, t.hondura])) as Record<string, number>;
/** Desborde: ‰ base, ‰ por hondura² / 50, ‰ menos por nivel de la mano, piso. */
const DES_BASE = 20;
const DES_MANO = 4;
const DES_PISO = 5;
/** Velar solo: como mucho cada tantos días por persona; velas por estación tras las que el lugar se cansa. */
const VELA_CADA = 4;
const VELAS_CANSA = 4;
/** Distancia a la que alguien con don "oye" un lugar de poder hallado. */
const OYE = 4;
/** Ids del saber de lo arcano. */
const ARCANOS = DESCUBRIMIENTOS.filter((d) => d.domain === "arcano").map((d) => d.id);
const IDX = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));

const nombre1 = (sim: Sim, p: number): string => (p >= 0 ? (sim.names[p] ?? "Alguien").split(" ")[0] : "la colonia");
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** Hash entero (para el don, puro). */
function h32(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 13;
  return h >>> 0;
}

/** Lo que la ficha muestra de lo arcano de una persona. */
export interface MagiaFicha {
  don: number;
  conDon: boolean;
  hondura: number;
  causa: string;
  sabe: string[];
  /** Puede pedirse su vigilia larga ("Que vele"). */
  velar: boolean;
  /** MD4: lo que obra en la persona (brebaje, si lo piden, si lo mudó, lo que sabe a medias, los años que envejeció). */
  obra?: string[];
  /** MD4: se le puede dar un brebaje ("Darle un brebaje"). */
  brebaje?: boolean;
}

/** Lo que la vista 3D (MD5) necesita de la magia del nivel visible (`Snapshot.tres.magia`). */
export interface MagiaFoto {
  /** Marcas: casilla, clase (índice de MARCAS), tramo (1..4; 5 = muerta), invertida (0/1), de a cuatro. */
  marcas: Int32Array;
  /** Lugares de poder hallados: casilla, clase (índice de LUGARES_PODER), estado (0 vivo, 1 cansado, 2 apagado), de a tres. */
  lugares: Int32Array;
  /** Quien usa lo arcano hoy: colono, hondura, pose (1 ruega, 2 vela, 3 marca; MD4: 4 cuece, 5 habla con un muerto), de a tres. */
  lanzadores: Int32Array;
  /** MD4: la olla (casilla de la hoguera, brebaje: índice de BREBAJES, silba 0/1), de a tres; vacío sin olla. */
  ollas?: Int32Array;
  /** MD4: colonos con ojos claros (tomó el brebaje del ojo o lo mudó un brebaje). */
  ojos?: Int32Array;
  /** MD4: muertos que hablan (casilla de la tumba, colono que habla o −1 si el muerto "no se va", persona del muerto), de a tres. */
  callados?: Int32Array;
  /** MD5: desbordes del último día: casilla, escuela (índice de ESCUELAS_FOTO), ticks que le quedan a la señal, de a tres. */
  desbordes?: Int32Array;
}

/** MD5: el orden de las escuelas en `MagiaFoto.desbordes` (los colores de la vista 3D van en este orden). */
export const ESCUELAS_FOTO: readonly Escuela[] = ["ruego", "marca", "vigilia", "mezcla", "callada"];

/** El panel 🗿 suma lo arcano (solo desde el primer uso). */
export interface MagiaPanel extends MagiaVista {
  nombres: Record<number, string>;
}

export class Magia {
  st: MagiaEstado;
  version = 0;
  readonly dif: Dificultad;
  readonly semilla: LugarSemilla[];
  private registrado = false;
  /** Pose de hoy por persona (para la foto): 1 ruega, 2 vela, 3 marca. No se guarda (dura el día). */
  private poses = new Map<number, [number, number]>();
  /** MD4: la Callada de hoy para la foto: [casilla de la tumba, colono, muerto, hasta (tick)]. No se guarda. */
  private charlas3d: [number, number, number, number][] = [];
  /** MD5: los desbordes que se ven un día en su casilla (casilla, escuela, hasta). No se guarda (es solo vista). */
  private fxDesborde: [number, number, number][] = [];

  constructor(readonly sim: Sim, dif: DificultadId | undefined, st?: MagiaEstado) {
    this.dif = dificultadDe(dif);
    this.semilla = lugaresDeSemilla(sim);
    this.st = st ?? new MagiaEstado();
    if (st) this.registrar();
  }

  // ---------------------------------------------------------------- lo que se lee de otros

  get dia(): number {
    return Math.floor(this.sim.tick / DIA) + 1;
  }
  get saber(): SaberModule | undefined {
    return saberOf(this.sim);
  }
  get dioses(): Dioses | undefined {
    return diosesOf(this.sim);
  }
  get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }
  get activo(): boolean {
    return this.registrado;
  }
  /** Usos (el flujo nace con el primero que lo pide). */
  get rng(): Rng {
    return this.sim.stream(MAGIA_STREAM);
  }
  get rngDesborde(): Rng {
    return this.sim.stream(MAGIA_DESBORDE_STREAM);
  }

  /** El bloque se registra con el primer uso (y al cargar uno). */
  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(MAGIA_BLOB, () => this.st.serialize());
  }

  nombre(p: number): string {
    return nombre1(this.sim, p);
  }

  /** Don de una persona (0..100). Puro: la semilla, la persona, su imaginación y su devoción. */
  don(p: number): number {
    const pe = this.people;
    if (!pe || p < 0) return 0;
    const base = Math.floor(((h32(this.sim.seed, p) % 100) * 70) / 100);
    const imag = pe.facet[p * NUM_FACETS + F.imaginacion] ?? 50;
    const devo = loreOf(this.sim)?.devotion(p) ?? 0;
    return clamp(base + Math.floor((imag * 15) / 100) + Math.floor((devo * 15) / 100), 0, 100);
  }

  /** ¿La colonia ya vio esta técnica? (lo consulta el saber para dejarla indagar). */
  abre(id: string): boolean {
    if (id === "runas_sostienen") return this.st.abiertos.includes("marca_tallada") && (erasOf(this.sim)?.st.era ?? 0) >= 2 /* MD7: las runas siguen en las eras de después del Bronce */;
    return this.st.abiertos.includes(id);
  }

  sabido(id: string): boolean {
    return !!this.saber?.has(id);
  }
  sabe(p: number, id: string): boolean {
    const s = this.saber;
    const d = IDX.get(id);
    return !!s && d !== undefined && s.knows(p, d);
  }

  /** Colonos N0 vivos por persona (para la Mezcla y la Callada). */
  vivosMap(): Map<number, number> {
    return this.vivos();
  }
  /** Abre una técnica (MD4 y otros tramos: la tablilla de un santuario, MD6). */
  exponerTecnica(id: string, p: number, porque: string): void {
    this.exponer(id, p, porque);
  }
  /** MD4: la pose de quien habla con un muerto, para la foto (dura un día). */
  charla(h: number, m: number, pos: number): void {
    const a = this.vivos().get(h);
    if (a !== undefined) this.charlas3d.push([pos, a, m, this.sim.tick + DIA]);
  }

  /** Colonos N0 vivos por persona (una vuelta por llamada; se arma solo cuando hace falta). */
  private vivos(): Map<number, number> {
    const ag = this.sim.agents;
    const out = new Map<number, number>();
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) out.set(ag.nameId[a], a);
    return out;
  }

  private descansando(p: number): boolean {
    const r = eventsOf(this.sim)?.ctx.st.rests.get(p);
    return (!!r && r.u > this.sim.tick) || !!this.people?.inBreak(p);
  }

  lanzador(p: number): LanzadorG | undefined {
    return this.st.lanzadores.find((l) => l.p === p);
  }
  hondura(p: number): number {
    return this.lanzador(p)?.h ?? 0;
  }

  /** ¿`p` puede usar `id` sola, subiendo `sube` sin pasar del tope de solos? */
  puede(p: number, id: string, sube: number, tope = HONDURA_SOLOS): boolean {
    if (p < 0 || !this.sabe(p, id) || this.don(p) < DON_SUFICIENTE || this.descansando(p)) return false;
    const pe = this.people;
    if (!pe || pe.dead[p]) return false;
    return this.hondura(p) + sube <= tope;
  }

  /** Quien usaría `id` ahora (el de más don; `prefiere` primero si puede), o -1. */
  elegir(id: string, sube: number, prefiere: number): number {
    if (prefiere >= 0 && this.puede(prefiere, id, sube)) return prefiere;
    let best = -1;
    let bd = -1;
    for (const [p] of this.vivos()) {
      if (!this.puede(p, id, sube)) continue;
      const d = this.don(p) - this.hondura(p);
      if (d > bd || (d === bd && p < best)) (bd = d), (best = p);
    }
    return best;
  }

  /** Un uso: sube la hondura de `p` con su causa. */
  usar(p: number, sube: number, que: string, de: string): void {
    let l = this.lanzador(p);
    if (!l) {
      l = { p, h: 0, dia: this.dia, que, de, marcas: [], vela: -1 };
      this.st.lanzadores.push(l);
    }
    l.h = clamp(l.h + sube, 0, 100);
    l.dia = this.dia;
    l.que = que;
    l.de = de;
    if (que === "marca") l.marcas = [...l.marcas.filter((d) => this.dia - d < 7), this.dia];
    const a = this.vivos().get(p);
    if (a !== undefined) this.poses.set(a, [que === "ruego" ? 1 : que === "marca" ? 3 : que === "mezcla" ? 4 : que === "callada" ? 5 : 2, this.sim.tick + DIA]);
    this.version++;
  }

  // ---------------------------------------------------------------- la primera vez, la crónica, los ganchos

  primera(id: string, titulo: string, texto: string, p: number, pos: number): void {
    if (this.st.primeras.includes(id)) return;
    this.st.primeras.push(id);
    vistaOf(this.sim)?.momentoOtro(id, titulo.slice(0, 32), texto.slice(0, 120), p, pos);
    this.sim.say(texto.slice(0, 120));
  }

  animoTodos(label: string, v: number, dias: number, solo?: readonly number[]): void {
    const ctx = eventsOf(this.sim)?.ctx;
    if (!ctx) return;
    const ps = solo ?? [...this.vivos().keys()];
    for (const p of ps) addMoodThought(ctx, p, label.slice(0, 40), v, Math.max(1, dias * DIA));
  }

  crisis(): boolean {
    const d = this.dioses;
    return !!d && crisisDe(d).cual !== null;
  }
  pudreHoy(): number {
    return spoilageOf(this.sim).loss;
  }

  /**
   * ¿Se desborda este uso? Saca SIEMPRE un número del flujo de desbordes (así su riesgo no mueve lo demás). Devuelve
   * lo que pesó (para la carta) o null.
   */
  desborde(esc: Escuela, p: number, mano: number, cansado: boolean): string[] | null {
    const h = this.hondura(p);
    const lv = this.people?.skillLevel(p, mano) ?? 0;
    let pm = Math.max(DES_PISO, DES_BASE + Math.floor((h * h) / 50) - lv * DES_MANO);
    pm = Math.floor((pm * this.dif.desbordePct) / 100);
    if (this.st.ajuste === "aprieta") pm = Math.floor(pm / 2);
    if (cansado) pm = Math.floor((pm * 3) / 2);
    void esc;
    if (this.rngDesborde.int(1000) >= pm) return null;
    const D = MAGIA_MD2.desborde;
    const pesa = [fill(D.pesoHondura, { n: h }), lv < 3 ? D.manoTorpe : lv >= 8 ? D.manoFirme : ""];
    if (cansado) pesa.push(D.cansado);
    if (this.dif.desbordePct > 100) pesa.push(D.caotico);
    return pesa.filter(Boolean);
  }

  /** La carta, la crónica, el registro y el gancho de los sucesos raros de un desborde. */
  contarDesborde(esc: Escuela, k: DesbordeK, p: number, lugar: number, texto: string, pesa: string[], titulo: string = MAGIA_MD2.desborde.titulo, grav: "mala" | "neutra" | "buena" = "mala"): void {
    const sim = this.sim;
    const pesaron = fill(MAGIA_MD2.desborde.pesaron, { lista: pesa.join(", ") });
    const cadena: Eslabon[] = cadenaCorta([
      { hecho: sim.tick, causa: fill(TECNICA_CAUSA[esc], { "a.nombre": this.nombre(p) }).slice(0, 120) },
      { hecho: sim.tick, causa: pesaron.slice(0, 120) },
      { hecho: sim.tick, causa: texto.slice(0, 120) },
    ]);
    this.st.stats.desbordes++;
    if (lugar >= 0) {
      this.fxDesborde = this.fxDesborde.filter((x) => x[2] > sim.tick).slice(-7);
      this.fxDesborde.push([lugar, ESCUELAS_FOTO.indexOf(esc), sim.tick + DIA]);
    }
    this.st.desbordes.push({ dia: this.dia, escuela: esc, k, p, que: texto.slice(0, 120), cadena });
    if (this.st.desbordes.length > DESBORDES_LOG) this.st.desbordes.splice(0, this.st.desbordes.length - DESBORDES_LOG);
    sim.addCard({ title: titulo.slice(0, 32), text: `${texto} ${pesaron}`.slice(0, 230), options: [], gravity: grav, lugar: lugar >= 0 ? lugar : undefined, personId: p >= 0 ? p : undefined, cause: cadena.map((c) => c.causa).join(" ").slice(0, 230), porque: cadena.map((c) => c.causa), source: `magia:desborde:${esc}:${k}` });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p >= 0 ? p : undefined, s: `magia:desborde:${esc}:${k}`, x: texto.slice(0, 100) });
    rarezasOf(sim)?.st.ganchos.push(ganchoArcano("magia:desborde", `${esc}:${k}`, p, lugar, sim.tick));
    this.version++;
  }

  // ---------------------------------------------------------------- exposiciones (el primer uso)

  /** Abre una técnica: la colonia la vio. El primer uso registra el bloque. */
  private exponer(id: string, p: number, porque: string): void {
    this.registrar();
    if (!this.st.abiertos.includes(id)) this.st.abiertos.push(id);
    this.saber?.exponer(id, 10, porque.slice(0, 120));
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: p >= 0 ? p : undefined, s: `magia:expone:${id}`, x: porque.slice(0, 100) });
    this.version++;
  }

  /** Lo que se mira cada día, aunque nada se haya expuesto: unas comparaciones, sin escribir nada si no pasa nada. */
  private mirar(vivos: Map<number, number>): void {
    const sim = this.sim;
    const ab = this.st.abiertos;
    const E = MAGIA_MD2.expone;
    const conDon = (p: number) => this.don(p) >= DON_SUFICIENTE;
    if (!ab.includes("palabra_que_pide")) {
      const d = this.dioses?.despiertos()[0];
      if (d) {
        let p = -1;
        for (const q of vivos.keys()) if (conDon(q) && (p < 0 || this.don(q) > this.don(p))) p = q;
        if (p >= 0) this.exponer("palabra_que_pide", p, fill(E.palabra_que_pide, { dios: this.dioses!.nombre(d.espiritu), "a.nombre": this.nombre(p) }));
      }
    }
    if (!ab.includes("velar") && this.semilla.length) {
      for (const [n, l] of this.semilla.entries()) {
        if (!this.halladoN(n) || this.apagado(n)) continue; // un lugar apagado ya no enseña a velar
        for (const [p, a] of vivos) {
          if (!conDon(p) || distancia(sim, sim.agents.pos[a], l.i) > OYE) continue;
          this.exponer("velar", p, fill(E.velar, { "a.nombre": this.nombre(p), lugar: this.nombreLugar(n).toLowerCase() }));
          break;
        }
        if (this.st.abiertos.includes("velar")) break;
      }
    }
    // MD4: la olla se abre con un material de criatura con esencia (o el musgo vivo) y el barro cocido sabido.
    if (!ab.includes(SABER_OLLA) && this.sabido("barro")) {
      const mat = hayEsencia(this) || ((crianzaMateria(this).get("musgo_vivo") ?? 0) > 0 ? "musgo_vivo" : "");
      if (mat) {
        let p = -1;
        for (const q of vivos.keys()) if (conDon(q) && (p < 0 || this.don(q) > this.don(p))) p = q;
        if (p >= 0) this.exponer(SABER_OLLA, p, fill(MAGIA_MD4.expone.olla, { "a.nombre": this.nombre(p), material: matNombre(mat) }));
      }
    }
    mirarCallada(this, vivos);
    if (!ab.includes("marca_tallada")) {
      const co = construirOf(sim);
      if (co) for (const g of co.grabados.values()) if (vivos.has(g.autor) && conDon(g.autor)) {
        this.exponer("marca_tallada", g.autor, fill(E.marca_tallada, { "a.nombre": this.nombre(g.autor) }));
        break;
      }
    }
  }

  // ---------------------------------------------------------------- lugares

  lugarG(n: number): LugarG {
    let l = this.st.lugares.find((x) => x.n === n);
    if (!l) {
      l = { n, k: "", nombre: "", cansado: -1, velas: 0, est: -1, apagado: false, velado: false };
      this.st.lugares.push(l);
      this.st.lugares.sort((a, b) => a.n - b.n);
    }
    return l;
  }
  claseLugar(n: number): LugarPoderK {
    const g = this.st.lugares.find((x) => x.n === n);
    return (g && g.k) || this.semilla[n].k;
  }
  nombreLugar(n: number): string {
    const g = this.st.lugares.find((x) => x.n === n);
    return g?.nombre || LUGARES_DEF[this.claseLugar(n)].nombre;
  }
  halladoN(n: number): boolean {
    const g = this.st.lugares.find((x) => x.n === n);
    return !!g?.velado || !!g?.revelado || hallado(this.sim, this.semilla[n].i);
  }
  cansado(n: number): boolean {
    const g = this.st.lugares.find((x) => x.n === n);
    return !!g && g.cansado >= this.dia;
  }
  apagado(n: number): boolean {
    return !!this.st.lugares.find((x) => x.n === n)?.apagado;
  }

  // ---------------------------------------------------------------- la pasada del día

  dia1(): void {
    const sim = this.sim;
    if (!this.people || !this.saber || sim.agents.alive === 0) return;
    const vivos = this.vivos();
    this.mirar(vivos);
    if (!this.registrado) return;
    const dia = this.dia;
    const ctx = eventsOf(sim)?.ctx;
    // Hondura: baja con el descanso; pesa desde 60.
    for (const l of this.st.lanzadores) {
      if (l.dia !== dia && !this.descansando(l.p)) l.h = Math.max(0, l.h - HONDURA_DESCANSO);
      if (ctx && l.h > HONDURA_PESA && vivos.has(l.p)) addMoodThought(ctx, l.p, MAGIA_MD2.pesa, -3, DIA);
    }
    this.st.lanzadores = this.st.lanzadores.filter((l) => vivos.has(l.p) && (l.h > 0 || dia - l.dia < 30));
    this.st.efectos = this.st.efectos.filter((e) => e[1] > sim.tick);
    for (const [a, x] of [...this.poses]) if (x[1] <= sim.tick) this.poses.delete(a);
    // Lo que ahorra la marca de frescor (T4).
    if (hayFrescor(this)) {
      const sp = spoilageOf(sim);
      const sin = Math.floor((sp.raw * sp.permille * keepPct(sim)) / 100_000);
      this.st.stats.ahorroComida += Math.max(0, sin - sp.loss);
    }
    if (this.st.ajuste !== "nada") this.ruegos(vivos);
    diaMarcas(this);
    if (this.st.ajuste !== "nada") this.velas(vivos);
    diaMezcla(this, vivos);
    this.st.md4.noSeVan = this.st.md4.noSeVan.filter((x) => x[2] >= dia);
    this.st.md4.hablaron = this.st.md4.hablaron.filter((x) => dia - x[1] < 60);
    this.charlas3d = this.charlas3d.filter((x) => x[3] > sim.tick);
    this.version++;
  }

  // ---------------------------------------------------------------- Ruego

  /** La esfera que hace falta hoy (la tabla del Ruego), o null si nada aprieta. */
  private necesidad(): { esf: Esfera; porque: string } | null {
    const d = this.dioses;
    if (!d) return null;
    const cr = crisisDe(d);
    if (this.st.ajuste === "aprieta" && !cr.cual) return null;
    if (cr.peste) return { esf: "hongos", porque: "hay peste en los bancales" };
    if (cr.sequia) return { esf: "agua", porque: "se secan las cuencas" };
    if (cr.cual === "hueste") return { esf: "oscuridad", porque: "hay una hueste a la vista" };
    if (dateOf(this.sim.tick).season === 3) return { esf: "fuego", porque: "es invierno" };
    if (cr.muerte) return { esf: "muerte", porque: "hubo una muerte" };
    return null;
  }

  private ruegos(vivos: Map<number, number>): void {
    const dz = this.dioses;
    if (!dz || !this.sabido("palabra_que_pide")) return;
    const nec = this.necesidad();
    if (!nec) return;
    const dia = this.dia;
    for (const d of dz.despiertos()) {
      const e = d.espiritu;
      const sp = loreOf(this.sim)?.st.spirits[e];
      if (!sp || !sp.es.includes(ESF_INDEX.get(nec.esf) ?? -1)) continue;
      const ult = this.st.ruegoDia.find((x) => x[0] === e);
      if (ult && dia - ult[1] < DAYS_PER_SEASON) continue;
      // Saben cuándo no pedir: con el dios molesto, sin poder o ya servido esta estación, nadie le pide.
      if (sp.fa < 0 || dz.poder(e).total < 30 || d.ofensas.some((o) => o.avisoDia >= 0)) continue;
      if (d.ultimoFavor >= 0 && dia - d.ultimoFavor < DAYS_PER_SEASON) continue;
      const p = this.elegir("palabra_que_pide", HONDURA_DE.ruego, dz.rezaPorTodos());
      if (p < 0) return;
      if (ult) ult[1] = dia;
      else this.st.ruegoDia.push([e, dia]);
      this.rogar(e, nec.esf, p, nec.porque, vivos);
    }
  }

  /** Un ruego (de la colonia o de una prueba): pide, cuenta y puede desbordarse. */
  rogar(e: number, esf: Esfera, p: number, porque: string, vivos = this.vivos()): "si" | "no_responde" | "sin_poder" {
    const sim = this.sim;
    const dz = this.dioses;
    if (!dz) return "sin_poder";
    const R = MAGIA_MD2.ruego;
    this.registrar();
    this.st.stats.ruegos++;
    this.usar(p, HONDURA_DE.ruego, "ruego", dz.nombre(e));
    const N = dz.nombre(e);
    const r = dz.pedir(e, esf, p);
    const al = dz.altarDe(e);
    if (r !== "si") {
      const sp = loreOf(sim)?.st.spirits[e];
      const d = dz.diosDe(e);
      const pq = r === "sin_poder" ? R.porquePoder : sp && sp.fa < 0 ? R.porqueMolesto : d?.ofensas.some((o) => o.avisoDia >= 0) ? R.porqueOfensa : R.porqueEstacion;
      sim.addCard({ title: `${N} no responde`.slice(0, 32), text: fill(R.noResponde, { dios: N, "a.nombre": this.nombre(p), porque: pq }).slice(0, 230), options: [], gravity: "neutra", personId: p, spiritId: e, source: "magia:ruego:no" });
      return r;
    }
    this.st.stats.respondidos++;
    const favor = DIOS_FAVOR_NOMBRE(esf);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: `magia:ruego:${esf}`, x: fill(R.cronica, { "a.nombre": this.nombre(p), dios: N, favor }).slice(0, 100) });
    if (al) dz.luz(e, al.pos, DIA, ESF_INDEX.get(esf) ?? 0);
    this.primera("magia:ruego", R.primera, fill(R.primeraTexto, { dios: N, "a.nombre": this.nombre(p) }), p, al?.pos ?? -1);
    void porque;
    const pesa = this.desborde("ruego", p, SOCIAL, false);
    if (pesa) this.desbordeRuego(e, esf, p, pesa, vivos);
    return r;
  }

  private desbordeRuego(e: number, esf: Esfera, p: number, pesa: string[], vivos: Map<number, number>): void {
    const dz = this.dioses!;
    const N = dz.nombre(e);
    const T = DESBORDES.ruego;
    let k = T[this.rngDesborde.int(T.length)].k;
    const otro = dz.despiertos().find((x) => x.espiritu !== e);
    if (k === "otro_dios" && !otro) k = "mirando";
    const al = dz.altarDe(e)?.pos ?? -1;
    let texto = "";
    if (k === "otro_dios" && otro) {
      const O = dz.nombre(otro.espiritu);
      dz.prometer(otro.espiritu, MAGIA_MD2.desborde.otroVoto, DAYS_PER_SEASON * 2, p, "otro_dios");
      texto = fill(T[0].texto, { otro: O });
    } else if (k === "de_mas") {
      const d = dz.diosDe(e)!;
      texto = fill(MAGIA_MD2.desborde.deMasExtra, { dios: N, que: aplicarDobleFilo(dz, d, esf) });
    } else {
      const fieles = dz.fieles(e).filter((q) => vivos.has(q));
      this.animoTodos(fill(MAGIA_MD2.desborde.mirando, { dios: N }), -2, DAYS_PER_SEASON, fieles);
      if (al >= 0) dz.luz(e, al, DIA * 3);
      texto = fill(T[2].texto, { dios: N });
    }
    this.contarDesborde("ruego", k, p, al, texto, pesa);
  }

  // ---------------------------------------------------------------- Vigilia

  private velas(vivos: Map<number, number>): void {
    if (!this.sabido("velar")) return;
    if (this.st.ajuste === "aprieta" && !this.crisis()) return;
    const sim = this.sim;
    const dia = this.dia;
    for (let n = 0; n < this.semilla.length; n++) {
      if (!this.halladoN(n) || this.apagado(n)) continue;
      let best = -1;
      let bv = -1;
      for (const p of vivos.keys()) {
        if (!this.puede(p, "velar", HONDURA_DE.velar)) continue;
        const l = this.lanzador(p);
        if (l && l.vela >= 0 && dia - l.vela < VELA_CADA) continue;
        const v = this.don(p) + (this.lineaDe(p) >= 0 ? 100 : 0);
        if (v > bv || (v === bv && p < best)) (bv = v), (best = p);
      }
      if (best < 0) continue;
      this.velar(n, best);
      void sim;
      return; // una vela por noche
    }
  }

  /** Línea de indagación (índice) que lleva `p` (asignado o con la chispa), o -1. */
  lineaDe(p: number): number {
    const s = this.saber;
    if (!s) return -1;
    for (let k = 0; k < s.lineD.length; k++) if (s.lineD[k] >= 0 && (s.lineWho[k] === p || (s.lineWho[k] < 0 && s.lineSpark[k] === p))) return k;
    return -1;
  }

  private velar(n: number, p: number): void {
    const sim = this.sim;
    const V = MAGIA_MD2.vigilia;
    const g = this.lugarG(n);
    const cansado = this.cansado(n);
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    if (g.est !== est) (g.est = est), (g.velas = 0);
    g.velas++;
    g.velado = true;
    const L = this.nombreLugar(n);
    this.usar(p, HONDURA_DE.velar, "vela", L);
    this.lanzador(p)!.vela = this.dia;
    this.st.stats.velas++;
    const k = this.lineaDe(p);
    const s = this.saber!;
    if (k >= 0) {
      const def = DESCUBRIMIENTOS[s.lineD[k]];
      const pct = Math.max(1, Math.ceil(100 / Math.max(1, def.cost) / (cansado ? 2 : 1)));
      s.exponer(def.id, pct, fill(V.avanza, { "a.nombre": this.nombre(p), lugar: L.toLowerCase() }));
      sim.say(fill(V.avanza, { "a.nombre": this.nombre(p), lugar: L.toLowerCase() }).slice(0, 120));
    } else sim.say(fill(V.velo, { "a.nombre": this.nombre(p), lugar: L.toLowerCase() }).slice(0, 120));
    if (g.velas > VELAS_CANSA && !cansado) {
      g.cansado = this.dia + DAYS_PER_SEASON;
      sim.say(fill(V.cansado, { lugar: L }).slice(0, 120));
    }
    const pesa = this.desborde("vigilia", p, SOCIAL, cansado);
    if (pesa) this.desbordeVigilia(n, p, pesa);
  }

  private desbordeVigilia(n: number, p: number, pesa: string[]): void {
    const sim = this.sim;
    const D = MAGIA_MD2.desborde;
    const T = DESBORDES.vigilia;
    const k = T[this.rngDesborde.int(T.length)].k;
    const L = this.nombreLugar(n);
    const pos = this.semilla[n].i;
    let texto = "";
    if (k === "vision_compartida") {
      this.animoTodos(D.soñaron, 2, 1);
      const ctx = eventsOf(sim)?.ctx;
      if (ctx) for (const q of this.vivos().keys()) if (q % 2 === p % 2) ctx.st.rests.set(q, { u: sim.tick + DIA / 4, m: D.soñaron });
      texto = fill(D.soñaronTexto, { "a.nombre": this.nombre(p), lugar: L.toLowerCase() });
    } else if (k === "saber_torcido") {
      const sk = this.rngDesborde.int(8);
      this.people?.addXp(p, sk, 200);
      this.animoTodos(D.torcido, -1, 3, [p]);
      texto = fill(D.torcidoTexto, { "a.nombre": this.nombre(p), lugar: L.toLowerCase(), oficio: OFICIOS[sk] });
    } else {
      const g = this.lugarG(n);
      if (this.rngDesborde.int(4) === 0) {
        g.apagado = true;
        texto = fill(D.apaga, { lugar: L });
      } else {
        const otras = LUGARES_PODER.filter((x) => x !== this.claseLugar(n));
        g.k = otras[this.rngDesborde.int(otras.length)];
        g.nombre = "";
        texto = fill(D.despierta, { lugar: L, nuevo: LUGARES_DEF[g.k].nombre.toLowerCase() });
      }
    }
    this.contarDesborde("vigilia", k, p, pos, texto, pesa);
  }

  /** "Que vele {n}" (orden del jugador): la carta de la vigilia larga, con la hondura con que sale y su riesgo. */
  pedirVigilia(p: number): boolean {
    const sim = this.sim;
    const V = MAGIA_MD2.vigilia;
    if (!this.puede(p, "velar", 0, 100) || this.st.vigilias.some((v) => v.p === p)) return false;
    const n = this.lugarPara(p);
    if (n < 0) return false;
    this.registrar();
    const ops: string[] = [];
    const labels: string[] = [];
    if (this.lineaDe(p) >= 0) ops.push("linea"), labels.push(V.porLinea);
    if (this.st.visionDia < 0 || this.dia - this.st.visionDia >= DAYS_PER_SEASON) ops.push("vision"), labels.push(V.porVision);
    const dz = this.dioses;
    const r = dz?.st.racha.find((x) => !dz.despierto(x[0]));
    if (dz && r) ops.push(`dios:${r[0]}`), labels.push(fill(V.porDios, { dios: dz.nombre(r[0]) }).slice(0, 40));
    if (!ops.length) return false;
    ops.push("no");
    labels.push(V.no);
    const h = Math.min(100, this.hondura(p) + HONDURA_DE.vigilia_larga);
    let texto = fill(V.pedir, { "a.nombre": this.nombre(p), lugar: this.nombreLugar(n).toLowerCase(), h });
    if (this.dif.cartaHondura) texto += (h > HONDURA_CRISIS ? V.loca : "") + (h >= 70 ? V.riesgo : "");
    const card = sim.addCard({ title: fill(V.pedirTitulo, { "a.nombre": this.nombre(p) }).slice(0, 32), text: texto.slice(0, 230), options: labels, auto: labels.length - 1, gravity: "neutra", personId: p, lugar: this.semilla[n].i, source: "magia:vigilia" });
    this.st.vigilias.push({ card, p, lugar: n, ops });
    this.version++;
    return true;
  }

  /** El lugar de poder hallado más cercano a `p` (vivo), o -1. */
  private lugarPara(p: number): number {
    const a = this.vivos().get(p);
    if (a === undefined) return -1;
    let best = -1;
    let bd = 1 << 30;
    const m = this.sim.map;
    const pos = this.sim.agents.pos[a];
    for (let n = 0; n < this.semilla.length; n++) {
      if (!this.halladoN(n) || this.apagado(n)) continue;
      const i = this.semilla[n].i;
      const d = Math.abs(m.xOf(i) - m.xOf(pos)) + Math.abs(m.yOf(i) - m.yOf(pos)) + 4 * Math.abs(m.zOf(i) - m.zOf(pos));
      if (d < bd) (bd = d), (best = n);
    }
    return best;
  }

  private vigiliaLarga(v: { p: number; lugar: number }, op: string): void {
    const sim = this.sim;
    const V = MAGIA_MD2.vigilia;
    if (op === "no" || !this.puede(v.p, "velar", 0, 100)) return;
    const n = v.lugar;
    const L = this.nombreLugar(n);
    const N = this.nombre(v.p);
    this.usar(v.p, HONDURA_DE.vigilia_larga, "larga", L);
    this.st.stats.largas++;
    const g = this.lugarG(n);
    g.velado = true;
    let texto = "";
    let lugarCarta = this.semilla[n].i;
    if (op === "linea") {
      const k = this.lineaDe(v.p);
      const s = this.saber!;
      if (k >= 0) {
        const def = DESCUBRIMIENTOS[s.lineD[k]];
        s.exponer(def.id, this.cansado(n) ? 16 : 33, fill(V.linea, { "a.nombre": N, linea: def.name }));
        texto = fill(V.linea, { "a.nombre": N, linea: def.name });
      }
    } else if (op === "vision") {
      this.st.visionDia = this.dia;
      this.st.efectos.push(["director", sim.tick + TICKS_PER_SEASON]);
      let que: string = V.visionNada;
      const esc = this.semilla.findIndex((_l, j) => !this.halladoN(j));
      if (esc >= 0) {
        this.lugarG(esc).revelado = true;
        que = fill(V.visionLugar, { lugar: this.nombreLugar(esc).toLowerCase() });
        lugarCarta = this.semilla[esc].i;
      } else {
        const vt = vetaCerca(this, this.semilla[n].i, 12);
        if (vt >= 0) {
          que = fill(V.visionVeta, { d: distancia(sim, vt, this.semilla[n].i) });
          lugarCarta = vt;
        }
      }
      if (!g.nombre) g.nombre = `${LUGARES_DEF[this.claseLugar(n)].nombre} de ${N}`;
      texto = fill(V.vision, { "a.nombre": N, que });
      this.primera("magia:vision", V.primera, fill(V.primeraTexto, { "a.nombre": N, que }), v.p, lugarCarta);
      rarezasOf(sim)?.st.ganchos.push(ganchoArcano("magia:vision", "", v.p, lugarCarta, sim.tick));
    } else if (op.startsWith("dios:")) {
      const e = Number(op.slice(5));
      const dz = this.dioses;
      const r = dz?.st.racha.find((x) => x[0] === e);
      if (dz && r) {
        r[1] += 10;
        texto = fill(V.despertar, { "a.nombre": N, dios: dz.nombre(e) });
      }
    }
    if (!texto) return;
    sim.say(texto.slice(0, 120));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: v.p, s: `magia:vigilia:${op.split(":")[0]}`, x: texto.slice(0, 100) });
    // El precio: con hondura alta puede quedarse en la visión; pasado 85, perder la cabeza (1 de cada 4).
    const h = this.hondura(v.p);
    if (h > HONDURA_CRISIS && this.rng.int(4) === 0) {
      this.people?.forceBreak(v.p);
      sim.addCard({ title: V.pedirTitulo.replace("{a.nombre}", N).slice(0, 32), text: fill(V.loco, { "a.nombre": N }).slice(0, 230), options: [], gravity: "mala", personId: v.p, cause: fill(MAGIA_MD2.desborde.pesoHondura, { n: h }), source: "magia:vigilia:loco" });
    } else if (h >= 70 && this.rng.int(3) === 0) {
      eventsOf(sim)?.ctx.st.rests.set(v.p, { u: sim.tick + 2 * DIA, m: fill(V.quedo, { "a.nombre": N }).slice(0, 120) });
      sim.say(fill(V.quedo, { "a.nombre": N }).slice(0, 120));
    }
    const pesa = this.desborde("vigilia", v.p, SOCIAL, this.cansado(n));
    if (pesa) this.desbordeVigilia(n, v.p, pesa);
  }

  // ---------------------------------------------------------------- órdenes

  elegirCarta(card: number, op: number): void {
    const pr = this.st.props.find((x) => x.card === card);
    if (pr) {
      this.st.props = this.st.props.filter((x) => x !== pr);
      responder(this, pr, op);
      this.version++;
      return;
    }
    if (elegirBrebaje(this, card, op) || elegirCallada(this, card, op)) return;
    const v = this.st.vigilias.find((x) => x.card === card);
    if (v) {
      this.st.vigilias = this.st.vigilias.filter((x) => x !== v);
      this.vigiliaLarga(v, v.ops[op] ?? "no");
      this.version++;
    }
  }

  ajustar(a: AjusteArcano): void {
    this.registrar();
    this.st.ajuste = a;
    this.version++;
  }

  borrar(pos: number): boolean {
    return borrar(this, pos);
  }

  /** Para pruebas y para MD4: graba una marca ya (con su costo y su desborde). */
  grabarYa(k: Parameters<typeof grabar>[1], i: number, autor: number): boolean {
    this.registrar();
    return grabar(this, k, i, autor);
  }

  // ---------------------------------------------------------------- st.arcano y la fase 9

  ganchos(prev: ArcanoGanchos): ArcanoGanchos {
    const T = MAGIA_MD2.marca;
    return {
      derrumbe: (i) => {
        const p = prev.derrumbe(i);
        if (p) return p;
        const m = this.st.marcas.length ? firmezaEn(this, i) : null;
        return m ? fill(T.sostuvo, { marca: nombreMarca(m.k), "a.nombre": this.nombre(m.autor) }).slice(0, 120) : null;
      },
      podrir: (i) => {
        const p = prev.podrir(i);
        return this.st.marcas.length && hayFrescor(this) ? Math.min(p, 50) : p;
      },
      cuencaPiso: (c) => prev.cuencaPiso(c),
      avisoExtra: (k) => {
        const n = prev.avisoExtra(k);
        return k === "director" && this.st.efectos.some((e) => e[0] === "director" && e[1] > this.sim.tick) ? Math.max(n, 5) : n;
      },
      umbral: (i) => prev.umbral(i) || (this.st.marcas.length > 0 && guardaEn(this, i)),
      esconde: () => prev.esconde(),
    };
  }

  magiaHook(): MagiaHook {
    return {
      lance: (entrada, bando) => {
        if (bando !== entrada.defiende || entrada.defensor.k !== "colonia") return [];
        const g = this.st.marcas.find((m) => m.k === "guarda" && m.desgaste < 100 && !m.invertida);
        if (!g) return [];
        return [{ bando, fuerzaPct: 0, aguante: 0, golpes: [], causa: `La marca de guarda de ${this.nombre(g.autor)} tranca la boca.`, puerta: 2 }];
      },
      conocida: () => [],
    };
  }

  // ---------------------------------------------------------------- lo que se ve

  ficha(p: number): MagiaFicha | null {
    if (!this.registrado) return null;
    const don = this.don(p);
    const sabe = ARCANOS.filter((id) => this.sabe(p, id)).map((id) => DESCUBRIMIENTOS[IDX.get(id)!].name);
    const l = this.lanzador(p);
    const obra = [...fichaMezcla(this, p), ...fichaCallada(this, p)];
    if (don < DON_SUFICIENTE && !sabe.length && !l && !obra.length) return null;
    const F2 = MAGIA_MD2.ficha;
    let causa = "";
    if (l) {
      const d = this.dia - l.dia;
      causa =
        l.que === "ruego" ? fill(F2.causaRuego, { dios: l.de, d })
        : l.que === "marca" ? fill(F2.causaMarca, { n: l.marcas.length })
        : l.que === "larga" ? fill(F2.causaLarga, { d })
        : l.que === "mezcla" ? fill(MAGIA_MD4.mezcla.causa, { brebaje: l.de.toLowerCase(), d })
        : l.que === "callada" ? fill(MAGIA_MD4.callada.causa, { "b.nombre": l.de, d })
        : fill(F2.causaVela, { lugar: l.de.toLowerCase(), d });
    }
    const f: MagiaFicha = { don, conDon: don >= DON_SUFICIENTE, hondura: l?.h ?? 0, causa, sabe, velar: this.puede(p, "velar", 0, 100) && this.lugarPara(p) >= 0 };
    if (obra.length) f.obra = obra;
    if (brebajePosible(this, p)) f.brebaje = true;
    return f;
  }

  tarjeta(i: number): string[] {
    if (!this.registrado) return [];
    const out = tarjetaMarcas(this, i);
    out.push(...this.tarjetaMd4(i).lineas);
    const V = MAGIA_MD2.vigilia;
    for (let n = 0; n < this.semilla.length; n++) {
      if (this.semilla[n].i !== i || !this.halladoN(n)) continue;
      const k = this.claseLugar(n);
      out.push(`${this.nombreLugar(n)}: ${LUGARES_DEF[k].texto}`);
      if (this.apagado(n)) out.push(V.apagado);
      else if (this.cansado(n)) out.push(fill(V.cansado, { lugar: this.nombreLugar(n) }));
      if (this.lugarG(n).velado && !this.sabido("velar")) out.push(V.antes);
    }
    return out;
  }

  /** MD4: las líneas de la olla y de la tumba, y sus botones (apartar la olla, hablar con el muerto: su persona o −1). */
  tarjetaMd4(i: number): { lineas: string[]; apartar: boolean; hablar: number } {
    const m = tarjetaMezcla(this, i);
    const c = this.st.abiertos.includes(SABER_CALLADA) ? tarjetaCallada(this, i) : { lineas: [], hablar: -1 };
    return { lineas: [...m.lineas, ...c.lineas], apartar: m.apartar, hablar: c.hablar };
  }

  vista(): MagiaPanel {
    const nombres: Record<number, string> = {};
    const lan = this.st.lanzadores.map((l) => {
      nombres[l.p] = this.sim.names[l.p] ?? "";
      return { persona: l.p, hondura: l.h, causa: this.ficha(l.p)?.causa ?? "" };
    });
    for (const m of this.st.marcas) nombres[m.autor] = this.sim.names[m.autor] ?? "";
    return {
      ajuste: this.st.ajuste,
      lanzadores: lan,
      marcas: this.st.marcas.map((m) => ({ k: m.k, i: m.i, tramo: m.desgaste >= 100 ? 5 : tramoDe(m), autor: m.autor, invertida: !!m.invertida })),
      lugares: this.semilla
        .map((l, n) => ({ n, l }))
        .filter((x) => this.halladoN(x.n))
        .map(({ n, l }) => ({ k: this.claseLugar(n), i: l.i, nombre: this.nombreLugar(n), cansado: this.cansado(n) })),
      nombres,
    };
  }

  foto(z0: number, z1: number): MagiaFoto {
    const m = this.sim.map;
    const enZ = (i: number) => i >= 0 && m.zOf(i) >= z0 && m.zOf(i) <= z1;
    const ma: number[] = [];
    const MK = ["firmeza", "frescor", "guarda", "calma", "hallazgo"];
    for (const x of this.st.marcas) if (enZ(x.i)) ma.push(x.i, MK.indexOf(x.k), x.desgaste >= 100 ? 5 : tramoDe(x), x.invertida ? 1 : 0);
    const lu: number[] = [];
    for (let n = 0; n < this.semilla.length; n++) {
      const i = this.semilla[n].i;
      if (enZ(i) && this.halladoN(n)) lu.push(i, LUGARES_PODER.indexOf(this.claseLugar(n)), this.apagado(n) ? 2 : this.cansado(n) ? 1 : 0);
    }
    const la: number[] = [];
    for (const [a, x] of this.poses) if (x[1] > this.sim.tick && enZ(this.sim.agents.pos[a])) la.push(a, this.hondura(this.sim.agents.nameId[a]), x[0]);
    const md4 = this.st.md4;
    const ol: number[] = [];
    const op = ollaPos(this);
    if (enZ(op) && (md4.olla || md4.vasijas.length || this.st.primeras.includes("magia:mezcla"))) ol.push(op, BREBAJE_IDX(md4.olla?.k ?? md4.vasijas[md4.vasijas.length - 1]?.k ?? "unguento"), md4.olla ? 1 : 0);
    const oj: number[] = [];
    const vv = md4.tomas.length || md4.mudados.length ? this.vivos() : null;
    if (vv) for (const [p, a] of vv) if ((md4.tomas.some((t) => t.p === p && t.k === "ojo") || md4.mudados.some((x) => x[0] === p)) && enZ(this.sim.agents.pos[a])) oj.push(a);
    const ca: number[] = [];
    for (const c of this.charlas3d) if (c[3] > this.sim.tick && enZ(c[0])) ca.push(c[0], c[1], c[2]);
    for (const x of md4.noSeVan) if (enZ(x[1]) && !this.charlas3d.some((c) => c[2] === x[0])) ca.push(x[1], -1, x[0]);
    const out: MagiaFoto = { marcas: Int32Array.from(ma), lugares: Int32Array.from(lu), lanzadores: Int32Array.from(la) };
    if (ol.length) out.ollas = Int32Array.from(ol);
    if (oj.length) out.ojos = Int32Array.from(oj);
    if (ca.length) out.callados = Int32Array.from(ca);
    const de: number[] = [];
    for (const x of this.fxDesborde) if (x[2] > this.sim.tick && enZ(x[0])) de.push(x[0], x[1], x[2] - this.sim.tick);
    if (de.length) out.desbordes = Int32Array.from(de);
    return out;
  }
}

const TECNICA_CAUSA: Readonly<Record<Escuela, string>> = {
  ruego: "{a.nombre} rogó.",
  marca: "{a.nombre} grabó una marca.",
  vigilia: "{a.nombre} veló.",
  mezcla: "{a.nombre} hizo una mezcla.",
  callada: "{a.nombre} habló con un muerto.",
};
const OFICIOS = ["minería", "huertos", "obras", "cocina", "artesanía", "pelea", "trato", "curar"];
function DIOS_FAVOR_NOMBRE(esf: Esfera): string {
  return { hongos: "por los bancales", agua: "agua", oscuridad: "que los escondiera", fuego: "calor", muerte: "un buen morir", piedra: "la veta", profundidad: "lo de abajo", cielo: "aviso del cielo", montana: "la roca quieta", sueno: "un sueño", fragua: "la colada limpia", juramento: "la palabra que sostiene", oficio: "la mano firme", letra: "lo escrito que queda" }[esf] ?? esf;
}
/** Las claves del saber que lee este módulo (AUD5-09: cada `unlocks` la lee alguien). */
export const LLAVES_ARCANAS = ["ruego", "vigilia", ...Object.values(LLAVE_MARCA)] as const;
void SABER_MARCA;
void AJUSTE_ARCANO;

const modules = new WeakMap<Sim, Magia>();

/** La magia de la partida (undefined sin el módulo). */
export function magiaOf(sim: Sim): Magia | undefined {
  return modules.get(sim);
}

/** Instala la magia (al final de `registerSystems`, después de los dioses). */
export function installMagia(sim: Sim, dificultad?: DificultadId, sst?: SystemsState): Magia | null {
  const sa = saberOf(sim);
  if (!sa || !(sim.people instanceof People)) return null;
  const blob = sim.restoreBlobs?.[MAGIA_BLOB];
  let st: MagiaEstado | undefined;
  if (blob) {
    try {
      st = MagiaEstado.deserialize(blob);
    } catch {
      st = undefined; // bloque dañado: la magia empieza sin nada (la partida carga igual)
    }
    delete sim.restoreBlobs![MAGIA_BLOB];
  }
  const dif = (exteriorOf(sim)?.dif.id ?? dificultad) as DificultadId | undefined;
  const mod = new Magia(sim, dif, st);
  modules.set(sim, mod);
  sa.arcanoAbre = (id) => mod.abre(id);
  // Una vez por día, de noche (la vela es de noche).
  sim.addSystem({ name: "magia", period: TICKS_PER_DAY, offset: 211, run: () => mod.dia1() });
  sim.onCommand("choose", (_s, c) => {
    if (c.type === "choose") mod.elegirCarta(c.card, c.option);
  });
  sim.onCommand("magia", (_s, c) => {
    if (c.type !== "magia") return;
    if (c.act === "ajuste") mod.ajustar((["nada", "siempre", "aprieta"] as const)[clamp(c.n | 0, 0, 2)]);
    else if (c.act === "borrar") mod.borrar(c.pos | 0);
    else if (c.act === "vigilia") mod.pedirVigilia(c.persona | 0);
    else if (c.act === "brebaje") pedirBrebaje(mod, c.persona | 0);
    else if (c.act === "callada") pedirCallada(mod, c.pos | 0);
    else if (c.act === "apartar") apartar(mod);
  });
  // MD4: el ungüento entra a la enfermería por el hueco de E2; el brebaje del ojo, a la velocidad de cavar.
  const enf = enfermeriaOf(sim);
  if (enf) {
    const prev = enf.e2.remedioHook;
    enf.e2.remedioHook = (q) => {
      const r = remedio(mod, q);
      return r > 0 ? r : prev ? prev(q) : 0;
    };
  }
  if (sst) {
    const prev = sst.speedHook;
    sst.speedHook = (a, skill, v) => {
      const w = prev ? prev(a, skill, v) : v;
      return mod.st.md4.tomas.length ? velocidad(mod, sim.agents.nameId[a], skill, w) : w;
    };
  }
  const ev = eventsOf(sim);
  if (ev) ev.ctx.st.arcano = mod.ganchos(ev.ctx.st.arcano);
  ganchosDe(sim).magia.push(mod.magiaHook());
  return mod;
}

/** Lee y valida un bloque guardado sin instalar nada (lanza Error si está dañado). */
export function parseMagiaBlob(buf: ArrayBuffer): MagiaEstado {
  return MagiaEstado.deserialize(buf);
}

/** MD4: la materia de la crianza (C5), o vacía. */
function crianzaMateria(mg: Magia): Map<string, number> {
  return crianzaOf(mg.sim)?.materia ?? new Map();
}
const matNombre = (id: string) => MATERIALES.find((m) => m.id === id)?.nombre ?? id;
