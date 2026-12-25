/**
 * Fase 11, tramo 11f: la conquista ("La conquista" y la fila 11f de "Fase 11: tramos paralelos y sus contratos" en
 * docs/diseno.md; decisión "Fase 11, tramo 11f: la conquista" en docs/decisiones.md; contrato en industria/api.ts).
 *
 *  - TOMAR LA CIUDAD (desde `ERA_CONQUISTA`, el Vapor): en una guerra que un clan nos declaró (con su agravio o su
 *    codicia, cimiento 22) y que vamos ganando (`quienGana` de la 9a), la Voz pregunta "¿Pedimos {ciudad}?" una vez
 *    por estación: **que nos la entreguen** (la cláusula `ciudad` en los términos: la aceptan si van perdiendo y están
 *    cansados; si no, dicen por qué) o **asaltarla** (la marcha de la 9d con el objetivo "tomar_ciudad"; si el choque
 *    lo ganamos, cae). Nunca se arrasa ni se extermina: no hay camino en el código que lo haga.
 *  - OCUPADA: la ciudad cae con su gente, su lengua y su rencor (las familias que quieren se van con su clan:
 *    `IRSE_PCT`); el clan sin ciudad queda como pueblo sin tierra (`SIN_CIUDAD`). Una guarnición nuestra (ninguna,
 *    poca, mucha) come de lo nuestro cada día. Las ganas de alzarse son `ganasRevuelta` del contrato, por partes con
 *    su frase (`partesRevuelta`), escaladas por la dificultad; el apego sale de sus causas (`causasApego`).
 *  - SE ALZA CON AVISO: sobre 70, murmullos (la carta, con los días de la dificultad: es gente de otro pueblo, siempre
 *    avisa) con tres salidas (más guarnición, devolverla, esperar). Si al vencer el plazo siguen las ganas, se alza: sin
 *    guarnición vuelve a su clan sin sangre; con guarnición, un choque resumido de la fórmula de la 9 (golpes de muerte
 *    por `st.enfermeria.desenlace`): si cede la guarnición vuelve a su clan, si no sigue ocupada con un rencor más.
 *  - TOMADA: tras `OCUPACION_ANIOS` años sin alzarse pasa a tomada (nuestra y díscola); paga un tributo chico de piedra
 *    por año mientras sus ganas sean bajas. Las bodas de la guarnición atan parientes y bajan las ganas.
 *  - EL MUNDO LO VE: un rencor "codicia de tierra" en todos los clanes (más en los de su misma lengua) y menos confianza.
 *  - LO QUE QUEDA: el capítulo de la crónica (familia `ind:conquista:`), el mojón (objeto 111, en la vista de 11j) y los
 *    hechos `ciudad:ocupada`, `ciudad:murmura`, `ciudad:alzada`, `ciudad:tomada` por `publicarIndustria`.
 *
 * La ocupada vive como RESUMEN en este bloque (su gente por cohortes, su apego, su guarnición), no como una `Ciudad`
 * con mapa del 🏘 Pueblo: crearla con mapa pide una función de ciudades/index.ts (de otra fila). Sus ids son
 * `CIUDAD_TOMADA_BASE + clan` para `estatutoConquista`. Ver la decisión.
 *
 * Perezoso: sin era del Vapor (o `darConquista` del testkit) no corre nada, no pide su flujo y no guarda: el
 * `stateHash` de una partida de hoy es el mismo. Determinismo: azar solo del flujo "conquista" (el choque de la
 * revuelta). Bloque "conquista" (JSON, FORMAT 1), del pueblo (viaja con la ciudad despierta). Costo: una pasada por día
 * con unas sumas por guerra abierta y por ciudad tomada.
 */
import type { Sim, Command } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf, type WorldModule } from "../world";
import { exteriorOf } from "../exterior";
import { erasOf } from "../eras";
import { guerraOf, type Relaciones, type GuerraEst } from "../guerra";
import { quienGana } from "../guerra/paz";
import { campanaOf } from "../campana";
import { chocar, grupoClan, lugarAbierto } from "../campana/resumido";
import { fuerzaLuchador } from "../guerra/formula";
import { ciudadesOf, BLOQUES_DEL_PUEBLO } from "../ciudades";
import type { SystemsState } from "../systems/state";
import { OBJETIVO_TOMAR_CIUDAD, type BandoId, type Clausula, type GrupoResumido } from "../guerra/api";
import {
  CONQUISTA_BLOB,
  CONQUISTA_STREAM,
  INDUSTRIA_FORMAT,
  OCUPACION_ANIOS,
  REVUELTA_UMBRAL,
  ganasRevuelta,
  ganchosIndustria,
  publicarIndustria,
  type CiudadTomada,
  type HechoIndustria,
} from "../industria/api";
import { industriaDe } from "../../content/industria";
import { CLAUSULA } from "../../content/guerra";
import type { DificultadId } from "../../content/dificultad";
import { CONQUISTA as K, CONQUISTA_TXT as T, ERA_CONQUISTA, IRSE_PCT, SIN_CIUDAD } from "../../content/conquista";

export { CONQUISTA_BLOB } from "../industria/api";

const DIA = TICKS_PER_DAY;
/** Corre después de la guerra (601), la campaña (601) y la independencia (597): ve las guerras y choques del día. */
const OFFSET = TICKS_PER_DAY - 589;
/** Ids de las ciudades tomadas para `estatutoConquista` (no chocan con los de las ciudades del pueblo). */
export const CIUDAD_TOMADA_BASE = 3_000_000;
const TITULO_MAX = 32;
const TEXTO_MAX = 230;
const CAUSA_MAX = 120;

const corto = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Una parte de las ganas o del apego, con su frase (el "¿Por qué?" de la fila). */
export interface Parte {
  frase: string;
  p: number;
}

/** Una ciudad tomada (lo del contrato y lo que lleva 11f). */
export interface Tomada extends CiudadTomada {
  nombre: string;
  x: number;
  y: number;
  como: "rendicion" | "asalto";
  /** Su gente: niños, adultos, ancianos. */
  pop: [number, number, number];
  /** Nivel de guarnición (índice de `K.guarnicionPct`). */
  nivel: number;
  apego: number;
  /** Parientes por bodas entre la guarnición y su gente. */
  parientes: number;
  /** Rencor de las revueltas perdidas (se gasta un punto por año). */
  rencor: number;
  /** Desde cuándo cuentan los años sin alzarse (la caída o la última revuelta). */
  calma: number;
  /** Tick en que se alza si nada cambia (−1: no murmuran) y la carta de los murmullos (−1). */
  murmura: number;
  card: number;
  /** Último año contado (bodas, rencor, tributo). */
  anio: number;
  /** Los nuestros caídos en sus revueltas (para la crónica). */
  caidos: number;
}

interface Oferta {
  card: number;
  clan: number;
  guerra: number;
}

export interface ConquistaBlob {
  f: number;
  forzada: 0 | 1;
  tomadas: Tomada[];
  ofertas: Oferta[];
  /** Tick de la última oferta por clan. */
  ult: Record<string, number>;
  /** Clanes que quedaron sin tierra. */
  sinTierra: number[];
}

/** Lo que ve la pantalla (11j) y la fila del 🏘 Pueblo. */
export interface ConquistaVista {
  ciudades: {
    ciudad: number;
    nombre: string;
    clan: number;
    estatuto: "ocupada" | "tomada";
    ganas: number;
    partes: Parte[];
    apego: number;
    causasApego: Parte[];
    guardias: number;
    nivel: number;
    gente: number;
    murmuraDias: number;
    mojon: true;
    fila: string;
  }[];
  sinTierra: { clan: number; nombre: string }[];
}

/**
 * Las ganas de alzarse por partes, puro: las mismas cuentas que `ganasRevuelta` del contrato (la suma, recortada a
 * 0..100, es exactamente ella), cada una con su frase. `pctDif` escala por la dificultad (y lo dice en otra parte).
 */
export function partesRevuelta(apego: number, guardias: number, guarnicionPct: number, lenguaDistinta: boolean, anios: number, parientes: number, pctDif = 100): { partes: Parte[]; base: number; ganas: number } {
  const ap = clamp(Math.floor(apego), 0, 100);
  const partes: Parte[] = [];
  const falta = Math.floor((100 - ap) * 0.7);
  if (falta) partes.push({ frase: T.parte.falta(ap), p: falta });
  if (lenguaDistinta) partes.push({ frase: T.parte.lengua, p: 20 });
  const rec = Math.max(0, 10 - Math.max(0, anios) * 2);
  if (rec) partes.push({ frase: T.parte.anios(Math.max(0, anios)), p: rec });
  const g = Math.min(20, Math.max(0, guarnicionPct)) * 2;
  if (g) partes.push({ frase: T.parte.guardia(guardias, guarnicionPct), p: -g });
  const par = Math.min(15, Math.max(0, parientes)) * 2;
  if (par) partes.push({ frase: T.parte.parientes(parientes), p: -par });
  const base = ganasRevuelta(ap, guarnicionPct, lenguaDistinta, anios, parientes);
  const ganas = clamp(Math.floor((base * pctDif) / 100), 0, 100);
  if (ganas !== base) partes.push({ frase: T.parte.dificultad(pctDif), p: ganas - base });
  return { partes, base, ganas };
}

export class Conquista {
  forzada: 0 | 1 = 0;
  tomadas: Tomada[] = [];
  ofertas: Oferta[] = [];
  ult: Record<string, number> = {};
  sinTierra: number[] = [];
  version = 0;
  private registrado = false;

  constructor(
    readonly sim: Sim,
    readonly w: WorldModule,
    readonly st: SystemsState | null,
  ) {}

  get difId(): DificultadId {
    return (exteriorOf(this.sim)?.dif.id ?? "clasico") as DificultadId;
  }

  /** ¿Se puede conquistar? Desde la era del Vapor (o abierta a mano por el testkit). */
  activa(): boolean {
    return this.forzada === 1 || (erasOf(this.sim)?.st.era ?? 0) >= ERA_CONQUISTA;
  }

  /** El bloque se registra con lo primero que hay que guardar: sin eso, el archivo y la huella son los de antes. */
  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(CONQUISTA_BLOB, () => this.serialize());
  }

  /** Testkit: abre la conquista sin la era del Vapor (queda guardado). */
  forzar(): void {
    this.forzada = 1;
    this.registrar();
    this.version++;
  }

  private nos(): BandoId {
    return { k: "colonia", ciudad: ciudadesOf(this.sim)?.actual ?? 0 };
  }

  clanNombre(c: number): string {
    return this.w.world.clans[c]?.name ?? "?";
  }

  tomadaDe(clan: number): Tomada | undefined {
    return this.tomadas.find((t) => t.clan === clan);
  }

  /** Ciudades del pueblo más las tomadas (cuentan en el tope de 12). */
  ciudadesDelPueblo(): number {
    return Math.max(1, ciudadesOf(this.sim)?.ciudades.length ?? 1) + this.tomadas.length;
  }

  cabe(): boolean {
    return this.ciudadesDelPueblo() < K.tope;
  }

  private publicar(k: HechoIndustria, t: Tomada, causa: string): void {
    publicarIndustria(this.sim, { k, tick: this.sim.tick, persona: -1, casilla: -1, ciudad: t.ciudad, causa });
  }

  private cronica(s: string, x: string): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 3, s: `ind:conquista:${s}`, x });
  }

  // ------------------------------------------------------------------ lo que se lee (sin efectos)

  guardias(t: Tomada): number {
    const pct = K.guarnicionPct[t.nivel] ?? 0;
    if (pct <= 0) return 0;
    const n = t.pop[0] + t.pop[1] + t.pop[2];
    return Math.max(1, Math.ceil((n * pct) / 100));
  }

  /** Lo que pesa en el apego de la ocupada, con su frase. */
  causasApego(t: Tomada): Parte[] {
    const anio = Math.floor((this.sim.tick - t.dia) / TICKS_PER_YEAR);
    const out: Parte[] = [{ frase: T.apego.base, p: K.apegoBase }];
    const tomaron = Math.max(0, (t.como === "asalto" ? K.tomaronAsalto : K.tomaronRendicion) - anio);
    if (tomaron) out.push({ frase: T.apego.tomaron(t.como === "asalto"), p: -tomaron });
    if (this.sinTierra.includes(t.clan) && !this.w.gone[t.clan]) out.push({ frase: T.apego.llama(this.clanNombre(t.clan)), p: -K.clanLosLlama });
    const sin = Math.floor((this.sim.tick - t.calma) / TICKS_PER_YEAR);
    if (sin > 0) out.push({ frase: T.apego.paz(sin), p: Math.min(K.pazMax, sin * K.paz) });
    if (t.rencor > 0) out.push({ frase: T.apego.rencor, p: -t.rencor });
    return out;
  }

  metaApego(t: Tomada): number {
    return clamp(this.causasApego(t).reduce((s, x) => s + x.p, 0), 0, 100);
  }

  /** Parientes entre los dos pueblos: las bodas de la guarnición y las de la 9a con su clan. */
  parientes(t: Tomada): number {
    const bodas = guerraOf(this.sim)?.bodas.filter((b) => b.c === t.clan && b.b >= 0).length ?? 0;
    return t.parientes + bodas * K.porBoda9a;
  }

  revuelta(t: Tomada): { partes: Parte[]; ganas: number } {
    const anios = Math.floor((this.sim.tick - t.dia) / TICKS_PER_YEAR);
    const lengua = (this.w.world.clans[t.clan]?.lang ?? 0) !== 0;
    const pct = K.guarnicionPct[t.nivel] ?? 0;
    const r = partesRevuelta(t.apego, this.guardias(t), pct, lengua, anios, this.parientes(t), industriaDe(this.difId).revueltaGanasPct);
    return { partes: r.partes, ganas: r.ganas };
  }

  fila(t: Tomada): string {
    if (t.estatuto === "tomada") return T.fila.tomada(t.nombre);
    if (t.murmura >= 0) return T.fila.murmura(t.nombre, t.ganas, Math.max(1, Math.ceil((t.murmura - this.sim.tick) / DIA)));
    return T.fila.ocupada(t.nombre, t.ganas, this.guardias(t));
  }

  vista(): ConquistaVista {
    return {
      ciudades: this.tomadas.map((t) => {
        const r = this.revuelta(t);
        return {
          ciudad: t.ciudad, nombre: t.nombre, clan: t.clan, estatuto: t.estatuto, ganas: t.ganas, partes: r.partes, apego: t.apego,
          causasApego: this.causasApego(t), guardias: this.guardias(t), nivel: t.nivel, gente: t.pop[0] + t.pop[1] + t.pop[2],
          murmuraDias: t.murmura >= 0 ? Math.max(0, Math.ceil((t.murmura - this.sim.tick) / DIA)) : -1, mojon: true, fila: this.fila(t),
        };
      }),
      sinTierra: this.sinTierra.filter((c) => !this.w.gone[c]).map((c) => ({ clan: c, nombre: this.clanNombre(c) })),
    };
  }

  /** ¿Entregan la ciudad si se la pedimos hoy? Sin efectos: lo usa la carta. */
  rinden(g: GuerraEst): { si: boolean; frase: string } {
    const nos = g.atacante.k === "colonia" ? 0 : 1;
    const gana = quienGana(g.gan[0], g.gan[1], g.peso[nos], g.peso[1 - nos]);
    const si = gana.lado === 1 && (g.peso[1 - nos] >= K.rendicionPeso || g.gan[0] - g.gan[1] >= K.rendicionChoques);
    return { si, frase: gana.frase };
  }

  // ------------------------------------------------------------------ el día

  run(): void {
    if (!this.activa()) return;
    const rel = guerraOf(this.sim);
    if (rel) this.ofertasDelDia(rel);
    for (const t of this.tomadas.slice()) this.diaDe(t);
  }

  private ofertasDelDia(rel: Relaciones): void {
    const sim = this.sim;
    for (const g of rel.guerras) {
      if (g.hasta >= 0) continue;
      const c = g.c;
      if (this.w.gone[c] || this.tomadaDe(c) || this.sinTierra.includes(c) || this.ofertas.some((o) => o.clan === c)) continue;
      if (sim.tick - (this.ult[String(c)] ?? -Infinity) < K.ofertaDias * DIA) continue;
      const nos = g.atacante.k === "colonia" ? 0 : 1;
      const gana = quienGana(g.gan[0], g.gan[1], g.peso[nos], g.peso[1 - nos]);
      if (gana.lado !== 1 || !this.cabe()) continue;
      const nombre = this.clanNombre(c);
      const card = sim.addCard({
        title: corto(T.ofertaTitulo(nombre), TITULO_MAX),
        text: corto(T.ofertaTexto(nombre, gana.frase), TEXTO_MAX),
        options: [T.opPedir, T.opAsaltar, T.opNo],
        gravity: "neutra",
        cause: corto(T.ofertaCausa(nombre, Math.floor((sim.tick - g.desde) / DIA)), CAUSA_MAX),
        source: "conquista:oferta",
        auto: 2,
      });
      this.ofertas.push({ card, clan: c, guerra: g.id });
      this.ult[String(c)] = sim.tick;
      this.registrar();
      this.version++;
    }
  }

  private diaDe(t: Tomada): void {
    const sim = this.sim;
    // La guarnición come de lo nuestro (el tren se lo lleva); sin comida, vuelve.
    const g = this.guardias(t);
    if (g > 0) {
      const pide = g * K.racionGuardia;
      if (sim.stock.food >= pide) sim.stock.food -= pide;
      else {
        t.nivel = 0;
        sim.say(T.hambreGuardia(t.nombre));
        this.version++;
      }
    }
    // Lo de cada año: bodas, rencor que se gasta, tributo de la tomada.
    const anio = Math.floor((sim.tick - t.dia) / TICKS_PER_YEAR);
    if (anio > t.anio) {
      t.anio = anio;
      const gg = this.guardias(t);
      if (gg > 0) t.parientes += Math.max(1, Math.floor(gg / K.bodasGuardias));
      if (t.rencor > 0) t.rencor--;
      if (t.estatuto === "tomada" && t.ganas <= K.tributoGanasMax) {
        const n = Math.floor((t.pop[0] + t.pop[1] + t.pop[2]) / 10) * K.tributoPor10;
        if (n > 0) {
          sim.stock.stone += n;
          sim.say(T.tributo(t.nombre, n));
        }
      }
      this.version++;
    }
    // El apego va hacia su meta; las ganas salen de él.
    const meta = this.metaApego(t);
    if (t.apego !== meta) t.apego += Math.sign(meta - t.apego) * Math.min(K.apegoPaso, Math.abs(meta - t.apego));
    const ganas = this.revuelta(t).ganas;
    if (ganas !== t.ganas) {
      t.ganas = ganas;
      this.version++;
    }
    t.guarnicion = this.guardias(t);
    if (t.estatuto === "tomada") return;
    if (t.murmura < 0) {
      if (t.ganas >= REVUELTA_UMBRAL) this.murmurar(t);
      else if (sim.tick - t.calma >= OCUPACION_ANIOS * TICKS_PER_YEAR) this.pasaATomada(t);
      return;
    }
    if (t.ganas < REVUELTA_UMBRAL) {
      this.calmar(t);
      return;
    }
    if (sim.tick >= t.murmura) this.alzarse(t);
  }

  private murmurar(t: Tomada): void {
    const sim = this.sim;
    const dias = industriaDe(this.difId).revueltaAvisoDias;
    t.murmura = sim.tick + dias * DIA;
    const tres = this.revuelta(t).partes.filter((p) => p.p > 0).sort((a, b) => b.p - a.p).slice(0, 3).map((p) => p.frase.charAt(0).toLowerCase() + p.frase.slice(1)).join("; ");
    t.card = sim.addCard({
      title: corto(T.murmura.titulo(t.nombre), TITULO_MAX),
      text: corto(T.murmura.texto(t.nombre, t.ganas, dias, tres), TEXTO_MAX),
      options: [T.murmura.opGuardia, T.murmura.opDevolver, T.murmura.opEsperar],
      gravity: "mala",
      cause: corto(T.murmura.causa(t.nombre), CAUSA_MAX),
      source: "conquista:murmura",
      auto: 2,
    });
    this.publicar("ciudad:murmura", t, T.murmura.causa(t.nombre));
    this.version++;
  }

  private quitarCarta(t: Tomada): void {
    if (t.card >= 0) this.sim.cards = this.sim.cards.filter((k) => k.id !== t.card);
    t.card = -1;
  }

  private calmar(t: Tomada): void {
    t.murmura = -1;
    this.quitarCarta(t);
    this.sim.say(T.murmura.calma(t.nombre));
    this.version++;
  }

  /** Se alza: sin guarnición vuelve a su clan sin sangre; con guarnición, el choque resumido decide. */
  alzarse(t: Tomada): void {
    const sim = this.sim;
    t.murmura = -1;
    this.quitarCarta(t);
    const causa = T.alza.causa(t.ganas);
    this.publicar("ciudad:alzada", t, causa);
    const clan = this.w.world.clans[t.clan];
    const g = this.guardias(t);
    if (g <= 0) {
      this.devolverA(t, "alzada", T.alza.sinGuardia(t.nombre, this.clanNombre(t.clan)), causa);
      return;
    }
    const era = erasOf(sim)?.st.era ?? 0;
    const per = fuerzaLuchador({ agente: -1, persona: -1, combate: K.guardiaCombate, arma: K.guardiaArma, armadura: K.guardiaArmadura, animo: 0, causa: "" });
    const nuestros: GrupoResumido = { n: g, fuerza: g * per, aguante: 0, nombrados: [], causa: `la guarnición de ${t.nombre}` };
    const alzan = Math.max(1, Math.floor((t.pop[1] * K.alzanPct) / 100));
    const ellos = grupoClan(alzan, clan?.name ?? "?", clan?.warlike ?? false, era);
    const { res } = chocar(
      sim.stream(CONQUISTA_STREAM),
      { guerra: -1, atacante: { k: "clan", clan: t.clan }, defensor: this.nos(), nuestros, ellos, lugar: { ...lugarAbierto(), muro: 1 }, defiende: 0 },
      this.difId,
      K.lancesMax,
    );
    // Los golpes de muerte de los dos lados los decide la enfermería (sin E3 o en calmo, no matan).
    const enf = this.st?.enfermeria;
    let muertosEllos = 0;
    for (const x of res.golpes) if (x.bando === 1 && x.grado === "muerte" && (!enf || enf.desenlace(-1, x.de, 0, "").muere)) muertosEllos++;
    let muertosNos = 0;
    for (const x of res.golpes) if (x.bando === 0 && x.grado === "muerte" && (!enf || enf.desenlace(-1, x.de, 0, "").muere)) muertosNos++;
    t.pop[1] = Math.max(0, t.pop[1] - muertosEllos);
    t.caidos += muertosNos;
    if (res.cede === "nosotros") {
      this.devolverA(t, "alzada", T.alza.gananEllos(t.nombre, this.clanNombre(t.clan)), causa);
      return;
    }
    t.rencor += K.rencorRevuelta;
    t.calma = sim.tick;
    sim.addCard({ title: corto(T.alza.titulo(t.nombre), TITULO_MAX), text: corto(T.alza.ganamos(t.nombre), TEXTO_MAX), options: [], gravity: "mala", cause: corto(causa, CAUSA_MAX), porque: [causa, ...res.causas.slice(0, 2)], source: "conquista:alzada" });
    this.cronica("alzada", T.alza.cronica(t.nombre, false));
    this.version++;
  }

  private pasaATomada(t: Tomada): void {
    const sim = this.sim;
    t.estatuto = "tomada";
    const anios = Math.floor((sim.tick - t.calma) / TICKS_PER_YEAR);
    const causa = T.tomada.causa(this.parientes(t));
    sim.addCard({ title: corto(T.tomada.titulo(t.nombre), TITULO_MAX), text: corto(T.tomada.texto(t.nombre, anios), TEXTO_MAX), options: [], gravity: "buena", cause: corto(causa, CAUSA_MAX), source: "conquista:tomada" });
    this.cronica("tomada", T.tomada.cronica(t.nombre));
    this.publicar("ciudad:tomada", t, causa);
    this.version++;
  }

  // ------------------------------------------------------------------ la caída y la vuelta

  /** La ciudad del clan cae (por los términos o por asalto). Devuelve la tomada, o null si no se pudo. */
  caer(clan: number, como: "rendicion" | "asalto"): Tomada | null {
    const sim = this.sim;
    const w = this.w;
    const def = w.world.clans[clan];
    if (!def || w.gone[clan] || this.tomadaDe(clan) || this.sinTierra.includes(clan)) return null;
    if (!this.cabe()) {
      sim.say(T.noCabe(this.ciudadesDelPueblo()));
      return null;
    }
    const pct = IRSE_PCT[como];
    const pop: [number, number, number] = [0, 0, 0];
    let van = 0;
    for (let b = 0; b < 3; b++) {
      const n = w.pop[clan * 3 + b];
      const v = Math.floor((n * pct) / 100);
      van += v;
      pop[b] = n - v;
      w.pop[clan * 3 + b] = v;
    }
    if (SIN_CIUDAD === "se_dispersa") w.gone[clan] = 1;
    else this.sinTierra.push(clan);
    const t: Tomada = {
      ciudad: CIUDAD_TOMADA_BASE + clan, clan, estatuto: "ocupada", dia: sim.tick, guarnicion: 0, ganas: 0,
      nombre: def.name, x: def.x, y: def.y, como, pop, nivel: K.guarnicionInicial, apego: 0, parientes: 0, rencor: 0, calma: sim.tick,
      murmura: -1, card: -1, anio: 0, caidos: 0,
    };
    this.tomadas.push(t);
    t.apego = this.metaApego(t);
    t.guarnicion = this.guardias(t);
    t.ganas = this.revuelta(t).ganas;
    // La guerra termina: la paz con la cláusula de la ciudad y una tregua.
    const rel = guerraOf(sim);
    const g = rel?.guerraCon(clan);
    if (rel && g) {
      const ellos: BandoId = { k: "clan", clan };
      const terminos: Clausula[] = [
        { k: "ciudad", clan, de: ellos, a: this.nos(), linea: T.clausula(def.name) },
        { k: "tregua", anios: K.treguaAnios, de: ellos, a: this.nos(), linea: CLAUSULA.tregua(K.treguaAnios) },
      ];
      rel.cerrar(g.id, terminos);
    }
    // El mundo lo ve: codicia de tierra.
    const anio = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
    const ex = exteriorOf(sim);
    const frase = T.mundo(def.name, anio);
    ex?.anotar(clan, -1, K.rencorClan, frase);
    for (const k of w.world.clans) {
      if (k.id === clan || w.gone[k.id]) continue;
      const pariente = k.lang === def.lang;
      ex?.anotar(k.id, -1, pariente ? K.rencorParientes : K.rencorOtros, frase);
      w.relate(k.id, pariente ? K.confianzaParientes : K.confianzaOtros);
    }
    const comoTx = como === "asalto" ? T.cae.asalto : T.cae.rendicion;
    const sinTierra = SIN_CIUDAD === "se_dispersa" ? T.cae.dispersa(def.name) : T.cae.sinTierra(def.name);
    sim.addCard({
      title: corto(T.cae.titulo(def.name), TITULO_MAX),
      text: corto(T.cae.texto(def.name, comoTx, pop[0] + pop[1] + pop[2], van, this.guardias(t)), TEXTO_MAX),
      options: [],
      gravity: "neutra",
      cause: corto(T.cae.causa(def.name), CAUSA_MAX),
      porque: [T.cae.causa(def.name), sinTierra],
      source: "conquista:cae",
    });
    this.cronica("cae", T.cae.cronica(def.name, comoTx, def.name));
    this.publicar("ciudad:ocupada", t, T.cae.causa(def.name));
    this.registrar();
    this.version++;
    return t;
  }

  /** La ciudad vuelve a su clan (se alzó y ganó, o la devolvimos): su gente vuelve a sus cohortes. */
  devolverA(t: Tomada, por: "alzada" | "devuelta", texto: string, causa: string): void {
    const sim = this.sim;
    const w = this.w;
    for (let b = 0; b < 3; b++) w.pop[t.clan * 3 + b] += t.pop[b];
    w.gone[t.clan] = 0;
    this.sinTierra = this.sinTierra.filter((c) => c !== t.clan);
    this.tomadas = this.tomadas.filter((x) => x !== t);
    this.quitarCarta(t);
    const clan = this.clanNombre(t.clan);
    if (por === "devuelta") {
      w.relate(t.clan, K.devolverConfianza);
      sim.addCard({ title: corto(T.devuelta.titulo(t.nombre), TITULO_MAX), text: corto(T.devuelta.texto(t.nombre, clan), TEXTO_MAX), options: [], gravity: "neutra", cause: corto(causa, CAUSA_MAX), source: "conquista:devuelta" });
      this.cronica("devuelta", T.devuelta.cronica(t.nombre, clan));
    } else {
      exteriorOf(sim)?.anotar(t.clan, -1, K.rencorRevuelta, T.mundo(clan, Math.floor(t.dia / TICKS_PER_YEAR) + 1));
      sim.addCard({ title: corto(T.alza.titulo(t.nombre), TITULO_MAX), text: corto(texto, TEXTO_MAX), options: [], gravity: "mala", cause: corto(causa, CAUSA_MAX), source: "conquista:alzada" });
      this.cronica("alzada", T.alza.cronica(t.nombre, true));
    }
    this.version++;
  }

  // ------------------------------------------------------------------ las cartas

  choose(card: number, option: number): boolean {
    const i = this.ofertas.findIndex((o) => o.card === card);
    if (i >= 0) {
      const o = this.ofertas.splice(i, 1)[0];
      this.version++;
      this.responderOferta(o, option);
      return true;
    }
    const t = this.tomadas.find((x) => x.card === card);
    if (!t) return false;
    t.card = -1;
    if (option === 0) {
      if (t.nivel + 1 >= K.guarnicionPct.length) this.sim.say(T.murmura.maxGuardia(t.nombre));
      else t.nivel++;
    } else if (option === 1) this.devolverA(t, "devuelta", "", T.murmura.causa(t.nombre));
    this.version++;
    return true;
  }

  private responderOferta(o: Oferta, option: number): void {
    const sim = this.sim;
    const rel = guerraOf(sim);
    const g = rel?.guerraCon(o.clan);
    if (!g || option === 2) return;
    if (option === 0) {
      const r = this.rinden(g);
      if (r.si) this.caer(o.clan, "rendicion");
      else sim.say(T.rechazan(this.clanNombre(o.clan), r.frase));
      return;
    }
    campanaOf(sim)?.pedir("clan", o.clan, OBJETIVO_TOMAR_CIUDAD);
  }

  /** Un choque de la marcha (por el enlace de la 9d): si era para tomar la ciudad y cedieron, cae. */
  choqueMarcha(guerra: number, cede: "nosotros" | "ellos" | null, contra: BandoId): void {
    if (contra.k !== "clan" || cede !== "ellos" || !this.activa()) return;
    const m = campanaOf(this.sim)?.marchas.find((q) => q.guerra === guerra && q.ck === "clan" && q.c === contra.clan);
    if (!m || m.objetivo !== OBJETIVO_TOMAR_CIUDAD) return;
    this.caer(contra.clan, "asalto");
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const d: ConquistaBlob = { f: INDUSTRIA_FORMAT, forzada: this.forzada, tomadas: this.tomadas, ofertas: this.ofertas, ult: this.ult, sinTierra: this.sinTierra };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(d: ConquistaBlob): void {
    this.forzada = d.forzada ? 1 : 0;
    this.tomadas = d.tomadas ?? [];
    this.ofertas = d.ofertas ?? [];
    this.ult = d.ult ?? {};
    this.sinTierra = d.sinTierra ?? [];
    this.registrar();
  }
}

export function parseConquistaBlob(buf: ArrayBuffer): ConquistaBlob | null {
  try {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as ConquistaBlob;
    return d && d.f === INDUSTRIA_FORMAT ? d : null;
  } catch {
    return null;
  }
}

const modules = new WeakMap<Sim, Conquista>();

export function conquistaOf(sim: Sim): Conquista | undefined {
  return modules.get(sim);
}

/**
 * Instala la conquista (al final de `registerSystems`, en el orden de la fase 11; sin mundo no hace nada). Da
 * `ConquistaHook`, envuelve el enlace de la campaña (para saber del asalto), la carta y el sistema del día. El bloque
 * "conquista" se registra solo con lo primero que hay que guardar.
 */
export function installConquista(sim: Sim, st: SystemsState | null = null): Conquista | null {
  const blob = sim.restoreBlobs?.[CONQUISTA_BLOB];
  if (blob) delete sim.restoreBlobs![CONQUISTA_BLOB];
  const w = worldOf(sim);
  if (!w) return null;
  const mod = new Conquista(sim, w, st);
  if (blob) {
    const d = parseConquistaBlob(blob);
    if (d) mod.restore(d);
  }
  modules.set(sim, mod);
  BLOQUES_DEL_PUEBLO.add(CONQUISTA_BLOB);
  ganchosIndustria(sim).conquista = {
    estatuto: (ciudad) => mod.tomadas.find((t) => t.ciudad === ciudad)?.estatuto ?? null,
  };
  const cam = campanaOf(sim);
  if (cam) {
    const base = cam.enlace;
    if (base)
      cam.enlace = {
        ...base,
        registrarChoque: (guerra, res, de, contra) => {
          base.registrarChoque?.(guerra, res, de, contra);
          mod.choqueMarcha(guerra, res.cede, contra);
        },
      };
  }
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "conquista", period: DIA, offset: OFFSET, run: () => mod.run() });
  return mod;
}
