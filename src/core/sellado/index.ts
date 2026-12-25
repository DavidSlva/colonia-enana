/**
 * Fase 11, tramo 11g: las Estrellas Profundas (docs/diseno.md, "Fase 11: tramos paralelos y sus contratos", fila 11g,
 * y "Era 9 · Estrellas Profundas"; decisión "Fase 11, tramo 11g" de docs/decisiones.md). Cimientos 11 (todo por
 * cuarto), 16 (lo invisible avisa) y 19 (lo nuevo se ve).
 *
 *  - CUARTOS SELLADOS (S2, aire.ts): el jugador pone una PUERTA SELLADA (marca 33 mientras espera su trabajo, objeto
 *    115 con su luz verde o roja) en la boca de un cuarto; si el cuarto cierra, guarda su aire: ALIENTOS_CASILLA por
 *    casilla, cada enano (N0 o N1) gasta uno por hora, la planta de aire da 8 y el tanque de algas 2 (`aireHora`).
 *    Quien pasa por la puerta la cierra tras de sí (se mezcla un poco con afuera); la puerta que queda abierta (en la
 *    fiesta, o la que abre el jugador) iguala el cuarto con afuera en pocas horas y la tarjeta dice quién la dejó. El
 *    aire de afuera es el de siempre (100), salvo en lo hondo por `HondoHook` (la roca honda casi no respira).
 *    Bajo AIRE_AVISO es la señal (la llama baja, la luz se pone roja; en calmo, además, carta) y se publica
 *    `aire:bajo`; bajo AIRE_FALTA, `aire:falta` y quien está adentro se desmaya: en calmo es una herida leve (se
 *    despierta), en clásico una grave que va por la fiebre (no muere en el acto) y en desquiciado (`aireMata`) muere
 *    si el aire se acaba del todo, con su causa. Fuera de un cuarto sellado todo respira como siempre.
 *  - LA PLANTA DE AIRE se gasta con las horas (el doble forzada, con el cuarto bajo la señal): por dentro no se ve, así
 *    que avisa con `aireAvisoDias` ("Cambiar las piezas"). Pide 40 de fuerza: va al % de lo que da la red
 *    (`potenciaDe`, que suma la del vapor y la de este tramo); sin ninguna fuerza medida en la partida, va a pleno y la
 *    tarjeta lo dice (hueco hasta que 11c reparta la red).
 *  - AGUA CERRADA (S1): los tanques de agua (112) de un cuarto sellado son su cuenca cerrada: lo que se bebe vuelve al
 *    RECICLA_PCT; lo que falta se repone de agua viva cercana (pozo, charca o la cuenca de abajo). La tarjeta dice
 *    para cuántos días alcanza sin reponer; bajo AGUA_BAJA_PCT, `agua_cerrada:baja`. Si el agua que repone viene sucia
 *    (`suciedadDe` de 11b), el agua del cuarto queda sucia.
 *  - TANQUES DE CULTIVO (S3): algas, hongos o peces, con la ley del mínimo (agua, luz, calor, salud). La luz blanca es
 *    de 11c (`ganchosIndustria(sim).rayo`): sin red de rayo, lo que pide luz no crece y la tarjeta lo dice. Las algas
 *    dan aire a su cuarto; enferman con el agua sucia (`tanque:enfermo`) y entonces gastan aire (la cadena).
 *  - CALOR POR CUARTO: de la capa honda, el pozo, el sol de abajo y el sol desbordado, menos los ventiladores (objeto
 *    104 de 11c); una palabra: tibio, caliente, sofocante. Sofocante, los tanques crecen a la mitad; un horno (100)
 *    quema a quien está adentro (no en calmo).
 *  - POZO DE CALOR (S4): solo en la roca honda (`HondoHook.capa`): 300 a la red. Si se cava de más hacia el Mar de
 *    Brasa junto a él, AVISA (es invisible) con sus días; "Bajar el pozo a la mitad" lo evita; si no, el calor sube
 *    (`pozo_calor:sube`). Sin lo hondo (el mapa de hoy) no se puede poner: la tarjeta dice por qué.
 *  - EL SOL DE ABAJO (S5): 600 a la red; pide un cuarto sellado y guardia. Si falta una cosa, aviso de días:
 *    "Apagarlo" (se pierde la fuerza) o "Arriesgar"; al vencer con la causa en pie, se desborda: se apaga y la sala
 *    queda sofocante unos días.
 *
 * Perezoso: se abre con un saber del tramo (en SABER_FUTURO hasta que 11h lleve la era 9 a ERAS) o con `darSellado` de
 * testkit.ts. Sin eso no corre: ni bloque, ni ganchos, y la huella de una partida es la de siempre. No sortea nada (el
 * flujo "sellado" queda sin usar: la planta se cansa por sus horas, el tanque enferma por su agua). Bloque "sellado"
 * (JSON, FORMAT 1) desde que se abre.
 */
import type { Sim, Command } from "../sim";
import type { SystemsState } from "../systems/state";
import { Mark, Tile } from "../map";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { cancelJob } from "../systems/jobs";
import { vistaOf } from "../systems/vista";
import { aguaOf } from "../systems/agua";
import { aireOf, sellarBolsas, olvidarBolsas } from "../systems/aire";
import { huertosOf, ponerTanques } from "../systems/huertos";
import { kill } from "../systems/needs";
import { saberOf } from "../saber";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { ganchosEdades } from "../edades/api";
import {
  SELLADO_BLOB, INDUSTRIA_FORMAT, OBJ_INDUSTRIA, FUERZA_DA_INDUSTRIA, FUERZA_PIDE_INDUSTRIA, PLANTA_AIRE_DA, TANQUE_ALGAS_DA,
  AIRE_AVISO, AIRE_FALTA, RECICLA_PCT, SUCIA_ENFERMA, aireHora, airePct, barrioDe, ganchosIndustria, publicarIndustria,
  potenciaDe, suciedadDe, type HechoIndustria, type IndustriaFoto,
} from "../industria/api";
import { industriaDe, type IndustriaDificultad } from "../../content/industria";
import {
  SABERES_SELLADO, OBRAS_SELLADO, OBRA_SELLADO, OBRAS_SELLADO_TOPE, CULTIVOS_TANQUE, CULTIVO_TANQUE, TANQUE_SANA_DIAS,
  TANQUE_AGUA_CAP, BEBE_DIA, REPONE_DIA, REPONE_R, AGUA_BAJA_PCT, SELLADO_MAX, MEZCLA_PASO, MEZCLA_ABIERTA, FIESTA_H,
  PLANTA_VIDA_H, CALOR_SOFOCANTE, CALOR_POZO, CALOR_POZO_SUBE, CALOR_SOL, CALOR_DESBORDE, CALOR_VENTILADOR, CALOR_CAPA,
  AFUERA_CAPA, POZO_R, POZO_MAR_NIVELES, DESBORDE_DIAS, PRUEBA_AGUA_DIAS, PRUEBA_AIRE_DIAS, avisoDe, palabraCalor,
  SELLADO_TXT as T, type ObraSelladoK, type CultivoTanque,
} from "../../content/sellado";
import { cuartosDe, alientosAl, mezclar, aguaCerradaUnidades, type CuartoSellado } from "./aire";

export { SELLADO_BLOB };
export const HORA_TICKS = TICKS_PER_DAY / 24;
/** Trabajo del tramo (levantar una obra, cambiar las piezas de la planta): el 143, que dejó el integrador. */
export const JOB_SELLADO = 143;
/** Marca de la puerta sellada que espera su trabajo (MARCA_INDUSTRIA.sello; `Mark.Sello` de map.ts). */
const MARCA_SELLO = Mark.Sello;
/** Ventilador de 11c (lo lee en el mundo: no importa el tramo). */
const OBJ_VENTILADOR = OBJ_INDUSTRIA.ventilador;

const K = (k: ObraSelladoK) => OBRAS_SELLADO.indexOf(k);
const OBJ_DE: Readonly<Record<ObraSelladoK, number>> = {
  sello: OBJ_INDUSTRIA.puertaSello, planta_aire: OBJ_INDUSTRIA.plantaAire, tanque_agua: OBJ_INDUSTRIA.tanqueAgua,
  tanque_cultivo: OBJ_INDUSTRIA.tanqueCultivo, pozo_calor: OBJ_INDUSTRIA.pozoCalor, sol_de_abajo: OBJ_INDUSTRIA.solDeAbajo,
};

export type OrdenSellado =
  | { type: "sellado"; act: "poner"; k: ObraSelladoK; pos: number }
  | { type: "sellado"; act: "quitar" | "abrir" | "cerrar" | "piezas"; pos: number }
  | { type: "sellado"; act: "cultivo"; pos: number; c: CultivoTanque }
  | { type: "sellado"; act: "guardia"; pos: number; persona: number }
  | { type: "sellado"; act: "sol"; pos: number; on: boolean };

/** Una obra (todo en números: así se guarda). */
export interface ObraS {
  k: number;
  pos: number;
  /** 0 en obra, 1 hecha. */
  hecha: number;
  /** 1 si espera "cambiar las piezas" (planta). */
  tarea: number;
  dueno: number;
  dia: number;
  /** % de la última hora (planta: lo que trabajó; tanque: lo que creció hoy). */
  pct: number;
  // ---- puerta
  /** Horas que queda abierta (−1: hasta que alguien la cierre). */
  abierta: number;
  quien: number;
  fiesta: number;
  // ---- planta
  horas: number;
  avisada: number;
  // ---- tanque de cultivo
  cultivo: number;
  enfermo: number;
  sana: number;
  // ---- pozo
  baja: number;
  sube: number;
  // ---- sol
  on: number;
  guardia: number;
  // ---- cartas y plazos (pozo y sol)
  card: number;
  vence: number;
  arriesga: number;
}

function nuevaObra(k: number, pos: number): ObraS {
  return {
    k, pos, hecha: 0, tarea: 0, dueno: -1, dia: 0, pct: 0, abierta: 0, quien: -1, fiesta: 0, horas: 0, avisada: 0,
    cultivo: 0, enfermo: 0, sana: 0, baja: 0, sube: 0, on: 0, guardia: -1, card: -1, vence: -1, arriesga: 0,
  };
}

/** Estado de un cuarto sellado, por su casilla clave. */
export interface EstadoCuarto {
  al: number;
  /** Agua cerrada (unidades) y si la última que entró venía sucia (0..100). */
  agua: number;
  sucia: number;
  /** 1 si ya se dio la señal de aire bajo / de falta (se rearma al volver sobre la señal). */
  bajo: number;
  falta: number;
  /** Mínimo % de aire del día y días seguidos de las pruebas. */
  min: number;
  diasAire: number;
  diasAgua: number;
  /** 1 si ya se avisó que el agua baja. */
  aguaBaja: number;
  /** Tick hasta el que la sala queda sofocante (sol desbordado). */
  horno: number;
}
const nuevoCuarto = (al: number): EstadoCuarto => ({ al, agua: 0, sucia: 0, bajo: 0, falta: 0, min: 100, diasAire: 0, diasAgua: 0, aguaBaja: 0, horno: -1 });

interface Bloque {
  v: number;
  dados: string[];
  obras: ObraS[];
  cuartos: [number, EstadoCuarto][];
  desmayo: [number, number][];
  firsts: number;
  cardAire: number;
  cardPlanta: number;
  mejorAgua: number;
  mejorAire: number;
}

const nom = (s: string) => s || "Alguien";
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Sellado {
  readonly sim: Sim;
  readonly st: SystemsState;
  readonly dif: IndustriaDificultad;
  readonly aviso: { calor: number; sol: number };
  activo = false;
  dados = new Set<string>();
  obras: ObraS[] = [];
  /** Estado de cada cuarto sellado por su casilla clave (se guarda). */
  estado = new Map<number, EstadoCuarto>();
  /** Persona → tick hasta el que no vuelve a desmayarse. */
  desmayo = new Map<number, number>();
  firsts = 0;
  cardAire = -1;
  cardPlanta = -1;
  /** Lo mejor alcanzado en las pruebas (días seguidos). */
  mejorAgua = 0;
  mejorAire = 0;
  version = 0;
  // ---- lo que se rehace (no se guarda)
  cuartos: CuartoSellado[] = [];
  private enCuarto = new Map<number, number>();
  private cacheVer = -1;
  private cacheSize = -1;
  private sucio = true;
  /** Gente de cada cuarto en la última hora. */
  gente: number[] = [];
  private marHondo = -2;

  constructor(sim: Sim, st: SystemsState, dificultad?: string) {
    this.sim = sim;
    this.st = st;
    this.dif = industriaDe(dificultad);
    this.aviso = avisoDe(dificultad);
  }

  private get m() {
    return this.sim.map;
  }
  private hora(): number {
    return Math.floor((this.sim.tick % TICKS_PER_DAY) / HORA_TICKS);
  }
  private hoy(): number {
    return Math.floor(this.sim.tick / TICKS_PER_DAY);
  }

  // ---------------------------------------------------------------- saber y arranque

  sabe(id: string): boolean {
    return this.dados.has(id) || !!saberOf(this.sim)?.has(id);
  }

  dar(ids: readonly string[]): void {
    for (const id of ids) if ((SABERES_SELLADO as readonly string[]).includes(id)) this.dados.add(id);
    this.activar();
  }

  activar(): void {
    if (this.activo) return;
    this.activo = true;
    const sim = this.sim;
    sim.saveHooks.set(SELLADO_BLOB, () => this.serialize());
    const g = ganchosIndustria(sim);
    const antes = g.potencia;
    g.potencia = {
      da: () => {
        const p = this.potencia();
        const a = antes?.da();
        return a ? { n: p.n + a.n, causa: a.causa || p.causa } : p;
      },
    };
    g.sellado = { aire: (i) => this.aireEn(i) };
    g.pruebas.set("estrellas_agua", () => {
      const n = Math.max(this.mejorAgua, ...this.cuartos.map((c) => this.estado.get(c.key)?.diasAgua ?? 0), 0);
      return { ok: n >= PRUEBA_AGUA_DIAS, linea: n > 0 ? `El agua cerrada sostuvo ${n} de ${PRUEBA_AGUA_DIAS} días seguidos` : "Ningún cuarto sellado vive de su agua cerrada todavía" };
    });
    g.pruebas.set("estrellas_aire", () => {
      const n = Math.max(this.mejorAire, ...this.cuartos.map((c) => this.estado.get(c.key)?.diasAire ?? 0), 0);
      return { ok: n >= PRUEBA_AIRE_DIAS, linea: n > 0 ? `Un cuarto sellado respiró su propio aire ${n} de ${PRUEBA_AIRE_DIAS} días` : "Ningún cuarto sellado respira su propio aire todavía" };
    });
    const ai = aireOf(sim);
    if (ai) sellarBolsas(ai, (i) => this.puertaCerrada(i));
    const h = huertosOf(sim);
    if (h) ponerTanques(h, () => this.comidaDia());
  }

  // ---------------------------------------------------------------- cuartos

  obraEn(pos: number): ObraS | undefined {
    return this.obras.find((o) => o.pos === pos);
  }
  private puertaCerrada(i: number): boolean {
    const o = this.obras.length ? this.obraEn(i) : undefined;
    return !!o && o.k === K("sello") && o.hecha === 1;
  }

  /** Rehace los cuartos si cambió el mapa o las puertas (en la pasada de la hora, nunca al mirar). */
  private armar(): void {
    const m = this.m;
    if (!this.sucio && this.cacheVer === m.version && this.cacheSize === m.size) return;
    this.sucio = false;
    this.cacheVer = m.version;
    this.cacheSize = m.size;
    const puertas = this.obras.filter((o) => o.k === K("sello") && o.hecha === 1).map((o) => o.pos);
    const set = new Set(puertas);
    const nuevos = cuartosDe(m, puertas, (i) => set.has(i), SELLADO_MAX);
    // El estado sigue a la casilla clave vieja que quede dentro de un cuarto nuevo (la menor), con su aire acotado.
    const viejo = this.estado;
    const est = new Map<number, EstadoCuarto>();
    this.enCuarto = new Map();
    nuevos.forEach((c, n) => {
      for (const t of c.tiles) this.enCuarto.set(t, n);
    });
    const keys = [...viejo.keys()].sort((a, b) => a - b);
    for (const k of keys) {
      const n = this.enCuarto.get(k);
      if (n === undefined) continue;
      const c = nuevos[n];
      if (est.has(c.key)) continue;
      const e = { ...viejo.get(k)! };
      e.al = Math.min(e.al, alientosAl(c.tiles.length, 100));
      est.set(c.key, e);
    }
    for (const c of nuevos) if (!est.has(c.key)) est.set(c.key, nuevoCuarto(alientosAl(c.tiles.length, this.afuera(c.z))));
    for (const c of nuevos) {
      const e = est.get(c.key)!;
      e.agua = Math.min(e.agua, this.capAgua(c));
    }
    this.cuartos = nuevos;
    this.estado = est;
    this.version++;
  }

  /** El cuarto sellado de una casilla (índice en `cuartos`), o −1. */
  cuartoDe(i: number): number {
    return this.enCuarto.get(i) ?? -1;
  }
  /** % de aire en la casilla (100 fuera de un cuarto sellado). Solo lee. */
  aireEn(i: number): number {
    const n = this.cuartoDe(i);
    if (n < 0) return 100;
    const c = this.cuartos[n];
    return airePct(this.estado.get(c.key)?.al ?? 0, c.tiles.length);
  }
  private nombreCuarto(c: CuartoSellado): string {
    return T.cuarto(c.z, c.tiles.length);
  }
  private obrasDe(c: CuartoSellado, k: ObraSelladoK): ObraS[] {
    const n = this.cuartos.indexOf(c);
    return this.obras.filter((o) => o.k === K(k) && o.hecha === 1 && this.enCuarto.get(o.pos) === n);
  }

  // ---------------------------------------------------------------- lo hondo (HondoHook de 10f)

  private capa(z: number): string | null {
    return ganchosEdades(this.sim).hondo?.capa(z) ?? null;
  }
  /** % de aire de afuera en el nivel z (100 sin lo hondo). */
  afuera(z: number): number {
    const c = this.capa(z);
    return c ? (AFUERA_CAPA[c] ?? 100) : 100;
  }
  /** Primer nivel del Mar de Brasa (−1 sin lo hondo). */
  private mar(): number {
    if (this.marHondo !== -2) return this.marHondo;
    const h = ganchosEdades(this.sim).hondo;
    this.marHondo = -1;
    if (h) for (let z = 0; z < this.m.d; z++) if (h.capa(z) === "mar_de_brasa") {
      this.marHondo = z;
      break;
    }
    return this.marHondo;
  }

  // ---------------------------------------------------------------- fuerza

  /** Lo que da este tramo a la red (pozos y soles). */
  potencia(): { n: number; causa: string } {
    let n = 0;
    for (const o of this.obras) {
      if (o.hecha !== 1) continue;
      if (o.k === K("pozo_calor")) n += o.baja ? FUERZA_DA_INDUSTRIA.pozo_calor >> 1 : FUERZA_DA_INDUSTRIA.pozo_calor;
      if (o.k === K("sol_de_abajo") && o.on) n += FUERZA_DA_INDUSTRIA.sol_de_abajo;
    }
    return { n, causa: n > 0 ? "el calor de abajo" : "" };
  }
  /** % de fuerza para las plantas de aire, y si nadie mide la fuerza (hueco: a pleno). */
  fuerzaPlantas(): { pct: number; sinMedidor: boolean } {
    const plantas = this.obras.filter((o) => o.k === K("planta_aire") && o.hecha === 1 && o.horas < PLANTA_VIDA_H).length;
    if (!plantas) return { pct: 100, sinMedidor: false };
    const da = potenciaDe(this.sim).n;
    if (da <= 0 && !ganchosEdades(this.sim).fuerza) return { pct: 100, sinMedidor: true };
    return { pct: clamp(Math.floor((da * 100) / (plantas * FUERZA_PIDE_INDUSTRIA.planta_aire)), 0, 100), sinMedidor: false };
  }

  // ---------------------------------------------------------------- calor

  /** Calor del cuarto sellado (0..100). Solo lee. */
  calorDe(c: CuartoSellado): number {
    const e = this.estado.get(c.key);
    if (e && e.horno > this.sim.tick) return CALOR_DESBORDE;
    let v = CALOR_CAPA[this.capa(c.z) ?? ""] ?? 0;
    for (const o of this.obrasDe(c, "pozo_calor")) v += CALOR_POZO + (o.sube ? CALOR_POZO_SUBE : 0);
    for (const o of this.obrasDe(c, "sol_de_abajo")) if (o.on) v += CALOR_SOL;
    const vi = vistaOf(this.sim);
    if (vi) for (const t of c.tiles) if (vi.objetoEn(t)?.t === OBJ_VENTILADOR) v -= CALOR_VENTILADOR;
    return clamp(v, 0, 100);
  }
  /** Calor en la casilla de una obra (su cuarto sellado; fuera de uno, el de su capa y su pozo). */
  calorEn(pos: number): number {
    const n = this.cuartoDe(pos);
    if (n >= 0) return this.calorDe(this.cuartos[n]);
    const o = this.obraEn(pos);
    let v = CALOR_CAPA[this.capa(this.m.zOf(pos)) ?? ""] ?? 0;
    if (o?.k === K("pozo_calor") && o.hecha) v += CALOR_POZO + (o.sube ? CALOR_POZO_SUBE : 0);
    return clamp(v, 0, 100);
  }

  // ---------------------------------------------------------------- agua cerrada

  capAgua(c: CuartoSellado): number {
    return this.obrasDe(c, "tanque_agua").length * TANQUE_AGUA_CAP;
  }
  /** Agua viva para reponer junto a los tanques del cuarto (su nivel o el de abajo); su cuenca, o null. */
  private fuenteDe(c: CuartoSellado): { cuenca: number } | null {
    const m = this.m;
    const aq = aguaOf(this.sim);
    for (const o of this.obrasDe(c, "tanque_agua")) {
      const x = m.xOf(o.pos), y = m.yOf(o.pos), z = m.zOf(o.pos);
      for (const dz of [0, 1])
        for (let dy = -REPONE_R; dy <= REPONE_R; dy++)
          for (let dx = -REPONE_R; dx <= REPONE_R; dx++) {
            if (!m.inBounds(x + dx, y + dy, z + dz)) continue;
            const i = m.idx(x + dx, y + dy, z + dz);
            if (m.tiles[i] === Tile.Water) return { cuenca: aq ? aq.basinAt(i) : -1 };
          }
    }
    return null;
  }
  /** Días que alcanza el agua cerrada sin reponer (null si nadie bebe). */
  alcanza(c: CuartoSellado): number | null {
    const e = this.estado.get(c.key);
    const n = this.gente[this.cuartos.indexOf(c)] ?? 0;
    const pierde = Math.ceil((n * BEBE_DIA * (100 - RECICLA_PCT)) / 100);
    return pierde <= 0 ? null : Math.floor((e?.agua ?? 0) / pierde);
  }

  // ---------------------------------------------------------------- tanques de cultivo

  /** % al que crece un tanque y su falta (ley del mínimo). Solo lee. */
  creceTanque(o: ObraS): { pct: number; falta: string } {
    const cult = CULTIVO_TANQUE[CULTIVOS_TANQUE[o.cultivo] ?? "algas"];
    const out: [number, string][] = [];
    if (o.enfermo) out.push([0, T.falta.enfermo]);
    const n = this.cuartoDe(o.pos);
    const c = n >= 0 ? this.cuartos[n] : null;
    const e = c ? this.estado.get(c.key) : undefined;
    const aguaViva = !c && this.aguaCercaDe(o.pos);
    out.push([e && e.agua > 0 ? 100 : aguaViva ? 75 : 0, T.falta.agua]);
    if (cult.luz) {
      const rayo = ganchosIndustria(this.sim).rayo;
      if (!rayo) out.push([0, T.falta.sinRed]);
      else out.push([rayo.luz(barrioDe(this.m.xOf(o.pos), this.m.yOf(o.pos), this.m.w)) ? 100 : 0, T.falta.oscuro]);
    }
    if (this.calorEn(o.pos) >= CALOR_SOFOCANTE) out.push([50, T.falta.calor]);
    if (CULTIVOS_TANQUE[o.cultivo] === "peces" && !(c && this.obrasDe(c, "tanque_cultivo").some((x) => x.cultivo === 0 && !x.enfermo))) out.push([50, T.falta.algas]);
    let pct = 100, falta = "";
    for (const [v, f] of out) if (v < pct) {
      pct = v;
      falta = f;
    }
    return { pct, falta };
  }
  private aguaCercaDe(pos: number): boolean {
    const m = this.m;
    const x = m.xOf(pos), y = m.yOf(pos), z = m.zOf(pos);
    for (let dy = -REPONE_R; dy <= REPONE_R; dy++)
      for (let dx = -REPONE_R; dx <= REPONE_R; dx++) if (m.inBounds(x + dx, y + dy, z) && m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Water) return true;
    return false;
  }
  /** Comida por día que se espera de los tanques (la suma a lo que se espera de los huertos). Solo lee. */
  comidaDia(): number {
    let n = 0;
    for (const o of this.obras) if (o.k === K("tanque_cultivo") && o.hecha) n += Math.floor((CULTIVO_TANQUE[CULTIVOS_TANQUE[o.cultivo] ?? "algas"].comida * this.creceTanque(o).pct) / 100);
    return n;
  }

  // ---------------------------------------------------------------- personas

  private nombre(p: number): string {
    return p >= 0 ? (this.sim.names[p] ?? "Alguien") : "";
  }
  private agenteDe(persona: number): number {
    if (persona < 0) return -1;
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === persona && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) return a;
    return -1;
  }

  // ---------------------------------------------------------------- órdenes

  probar(k: ObraSelladoK, pos: number): string | null {
    const sim = this.sim, m = this.m;
    const def = OBRA_SELLADO[k];
    if (!Number.isInteger(pos) || pos < 0 || pos >= m.size) return T.no.suelo;
    if (!this.sabe(def.saber)) return T.no.saber(def.nombre);
    if (this.obraEn(pos) || vistaOf(sim)?.objetoEn(pos) || this.st.jobs.jobAt[pos] >= 0 || m.marks[pos] !== Mark.None) return T.no.ocupado;
    if (m.tiles[pos] !== Tile.Open || m.zOf(pos) === 0 && k !== "tanque_agua" && k !== "tanque_cultivo") return T.no.suelo;
    if (this.obras.length >= OBRAS_SELLADO_TOPE) return T.no.tope(OBRAS_SELLADO_TOPE);
    if (sim.stock.stone < def.piedra) return T.no.piedra(def.piedra);
    if (k === "pozo_calor") {
      const c = this.capa(m.zOf(pos));
      if (!c) return T.no.hondo;
      if (c === "mar_de_brasa" || c === "fundido") return T.no.muyHondo;
      if (c !== "roca_honda") return T.no.pocoHondo;
    }
    return null;
  }

  orden(c: OrdenSellado): void {
    if (!this.activo && !SABERES_SELLADO.some((id) => this.sabe(id))) return;
    this.activar();
    const sim = this.sim;
    if (c.act === "poner") {
      if (!(OBRAS_SELLADO as readonly string[]).includes(c.k)) return;
      const no = this.probar(c.k, c.pos);
      if (no) return sim.say(no);
      const def = OBRA_SELLADO[c.k];
      sim.stock.stone -= def.piedra;
      this.obras.push(nuevaObra(K(c.k), c.pos));
      this.obras.sort((a, b) => a.pos - b.pos);
      if (c.k === "sello") this.m.setMark(c.pos, MARCA_SELLO);
      this.trabajo(c.pos);
      sim.say(T.dicho.puesta(def.nombre));
      this.version++;
      return;
    }
    const o = this.obraEn(c.pos);
    if (!o) return sim.say(T.no.nada);
    const k = OBRAS_SELLADO[o.k];
    if (c.act === "quitar") {
      this.quitar(o);
      this.version++;
      return;
    }
    if ((c.act === "abrir" || c.act === "cerrar") && k === "sello" && o.hecha) {
      if (c.act === "abrir") this.abrirPuerta(o.pos, -1, false, -1);
      else this.cerrarPuerta(o);
    } else if (c.act === "piezas" && k === "planta_aire" && o.hecha && !o.tarea) {
      o.tarea = 1;
      this.trabajo(o.pos);
    } else if (c.act === "cultivo" && k === "tanque_cultivo") {
      const n = CULTIVOS_TANQUE.indexOf(c.c);
      if (n < 0) return;
      o.cultivo = n;
      o.enfermo = 0;
      sim.say(T.dicho.cultivo(CULTIVO_TANQUE[c.c].nombre));
    } else if (c.act === "guardia" && k === "sol_de_abajo" && this.agenteDe(c.persona) >= 0) {
      o.guardia = c.persona;
      sim.say(T.dicho.guardia(this.nombre(c.persona)));
    } else if (c.act === "sol" && k === "sol_de_abajo" && o.hecha) {
      o.on = c.on ? 1 : 0;
      if (!o.on) this.cerrarPlazo(o);
      sim.say(T.dicho.sol(!!o.on));
    }
    this.objeto(o);
    this.version++;
  }

  /** Deja abierta una puerta sellada (la fiesta, o quien la abre): `horas` −1 hasta que la cierren. */
  abrirPuerta(pos: number, persona: number, fiesta: boolean, horas = fiesta ? FIESTA_H : -1): boolean {
    const o = this.obraEn(pos);
    if (!o || o.k !== K("sello") || !o.hecha) return false;
    o.abierta = horas < 0 ? -1 : Math.max(1, horas);
    o.quien = persona;
    o.fiesta = fiesta ? 1 : 0;
    if (persona >= 0) this.sim.say(T.dicho.abierta(this.nombre(persona)));
    this.objeto(o);
    this.version++;
    return true;
  }
  private cerrarPuerta(o: ObraS): void {
    if (!o.abierta) return;
    o.abierta = 0;
    o.fiesta = 0;
    this.sim.say(T.dicho.cerrada);
    this.objeto(o);
  }

  private quitar(o: ObraS): void {
    const sim = this.sim;
    this.cancelar(o.pos);
    if (this.m.marks[o.pos] === MARCA_SELLO) this.m.clearMark(o.pos);
    vistaOf(sim)?.quitarEn(o.pos, OBJ_DE[OBRAS_SELLADO[o.k]]);
    this.obras = this.obras.filter((x) => x !== o);
    sim.stock.stone += Math.floor(OBRA_SELLADO[OBRAS_SELLADO[o.k]].piedra / 2);
    sim.say(T.dicho.quitada(OBRA_SELLADO[OBRAS_SELLADO[o.k]].nombre));
    if (o.k === K("sello")) this.puertasCambiaron();
  }
  private puertasCambiaron(): void {
    this.sucio = true;
    const ai = aireOf(this.sim);
    if (ai) olvidarBolsas(ai);
  }

  // ---------------------------------------------------------------- trabajos

  private trabajo(pos: number): void {
    const jobs = this.st.jobs;
    if (jobs.jobAt[pos] < 0) jobs.create(pos, JOB_SELLADO);
  }
  private cancelar(pos: number): void {
    const jobs = this.st.jobs;
    const id = jobs.jobAt[pos];
    if (id >= 0 && jobs.kind[id] === JOB_SELLADO) cancelJob(this.sim, this.st, id);
  }
  tiempoDe(t: number): number {
    const o = this.obraEn(t);
    return o ? (o.hecha ? 300 : OBRA_SELLADO[OBRAS_SELLADO[o.k]].ticks) : 300;
  }
  private asegurarTrabajos(): void {
    for (const o of this.obras) {
      if (o.hecha && !o.tarea) continue;
      if (o.k === K("sello") && !o.hecha && this.m.marks[o.pos] !== MARCA_SELLO) this.m.setMark(o.pos, MARCA_SELLO);
      this.trabajo(o.pos);
    }
  }

  /** Terminó un trabajo del tramo en t, hecho por el colono a. */
  completar(t: number, a: number): void {
    const sim = this.sim;
    const persona = sim.agents.nameId[a];
    const o = this.obraEn(t);
    if (!o) return;
    const k = OBRAS_SELLADO[o.k];
    const def = OBRA_SELLADO[k];
    if (!o.hecha) {
      o.hecha = 1;
      o.dueno = persona;
      o.dia = this.hoy();
      if (k === "sello") {
        if (this.m.marks[t] === MARCA_SELLO) this.m.clearMark(t);
        this.puertasCambiaron();
      }
      if (k === "tanque_agua") this.sucio = true;
      if (k === "sol_de_abajo") {
        o.on = 1;
        o.guardia = persona;
      }
      sim.say(T.dicho.hecha(nom(this.nombre(persona)), def.nombre));
      this.primera(o, persona);
    } else if (o.tarea) {
      o.tarea = 0;
      o.horas = 0;
      o.avisada = 0;
      sim.say(T.dicho.piezas(nom(this.nombre(persona))));
    }
    this.objeto(o);
    this.version++;
  }

  private primera(o: ObraS, persona: number): void {
    const bit = 1 << o.k;
    if (this.firsts & bit) return;
    this.firsts |= bit;
    const k = OBRAS_SELLADO[o.k];
    const def = OBRA_SELLADO[k];
    const sim = this.sim;
    const n = nom(this.nombre(persona));
    vistaOf(sim)?.momentoOtro(`sellado:${k}`, def.nombre, def.primera.replace("{n}", n), persona, o.pos);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, ...(persona >= 0 ? { a: persona } : {}), s: `ind:sellado:${k}`, x: def.cronica.replace("{n}", n) });
  }

  private publicar(k: HechoIndustria, casilla: number, persona: number, causa: string): void {
    publicarIndustria(this.sim, { k, tick: this.sim.tick, persona, casilla, ciudad: 0, causa });
  }

  // ---------------------------------------------------------------- la hora

  horaPasa(): void {
    const sim = this.sim;
    if (!this.activo) {
      if (this.hora() === 0 && SABERES_SELLADO.some((id) => saberOf(sim)?.has(id))) this.activar();
      return;
    }
    this.asegurarTrabajos();
    this.armar();
    const nC = this.cuartos.length;
    // 1. Quién respira en cada cuarto y quién pasa por cada puerta (al pasar, la cierra tras de sí).
    const pisadas = this.contar();
    const gente = this.gente;
    // 2. Las plantas: fuerza, desgaste y su aviso.
    const fz = this.fuerzaPlantas();
    for (const o of this.obras) {
      if (o.k !== K("planta_aire") || !o.hecha) continue;
      const n = this.cuartoDe(o.pos);
      const parada = o.horas >= PLANTA_VIDA_H;
      o.pct = parada || n < 0 ? 0 : fz.pct;
      if (o.pct > 0) {
        const e = this.estado.get(this.cuartos[n].key)!;
        const forzada = airePct(e.al, this.cuartos[n].tiles.length) < AIRE_AVISO;
        o.horas = Math.min(PLANTA_VIDA_H, o.horas + (forzada ? 2 : 1));
      }
      const quedanDias = Math.floor((PLANTA_VIDA_H - o.horas) / 24);
      if (!o.avisada && !o.tarea && quedanDias <= this.dif.aireAvisoDias) {
        o.avisada = 1;
        if (this.cardPlanta < 0) this.cardPlanta = sim.addCard({ title: T.cartas.planta.titulo, text: T.cartas.planta.texto(quedanDias), options: [...T.cartas.planta.ops], gravity: "amenaza", cause: T.cartas.planta.causa, source: "ind:sellado:planta", lugar: o.pos });
      }
      this.objeto(o);
    }
    // 3. El aire de cada cuarto.
    for (let n = 0; n < nC; n++) {
      const c = this.cuartos[n];
      const e = this.estado.get(c.key)!;
      let fabrica = 0, gastan = gente[n];
      for (const o of this.obrasDe(c, "planta_aire")) fabrica += Math.floor((PLANTA_AIRE_DA * o.pct) / 100);
      for (const o of this.obrasDe(c, "tanque_cultivo")) {
        if (o.cultivo !== 0) continue;
        if (o.enfermo) gastan++;
        else fabrica += Math.floor((TANQUE_ALGAS_DA * this.creceTanque(o).pct) / 100);
      }
      let al = aireHora(e.al, c.tiles.length, gastan, fabrica);
      const fuera = alientosAl(c.tiles.length, this.afuera(c.z));
      let porPuerta: ObraS | null = null;
      for (const p of c.puertas) {
        const o = this.obraEn(p)!;
        if (o.abierta) {
          al = mezclar(al, fuera, MEZCLA_ABIERTA);
          porPuerta ??= o;
        } else if (pisadas.has(p)) al = mezclar(al, fuera, MEZCLA_PASO);
      }
      e.al = clamp(al, 0, alientosAl(c.tiles.length, 100));
      const pct = airePct(e.al, c.tiles.length);
      if (pct < e.min) e.min = pct;
      this.senales(c, n, e, pct, gastan, fabrica, porPuerta);
    }
    // 4. Las puertas que se cierran solas (la fiesta termina) y su luz.
    for (const o of this.obras) {
      if (o.k !== K("sello") || !o.hecha) continue;
      if (o.abierta > 0 && --o.abierta === 0) o.fiesta = 0;
      this.objeto(o);
    }
    // 5. El pozo que se cavó de más y el sol de abajo.
    for (const o of this.obras) {
      if (!o.hecha) continue;
      if (o.k === K("pozo_calor")) this.horaPozo(o);
      else if (o.k === K("sol_de_abajo")) this.horaSol(o);
    }
    // 6. Lo que quema un cuarto que es un horno (no en calmo; una vez por día a la primera hora).
    if (this.hora() === 1 && this.dif.calderaDano !== "leve") for (let n = 0; n < nC; n++) if (this.calorDe(this.cuartos[n]) >= CALOR_DESBORDE) this.quemar(n);
    if (this.cardAire >= 0 && !sim.cards.some((cd) => cd.id === this.cardAire)) this.cardAire = -1;
    if (this.cardPlanta >= 0 && !sim.cards.some((cd) => cd.id === this.cardPlanta)) this.cardPlanta = -1;
  }

  /** Cuenta quién respira en cada cuarto (N0 y N1) en `gente`; devuelve las puertas que alguien pisa ahora. */
  private contar(): Set<number> {
    const ag = this.sim.agents;
    const nC = this.cuartos.length;
    const gente = new Array<number>(nC).fill(0);
    const pisadas = new Set<number>();
    if (nC) {
      ag.tierLists();
      for (const [lista, cnt] of [[ag.n0, ag.n0Count], [ag.n1, ag.n1Count]] as [Int32Array, number][])
        for (let k = 0; k < cnt; k++) {
          const a = lista[k];
          if (ag.activity[a] === Activity.Dead) continue;
          const n = this.enCuarto.get(ag.pos[a]);
          if (n !== undefined) gente[n]++;
          else if (this.puertaCerrada(ag.pos[a])) pisadas.add(ag.pos[a]);
        }
    }
    this.gente = gente;
    return pisadas;
  }

  /** Señales y efectos del aire de un cuarto (bajo la señal y bajo la falta). */
  private senales(c: CuartoSellado, n: number, e: EstadoCuarto, pct: number, gastan: number, fabrica: number, puerta: ObraS | null): void {
    const sim = this.sim;
    const quien = puerta ? puerta.quien : -1;
    const porque = puerta
      ? (puerta.fiesta ? T.causa.fiesta(nom(this.nombre(quien))) : T.causa.abierta(nom(this.nombre(quien))))
      : this.obrasDe(c, "tanque_cultivo").some((o) => o.enfermo) ? T.causa.tanque : T.causa.gente(gastan, fabrica);
    if (pct >= AIRE_AVISO + 5) e.bajo = 0;
    if (pct >= AIRE_FALTA + 5) e.falta = 0;
    if (pct < AIRE_AVISO && !e.bajo) {
      e.bajo = 1;
      sim.say(T.dicho.aireBajo(this.nombreCuarto(c)));
      this.publicar("aire:bajo", c.key, quien, porque);
      if (this.dif.aireMata === false && this.dif.calderaCarta && this.cardAire < 0)
        this.cardAire = sim.addCard({ title: T.cartas.aireBajo.titulo, text: T.cartas.aireBajo.texto(this.nombreCuarto(c), pct, porque), options: [], gravity: "amenaza", cause: T.cartas.aireBajo.causa, source: "ind:sellado:aire", lugar: c.key, ...(quien >= 0 ? { personId: quien } : {}) });
    }
    if (pct < AIRE_FALTA) {
      if (!e.falta) {
        e.falta = 1;
        this.publicar("aire:falta", c.key, quien, porque);
      }
      this.faltaAire(n, pct, porque);
    }
  }

  /** Quien está en un cuarto sin aire se desmaya (calmo: leve; clásico: grave, por la fiebre; desquiciado: muere a 0). */
  private faltaAire(n: number, pct: number, porque: string): void {
    const sim = this.sim;
    const ag = sim.agents;
    const ctx = eventsOf(sim)?.ctx;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead || this.enCuarto.get(ag.pos[a]) !== n) continue;
      const p = ag.nameId[a];
      if (this.dif.aireMata && pct === 0 && (this.desmayo.get(p) ?? -1) > sim.tick) {
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: p, s: "ind:sellado:asfixia", x: T.cronica.asfixia(this.nombre(p)) });
        kill(sim, this.st, a, "falta de aire", `${porque}; el aire del cuarto sellado se acabó.`);
        continue;
      }
      if ((this.desmayo.get(p) ?? -1) > sim.tick) continue;
      this.desmayo.set(p, sim.tick + TICKS_PER_DAY);
      if (ctx) injure(ctx, p, this.dif.calderaDano !== "leve", T.causa.desmayo, "golpe");
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: p, s: "ind:sellado:desmayo", x: T.cronica.desmayo(this.nombre(p)) });
    }
  }

  private quemar(n: number): void {
    const sim = this.sim;
    const ctx = eventsOf(sim)?.ctx;
    if (!ctx) return;
    const ag = sim.agents;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead || this.enCuarto.get(ag.pos[a]) !== n) continue;
      injure(ctx, ag.nameId[a], this.dif.calderaDano === "muerte", T.causa.pozo, "quemadura");
    }
  }

  private horaPozo(o: ObraS): void {
    const sim = this.sim;
    if (o.sube || o.baja) return;
    const h = ganchosEdades(sim).hondo;
    const mar = this.mar();
    if (!h || mar < 0) return;
    if (o.vence < 0) {
      if (h.abiertoHasta() < mar - POZO_MAR_NIVELES || !this.cavadoDeMas(o.pos, mar)) return;
      o.vence = sim.tick + this.aviso.calor * TICKS_PER_DAY;
      o.card = sim.addCard({ title: T.cartas.calor.titulo, text: T.cartas.calor.texto(this.aviso.calor), options: [...T.cartas.calor.ops], gravity: "amenaza", cause: T.cartas.calor.causa, source: "ind:sellado:calor", lugar: o.pos, auto: 0 });
      this.objeto(o);
      return;
    }
    if (sim.tick >= o.vence) {
      o.sube = 1;
      o.vence = -1;
      o.card = -1;
      this.publicar("pozo_calor:sube", o.pos, o.dueno, T.causa.pozo);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "ind:sellado:calor", x: "Subió el calor del pozo hondo." });
      this.objeto(o);
    }
  }
  private cavadoDeMas(pos: number, mar: number): boolean {
    const m = this.m;
    const x = m.xOf(pos), y = m.yOf(pos);
    for (let z = Math.max(m.zOf(pos) + 1, mar - POZO_MAR_NIVELES); z < Math.min(m.d, mar + 1); z++)
      for (let dy = -POZO_R; dy <= POZO_R; dy++)
        for (let dx = -POZO_R; dx <= POZO_R; dx++) if (m.inBounds(x + dx, y + dy, z) && m.walkable(m.idx(x + dx, y + dy, z))) return true;
    return false;
  }

  /** Por qué el sol de abajo está sin vigilar (null si todo está en orden). */
  solMal(o: ObraS): string | null {
    const n = this.cuartoDe(o.pos);
    if (n < 0 || this.cuartos[n].puertas.some((p) => this.obraEn(p)?.abierta)) return T.cartas.sol.sinSello;
    const a = this.agenteDe(o.guardia);
    if (a < 0 || this.sim.agents.tier[a] !== Tier.Detailed || eventsOf(this.sim)?.ctx.injured(o.guardia)) return T.cartas.sol.sinGuardia;
    return null;
  }
  private horaSol(o: ObraS): void {
    const sim = this.sim;
    if (!o.on) return;
    const mal = this.solMal(o);
    if (!mal) {
      if (o.vence >= 0) this.cerrarPlazo(o);
      return;
    }
    if (o.vence < 0) {
      o.vence = sim.tick + this.aviso.sol * TICKS_PER_DAY;
      o.arriesga = 0;
      o.card = sim.addCard({ title: T.cartas.sol.titulo, text: T.cartas.sol.texto(mal, this.aviso.sol), options: [...T.cartas.sol.ops], gravity: "amenaza", cause: T.cartas.sol.causa, source: "ind:sellado:sol", lugar: o.pos, auto: 0 });
      this.objeto(o);
      return;
    }
    if (sim.tick >= o.vence) {
      // Se desborda: se apaga y la sala queda sofocante unos días.
      o.on = 0;
      this.cerrarPlazo(o);
      const n = this.cuartoDe(o.pos);
      if (n >= 0) this.estado.get(this.cuartos[n].key)!.horno = sim.tick + DESBORDE_DIAS * TICKS_PER_DAY;
      sim.addCard({ title: T.cartas.desborda.titulo, text: T.cartas.desborda.texto(mal), options: [], gravity: "mala", cause: T.cartas.desborda.causa, source: "ind:sellado:desborda", lugar: o.pos });
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "ind:sellado:desborda", x: "El sol de abajo se desbordó y quedó apagado." });
      this.objeto(o);
    }
  }
  private cerrarPlazo(o: ObraS): void {
    o.vence = -1;
    o.card = -1;
    o.arriesga = 0;
  }

  onChoose(card: number, option: number): void {
    if (!this.activo) return;
    if (card === this.cardPlanta) {
      this.cardPlanta = -1;
      if (option === 0) for (const o of this.obras) if (o.k === K("planta_aire") && o.avisada && !o.tarea) {
        o.tarea = 1;
        this.trabajo(o.pos);
      }
      return;
    }
    const o = this.obras.find((x) => x.card === card);
    if (!o) return;
    if (o.k === K("pozo_calor")) {
      if (option === 0) {
        o.baja = 1;
        o.vence = -1;
      }
      o.card = -1;
    } else if (o.k === K("sol_de_abajo")) {
      if (option === 0) {
        o.on = 0;
        this.cerrarPlazo(o);
      } else o.arriesga = 1;
      o.card = -1;
    }
    this.objeto(o);
    this.version++;
  }

  // ---------------------------------------------------------------- el día

  diaPasa(): void {
    if (!this.activo) return;
    this.armar();
    this.contar();
    const sim = this.sim;
    // 1. El agua cerrada de cada cuarto.
    for (let n = 0; n < this.cuartos.length; n++) {
      const c = this.cuartos[n];
      const e = this.estado.get(c.key)!;
      const cap = this.capAgua(c);
      const beben = (this.gente[n] ?? 0) * BEBE_DIA;
      if (cap > 0) {
        const f = this.fuenteDe(c);
        const tanques = this.obrasDe(c, "tanque_agua").length;
        const falta = cap - e.agua;
        const entra = f ? Math.min(falta + Math.ceil((beben * (100 - RECICLA_PCT)) / 100), tanques * REPONE_DIA) : 0;
        if (f && entra > 0) e.sucia = f.cuenca >= 0 ? suciedadDe(sim, f.cuenca) : 0;
        e.agua = aguaCerradaUnidades(e.agua, cap, beben, entra, RECICLA_PCT);
        const pct = Math.floor((e.agua * 100) / cap);
        if (pct < AGUA_BAJA_PCT && !e.aguaBaja) {
          e.aguaBaja = 1;
          sim.say(T.dicho.aguaBaja(this.nombreCuarto(c)));
          this.publicar("agua_cerrada:baja", c.key, -1, f ? T.causa.aguaSinFuente(0) : T.causa.aguaSinFuente(Math.ceil((beben * (100 - RECICLA_PCT)) / 100)));
        } else if (pct >= AGUA_BAJA_PCT + 10) e.aguaBaja = 0;
        e.diasAgua = beben > 0 && e.agua > 0 ? e.diasAgua + 1 : 0;
      } else e.diasAgua = 0;
      const plantas = this.obrasDe(c, "planta_aire").some((o) => o.pct > 0) || this.obrasDe(c, "tanque_cultivo").some((o) => o.cultivo === 0 && !o.enfermo);
      e.diasAire = plantas && (this.gente[n] ?? 0) > 0 && e.min >= AIRE_AVISO ? e.diasAire + 1 : 0;
      e.min = 100;
      this.mejorAgua = Math.max(this.mejorAgua, e.diasAgua);
      this.mejorAire = Math.max(this.mejorAire, e.diasAire);
    }
    // 2. Los tanques de cultivo: enferman con el agua sucia, sanan con la limpia, y dan su comida.
    let comida = 0;
    for (const o of this.obras) {
      if (o.k !== K("tanque_cultivo") || !o.hecha) continue;
      const n = this.cuartoDe(o.pos);
      const e = n >= 0 ? this.estado.get(this.cuartos[n].key) : undefined;
      const sucia = !!e && e.agua > 0 && e.sucia >= SUCIA_ENFERMA;
      if (o.cultivo === 0 && !o.enfermo && sucia) {
        o.enfermo = 1;
        o.sana = 0;
        this.publicar("tanque:enfermo", o.pos, o.dueno, T.causa.tanqueSucio);
      } else if (o.enfermo && !sucia && ++o.sana >= TANQUE_SANA_DIAS) o.enfermo = 0;
      const r = this.creceTanque(o);
      o.pct = r.pct;
      comida += Math.floor((CULTIVO_TANQUE[CULTIVOS_TANQUE[o.cultivo] ?? "algas"].comida * r.pct) / 100);
      this.objeto(o);
    }
    if (comida > 0) sim.stock.food += comida;
    for (const [p, t] of [...this.desmayo]) if (t <= sim.tick) this.desmayo.delete(p);
    for (const o of this.obras) if (o.k === K("tanque_agua") && o.hecha) this.objeto(o);
  }

  // ---------------------------------------------------------------- vista

  private nObjeto(o: ObraS): number {
    const k = OBRAS_SELLADO[o.k];
    if (k === "sello") {
      if (o.abierta) return 2;
      const n = this.cuartosJunto(o.pos);
      return n.some((c) => airePct(this.estado.get(c.key)?.al ?? 0, c.tiles.length) < AIRE_AVISO) ? 1 : 0;
    }
    if (k === "planta_aire") return o.horas >= PLANTA_VIDA_H ? 3 : o.avisada ? 2 : o.pct > 0 ? 1 : 0;
    if (k === "tanque_agua") {
      const n = this.cuartoDe(o.pos);
      if (n < 0) return 0;
      const c = this.cuartos[n];
      const cap = this.capAgua(c);
      return cap ? Math.floor(((this.estado.get(c.key)?.agua ?? 0) * 10) / cap) : 0;
    }
    if (k === "tanque_cultivo") return o.cultivo + (o.enfermo ? 4 : 0);
    if (k === "pozo_calor") return o.sube ? 2 : o.vence >= 0 ? 2 : 1;
    return o.on ? (o.vence >= 0 ? 2 : 1) : 0;
  }
  private cuartosJunto(p: number): CuartoSellado[] {
    return this.cuartos.filter((c) => c.puertas.includes(p));
  }
  /** El objeto de la obra en la vista (OBJ_INDUSTRIA 112 a 117) con su número. */
  private objeto(o: ObraS): void {
    const vi = vistaOf(this.sim);
    if (!vi || !o.hecha) return;
    const t = OBJ_DE[OBRAS_SELLADO[o.k]];
    let ob = vi.objetoEn(o.pos);
    if (!ob || ob.t !== t) {
      if (ob) return;
      ob = vi.ponerCerca(t, 0, 0, false, o.pos) ?? undefined;
      if (!ob || ob.pos !== o.pos) return;
    }
    vi.ponerN(ob, this.nObjeto(o));
  }

  /** La tarjeta de una obra: título, líneas y botones. */
  tarjeta(pos: number): { titulo: string; lineas: string[]; botones: { act: string; label: string }[] } | null {
    const o = this.obraEn(pos);
    if (!o) return null;
    const k = OBRAS_SELLADO[o.k];
    const lineas: string[] = [];
    const botones: { act: string; label: string }[] = [];
    const n = this.cuartoDe(pos);
    const c = n >= 0 ? this.cuartos[n] : null;
    if (!o.hecha) lineas.push("En obra.");
    else if (k === "sello") {
      const junto = this.cuartosJunto(pos);
      lineas.push(T.tarjeta.puerta(!!o.abierta, this.nObjeto(o) === 0, this.nombre(o.quien)));
      if (!junto.length) lineas.push(T.noCierra);
      for (const cj of junto) lineas.push(T.tarjeta.aire(airePct(this.estado.get(cj.key)?.al ?? 0, cj.tiles.length), this.nombreCuarto(cj)));
      botones.push(o.abierta ? { act: "cerrar", label: "● Cerrar" } : { act: "abrir", label: "◌ Abrir" });
    } else if (k === "planta_aire") {
      if (o.horas >= PLANTA_VIDA_H) lineas.push(T.tarjeta.plantaParada);
      else lineas.push(T.tarjeta.planta(o.pct, Math.floor((PLANTA_VIDA_H - o.horas) / 24)));
      if (this.fuerzaPlantas().sinMedidor) lineas.push(T.tarjeta.sinMedidor);
      if (!c) lineas.push(T.noCierra);
      if (!o.tarea) botones.push({ act: "piezas", label: "⚙ Cambiar las piezas" });
    } else if (k === "tanque_agua") {
      if (!c) lineas.push(T.tarjeta.sinCuarto);
      else {
        lineas.push(T.tarjeta.agua(this.estado.get(c.key)?.agua ?? 0, this.capAgua(c)));
        lineas.push(T.tarjeta.alcanza(this.alcanza(c)));
      }
    } else if (k === "tanque_cultivo") {
      const r = this.creceTanque(o);
      lineas.push(T.tarjeta.crece(CULTIVO_TANQUE[CULTIVOS_TANQUE[o.cultivo]].nombre, r.pct, r.falta));
      if (o.enfermo) lineas.push(T.tarjeta.enfermo);
      for (const cu of CULTIVOS_TANQUE) if (CULTIVOS_TANQUE[o.cultivo] !== cu) botones.push({ act: `cultivo:${cu}`, label: CULTIVO_TANQUE[cu].nombre });
    } else if (k === "pozo_calor") lineas.push(T.tarjeta.pozo(o.baja ? FUERZA_DA_INDUSTRIA.pozo_calor >> 1 : FUERZA_DA_INDUSTRIA.pozo_calor, !!o.baja));
    else {
      lineas.push(T.tarjeta.sol(!!o.on, this.nombre(o.guardia)));
      botones.push({ act: "sol", label: o.on ? "◌ Apagar" : "● Encender" });
    }
    if (o.hecha) lineas.push(T.tarjeta.calor(palabraCalor(this.calorEn(pos))));
    if (c && k !== "sello") {
      const e = this.estado.get(c.key);
      lineas.push(T.tarjeta.aire(airePct(e?.al ?? 0, c.tiles.length), this.nombreCuarto(c)));
    }
    botones.push({ act: "quitar", label: "✕ Quitar" });
    return { titulo: OBRA_SELLADO[k].nombre, lineas, botones };
  }

  /** Lo que la vista dibuja: de a dos, casilla clave del cuarto sellado y su % de aire. */
  foto(): Pick<IndustriaFoto, "aire"> {
    const a: number[] = [];
    for (const c of this.cuartos) a.push(c.key, airePct(this.estado.get(c.key)?.al ?? 0, c.tiles.length));
    return { aire: Int32Array.from(a) };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Bloque = {
      v: INDUSTRIA_FORMAT,
      dados: [...this.dados].sort(),
      obras: this.obras.map((o) => ({ ...o })),
      cuartos: [...this.estado.entries()].sort((a, b) => a[0] - b[0]).map(([k, e]) => [k, { ...e }]),
      desmayo: [...this.desmayo.entries()].sort((a, b) => a[0] - b[0]),
      firsts: this.firsts,
      cardAire: this.cardAire,
      cardPlanta: this.cardPlanta,
      mejorAgua: this.mejorAgua,
      mejorAire: this.mejorAire,
    };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const b = parseSelladoBlob(buf);
    if (!b) return;
    const size = this.m.size;
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    this.dados = new Set(b.dados.filter((s) => (SABERES_SELLADO as readonly string[]).includes(s)));
    const base = nuevaObra(0, 0);
    this.obras = b.obras
      .filter((o) => o && typeof o === "object" && Number.isInteger(o.k) && o.k >= 0 && o.k < OBRAS_SELLADO.length && ok(o.pos))
      .map((o) => {
        const r = { ...base };
        for (const key of Object.keys(base) as (keyof ObraS)[]) if (typeof o[key] === "number" && Number.isFinite(o[key])) r[key] = o[key];
        return r;
      });
    const cbase = nuevoCuarto(0);
    this.estado = new Map(
      b.cuartos.filter((x) => Array.isArray(x) && ok(x[0]) && x[1] && typeof x[1] === "object").map(([k, e]) => {
        const r = { ...cbase };
        for (const key of Object.keys(cbase) as (keyof EstadoCuarto)[]) if (typeof e[key] === "number" && Number.isFinite(e[key])) r[key] = e[key];
        return [k, r] as [number, EstadoCuarto];
      }),
    );
    this.desmayo = new Map(b.desmayo.filter((x) => Array.isArray(x) && Number.isInteger(x[0]) && Number.isInteger(x[1])));
    this.firsts = b.firsts | 0;
    this.cardAire = b.cardAire | 0;
    this.cardPlanta = b.cardPlanta | 0;
    this.mejorAgua = Math.max(0, b.mejorAgua | 0);
    this.mejorAire = Math.max(0, b.mejorAire | 0);
    this.sucio = true;
  }
}

/** Valida un bloque "sellado" (lanza si está dañado; null si es de un FORMAT que no se conoce: empieza de cero). */
export function parseSelladoBlob(buf: ArrayBuffer): Bloque | null {
  const o = JSON.parse(new TextDecoder().decode(buf)) as Partial<Bloque>;
  if (!o || typeof o !== "object") throw new Error("Bloque sellado dañado.");
  if (o.v !== INDUSTRIA_FORMAT) return null;
  const arr = <X>(v: unknown): X[] => (Array.isArray(v) ? (v as X[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    v: o.v,
    dados: arr<string>(o.dados).filter((s) => typeof s === "string"),
    obras: arr<ObraS>(o.obras),
    cuartos: arr<[number, EstadoCuarto]>(o.cuartos),
    desmayo: arr<[number, number]>(o.desmayo),
    firsts: num(o.firsts, 0),
    cardAire: num(o.cardAire, -1),
    cardPlanta: num(o.cardPlanta, -1),
    mejorAgua: num(o.mejorAgua, 0),
    mejorAire: num(o.mejorAire, 0),
  };
}

const modulos = new WeakMap<Sim, Sellado>();
export function selladoOf(sim: Sim): Sellado | undefined {
  return modulos.get(sim);
}

/**
 * Instala las Estrellas Profundas (al final de registerSystems, en el orden de la fase 11: vapor, sucio, rayo, barrios,
 * tren, conquista, sellado, rarezas). Sin saber del tramo ni bloque guardado no hace nada más que mirar una vez por
 * día si la colonia ya sabe algo de esto.
 */
export function installSellado(sim: Sim, st: SystemsState, dificultad?: string): Sellado {
  const s = new Sellado(sim, st, dificultad);
  modulos.set(sim, s);
  const blob = sim.restoreBlobs?.[SELLADO_BLOB];
  if (blob) {
    s.restore(blob);
    delete sim.restoreBlobs![SELLADO_BLOB];
    s.activar();
  }
  st.jobs.custom[JOB_SELLADO] = {
    ticks: 300, time: (t) => s.tiempoDe(t), complete: (_id, t, a) => s.completar(t, a),
    label: (w) => (w ? "Trabajando en el aire cerrado" : "Yendo a la obra del aire cerrado"),
  };
  sim.onCommand("sellado" as Command["type"], (_s, c: Command) => {
    const o = c as unknown as OrdenSellado;
    if (o.type === "sellado") s.orden(o);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") s.onChoose(c.card, c.option);
  });
  sim.addSystem({ name: "sellado", period: HORA_TICKS, offset: 43, run: () => s.horaPasa() });
  sim.addSystem({ name: "sellado-dia", period: TICKS_PER_DAY, offset: 47, run: () => s.diaPasa() });
  return s;
}
