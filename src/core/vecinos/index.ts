/**
 * Ciudades vecinas, parte 1: "Vecinos que cambian" (diseño "Colonia Enana: ciudades vecinas que se visitan", aprobado
 * por David el 2026-12-26 con sus cinco decisiones como se recomendaban; anexo técnico y contrato con la guerra en el
 * artifact de anexos; decisión "Ciudades vecinas, parte 1" en docs/decisiones.md).
 *
 * Cada clan del mundo (cohortes N2 de world/) tiene ahora una CIUDAD con su ficha (`FichaCiudad`): su era, el avance
 * hacia la siguiente, la tierra cansada, su pico de gente, su muralla y hasta 8 hitos. Una vez por estación, después de
 * `runSeason` del mundo y de la estación del exterior, clanes en orden de id y todo en enteros:
 *
 *  1. La tierra sostiene `capacity × MULT[era] × (100 − cansada) / 10000` (`WorldModule.capacidadHook`): una ciudad de
 *     una era más alta sostiene más gente, y una tierra cansada, menos. Lo leen el crecimiento de siempre del mundo, las
 *     pestes y hambrunas del exterior y el trato (todos por `WorldModule.capacidad`).
 *  2. Llena al 85 % o más, la tierra se cansa (+4); bajo el 60 % descansa (−2); tope 65.
 *  3. Llena al 110 % o más, a veces una mala cosecha se lleva una parte de su gente (hambre y gente que se va).
 *  4. QUIEBRA: con la tierra muy cansada y un golpe (esa mala cosecha, o guerra, peste o hambre de hace dos estaciones o
 *     menos), se va casi la mitad. Una cada seis años como mucho. Probabilidad por modo.
 *  5. AVANCE: un poco cada estación, más con mucha gente y con vecinos más adelantados cerca (la colonia cuenta); nada
 *     en un año con guerra, peste o hambre. A los 100 sube de era, hasta `ADELANTO` eras por encima de la colonia
 *     (calmo 0, clásico 1, Desquiciado 2: decisión 2 de David).
 *  6. OLVIDO: si su gente cae bajo el 45 % de su pico, baja una era (una vez cada cinco años).
 *  7. CAÍDA: con menos de 50 personas, por modo, los últimos se van con el clan vivo más cercano y queda la ruina en el
 *     mapa (decisión 3: puede caer en los tres modos). Un clan nuevo tiene cuatro años de gracia.
 *  8. HIJA: una ciudad llena de la era 1 o más manda una familia a poblar una ruina de clan cercana o tierra buena libre
 *     (`sumarClan`, como las hijas de la 9e), hasta 14 clanes vivos. Hereda lengua, cultura, espíritu y su era − 1.
 *
 * LO QUE SE OYE: cuatro hechos (pasó de era, se quebró, cayó, la volvieron a poblar) más la ciudad nueva, como hechos
 * `Clase.Ciudad` del mundo exterior: corren como los rumores de siempre (fidelidad por distancia, caravanas, visitas),
 * se olvidan a los dos años y viajan entre ciudades con `mezclarExterior`. Sin cartas nuevas que pausen; la caída de un
 * clan del círculo (a 12 celdas o menos) da una carta informativa. La crónica cuenta el rumor en pasado, sin cifras.
 *
 * CONTRATO CON LA GUERRA (guerra parte 5 y ciudades 2, 3 y 5): `fichaDe(sim, c)` y `eraDeClan(sim, c)` (la era del
 * vecino: reemplaza la de la colonia en `grupoClan` de campana/) y `golpear(c)`, por donde un golpe de guerra puede
 * quebrar una ciudad de tierra cansada. La batalla nunca escribe la ficha: lo hace `aplicarHuella` (parte 3, huella.ts,
 * que traduce las casillas y llama a `aplicarRoto`; lo roto y su reparación en roto.ts). La
 * muralla (`m`: año y casas que encierra) ya se anota aquí, para que la ciudad de la parte 2 la levante donde estaba.
 *
 * Determinismo: azar solo de `sim.stream("vecinos")`; no toca los flujos "mundo" ni "exterior" (lo que cambia en ellos
 * es consecuencia: más o menos gente). Bloque "vecinos" (JSON, FORMAT 1), del pueblo (`BLOQUES_DEL_PUEBLO`). Solo con
 * mundo y exterior: una partida sin mundo no cambia. Una partida guardada sin el bloque recibe las eras según lo que su
 * pueblo ya sabía, sin tierra cansada ni muralla (nadie se quiebra el día de la actualización).
 * Costo: una pasada por estación sobre ≤ 14 clanes (con un barrido de vecinos: < 0,1 ms).
 */
import type { Sim } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { worldOf, sumarClan, type WorldModule, type ClanDef } from "../world";
import { cellDistance } from "../world/eval";
import { exteriorOf, type Exterior } from "../exterior";
import { historiaOf, puebloDeClan } from "../historia";
import { erasOf } from "../eras";
import { comercioOf, crecerClanesComercio } from "../comercio";
import { caravanasOf, crecerClanesCaravanas } from "../comercio/caravana";
import { peligroExtra } from "../ciudades/caravanas";
import { BLOQUES_DEL_PUEBLO } from "../ciudades";
import { VISITA } from "../../content/visita";
import { tomadaVisitable } from "./tomada";
import { gentePorCasa, semillaCiudad, h as hashCiudad, CASAS_TOPE } from "./levantar";
import { Roto, sumarRoto, repararRoto, cuentaRoto, type EntradaRota } from "./roto";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { saberOf } from "../saber";
import { HechoTipo } from "../cronica/api";
import type { Viaje } from "../comercio/caravana";
import { saberesDeCiudad, elegirMirar, copiaDeTratos, COPIA_MIRAR, COPIA_CAUSA, MIRAR_CIUDADES, MIRAR_PCT, MIRAR_PCT_OTRA, type Mirado } from "./aprender";
import { APRENDER, RUINAS_VISITA } from "../../content/visita";
import { llegaRuina, vuelvenRuina, origenPieza, segunRuina } from "./ruinas";
import { elaboracionOf } from "../elaboracion";
import { Clase, Portador } from "../../content/exterior";
import type { DificultadId } from "../../content/dificultad";
import {
  Hito,
  eraCiudad,
  ESTADO_CIUDAD,
  VECINOS_TXT,
  RUMOR_CIUDAD,
  CAUSA_CIUDAD,
  CAIDA_CERCA,
  type EstadoCiudad,
} from "../../content/vecinos";

export const VECINOS_BLOB = "vecinos";
export const VECINOS_STREAM = "vecinos";
/**
 * 2: parte 3, lo roto (`r`) y lo roto que vimos (`vr`). El 1 carga (sin nada roto).
 * 3: parte 4, lo que miramos en cada ciudad (`ap`), lo que nos copiaron (`cn`) y los tratos que faltan contar (`tr`).
 * Se escribe el 3 solo si hay alguno de esos; si no, el 2 de siempre (mismo bloque que antes). El 1 y el 2 cargan.
 */
const FORMAT = 3;
const FORMAT_SIN_PARTE4 = 2;
const PERIOD = TICKS_PER_DAY;
/** Corre al empezar la estación, después del exterior (607), las caravanas (611) y el mundo (613). */
const OFFSET = TICKS_PER_DAY - 617;

// --- números [M] del prototipo del anexo (puntos de partida) ---
/** Cuánto sostiene la tierra según la era (%, índice = era). */
export const MULT = [75, 100, 115, 130, 145, 160, 175, 190, 205] as const;
export const ERA_MAX = MULT.length - 1;
export const CANSA_SUBE = 4;
export const CANSA_BAJA = 2;
export const CANSA_MAX = 65;
export const LLENA = 85;
export const DESCANSA = 60;
/** Mala cosecha: llena a este % o más, con esta probabilidad, se lleva este % de su gente. */
export const COSECHA_LLENA = 110;
export const COSECHA_PCT = 35;
export const COSECHA_QUITA = 14;
/** Quiebra: tierra cansada desde aquí, % por modo, gente que se va y años entre una y otra. */
export const QUIEBRA_CANSA = 40;
export const QUIEBRA_PCT: Readonly<Record<DificultadId, number>> = {
  calmo: 8,
  clasico: 20,
  caotico: 30,
};
export const QUIEBRA_QUITA = 45;
export const QUIEBRA_CADA = 6 * TICKS_PER_YEAR;
/** Avance: base, con muchos adultos, por vecino más adelantado (tope por contacto) y a cuántas celdas. */
export const AVANCE_BASE = 1;
export const AVANCE_ADULTOS = 110;
export const AVANCE_CONTACTO = 2;
export const AVANCE_CONTACTO_MAX = 3;
export const CONTACTO_DIST = 8;
export const CONTACTO_COLONIA = 12;
/** Eras que un vecino puede adelantar a la colonia (decisión 2 de David). */
export const ADELANTO: Readonly<Record<DificultadId, number>> = {
  calmo: 0,
  clasico: 1,
  caotico: 2,
};
/** Olvido: bajo este % de su pico, una vez cada tantos años. */
export const OLVIDO_PCT = 45;
export const OLVIDO_CADA = 5 * TICKS_PER_YEAR;
/** Caída: con menos de esta gente, % por estación según el modo; gracia de un clan nuevo. */
export const CAE_GENTE = 50;
export const CAE_PCT: Readonly<Record<DificultadId, number>> = {
  calmo: 15,
  clasico: 35,
  caotico: 50,
};
export const CAE_GRACIA = 4 * TICKS_PER_YEAR;
/** Hija: llena a este %, desde esta era, % por estación, tope de clanes vivos, distancias. */
export const HIJA_LLENA = 92;
export const HIJA_ERA = 1;
export const HIJA_PCT = 5;
export const CLANES_MAX = 14;
export const HIJA_RUINA_DIST = 6;
export const HIJA_TIERRA_DIST = 6;
/** La familia que sale: niños (tope), % de los adultos, ancianos (tope). */
export const HIJA_NINOS = 12;
export const HIJA_ADULTOS_PCT = 22;
export const HIJA_ANCIANOS = 3;
/** Una ciudad del círculo (para la carta de la caída). */
export const CIRCULO = 12;
/** Hitos que guarda la ficha. */
export const HITOS_MAX = 8;
/** Casas por persona en la ciudad de la parte 2 (la muralla encierra las de su año). */
export const GENTE_POR_CASA = 7;
export const CASAS_MAX = 48;
/** Saberes del Asentamiento que su pueblo sabía para empezar en esa era. */
export const SABERES_ASENTAMIENTO = 8;
/** "Todavía no" (eras/): cada vez, los clanes del círculo avanzan esto (se arman más, como antes). */
export const TODAVIA_AVANCE = 30;

/** La ciudad de un clan. Unos 60 bytes en JSON; 14 clanes, menos de 2 KB. */
export interface FichaCiudad {
  /** Era (índice de ERAS). */
  e: number;
  /** Avance hacia la próxima, 0..100. */
  a: number;
  /** Tierra cansada, 0..CANSA_MAX. */
  c: number;
  /** Pico de gente. */
  p: number;
  /** Muralla: tick en que la levantaron y cuántas casas había (encierra esas). */
  m?: [number, number];
  /** Tick de la última quiebra. */
  q?: number;
  /** Tick del último olvido. */
  o?: number;
  /** Hasta HITOS_MAX hitos: [tick, Hito, clan relacionado o −1]. */
  h: [number, number, number][];
  /** Tick en que nació (hija o ruina repoblada) y de qué clan salió. */
  nace?: number;
  de?: number;
  /** Clan caído: tick de la caída y quién volvió a poblar su ruina. */
  cae?: number;
  ru?: number;
  /** Ciudades 2: cómo la vimos la última vez [tick, gente, casas]. Se guarda si existe. */
  v?: [number, number, number];
  /** Ciudades 3: lo roto por una guerra o una crisis, hasta que lo reparan (roto.ts). Se guarda si existe. */
  r?: EntradaRota[];
  /** Ciudades 3: lo roto que vimos la última vez que la caravana llegó. */
  vr?: EntradaRota[];
  /** Ciudades 4: lo que una caravana nuestra miró aquí y trajo (saber, tick): una vez por saber (aprender.ts). */
  ap?: Mirado[];
  /** Ciudades 4: avance que nos copiaron desde su último paso de era (para decir por qué subieron). */
  cn?: number;
  /**
   * El recuerdo (cabo de la parte 3): la foto de los números con que se levantó la ciudad el día que la vimos (tick en
   * `v[0]`, lo roto en `vr`): [era, niños, adultos, ancianos, pico, quiebra, último paso de era, muralla tick, muralla
   * casas, ruina], −1 si no había. Ver recuerdo.ts. Se guarda si existe (sin visitas, nada cambia).
   */
  vf?: number[];
  /** Cabo de las ruinas (ruinas.ts): tick de la última caravana nuestra en sus ruinas. Se guarda si existe. */
  rv?: number;
  /** Cabo de las ruinas: la pieza que trajimos de allá [tick, nid de la elaboración o 0, artefacto de la historia o −1]. */
  rp?: [number, number, number];
}

/** Lo que la ficha del clan muestra de su ciudad (va en `ClanView.ciudad`). */
export interface CiudadView {
  era: number;
  eraNombre: string;
  estado: EstadoCiudad;
  /** "Era del Bronce · unas 250 personas · creciendo". */
  linea: string;
  /** "Según cuentan…" mientras nadie la vio (hasta la parte 2, siempre). */
  segun: string;
  /** Eras que nos lleva (0 si no nos adelanta). */
  adelante: number;
  hitos: string[];
  muralla: boolean;
  /** Ciudades vecinas, parte 2: una caravana nuestra está allá hoy ("Entrar a mirar"). */
  mirar?: boolean;
  /** El recuerdo: una caravana nuestra llegó alguna vez ("Ver el recuerdo"). */
  recuerdo?: boolean;
}

const idiv = (a: number, b: number) => Math.trunc(a / b);
const anioDe = (t: number) => Math.floor(t / TICKS_PER_YEAR) + 1;

/** Saberes del Asentamiento (por id), para la era de partida. */
let asentamiento: ReadonlySet<string> | null = null;
function saberesAsentamiento(): ReadonlySet<string> {
  return (asentamiento ??= new Set(
    DESCUBRIMIENTOS.filter((d) => d.era === "asentamiento").map((d) => d.id),
  ));
}

export class Vecinos {
  fichas: FichaCiudad[] = [];
  /** Lo último que se vio de "Todavía no" (eras/): cuando sube, los clanes del círculo avanzan. */
  tv = 0;
  /** Golpes de guerra por clan (tick), para la quiebra (contrato con la guerra). Se guardan. */
  golpes: [number, number][] = [];
  version = 0;
  /** Solo vista (la demo por enlace): la ficha muestra los hitos sin esperar a que llegue la noticia. No se guarda. */
  verTodo = false;
  /**
   * Parte 4: los tratos de cada clan (`WorldModule.trades`) ya contados para lo que nos copian. Se guarda solo si
   * difiere de los tratos de hoy (un trato después del comienzo de la estación); si no, al cargar vale lo de hoy.
   */
  tr: number[] = [];

  constructor(
    readonly sim: Sim,
    readonly w: WorldModule,
    readonly modo: DificultadId,
  ) {}

  private get rng() {
    return this.sim.stream(VECINOS_STREAM);
  }

  private ex(): Exterior | undefined {
    return exteriorOf(this.sim);
  }

  /** Era de la colonia (índice de ERAS). */
  eraColonia(): number {
    return erasOf(this.sim)?.st.era ?? 0;
  }

  /** Era de partida de un clan: la de lo que su pueblo sabía (8 o más saberes del Asentamiento: Asentamiento). */
  eraInicial(c: number): number {
    const h = historiaOf(this.sim)?.h;
    const p = h ? puebloDeClan(h, c) : undefined;
    const as = saberesAsentamiento();
    const n = p ? p.saber.filter((s) => as.has(s)).length : 0;
    return (
      (n >= SABERES_ASENTAMIENTO ? 1 : 0) + Math.max(0, this.eraColonia() - 2)
    );
  }

  /** Fichas de todos los clanes de la semilla (partida nueva o vieja sin bloque). `nueva`: con avance y cansancio al azar. */
  iniciar(nueva: boolean): void {
    const r = this.rng;
    this.fichas = [];
    // Nadie empieza más adelante de lo que el modo deja (calmo: ninguno por delante de la colonia).
    const tope = Math.min(ERA_MAX, this.eraColonia() + ADELANTO[this.modo]);
    for (const cl of this.w.world.clans) {
      const f: FichaCiudad = {
        e: Math.min(tope, this.eraInicial(cl.id)),
        a: 0,
        c: 0,
        p: this.w.total(cl.id),
        h: [],
      };
      if (nueva) {
        f.a = r.int(60);
        f.c = r.int(25);
      }
      if (this.w.gone[cl.id]) f.cae = this.sim.tick;
      this.fichas.push(f);
    }
    this.tv = erasOf(this.sim)?.st.vecinos ?? 0;
    this.tr = Array.from(this.w.trades);
    this.version++;
  }

  /** Los clanes que sumó otro (las hijas de la 9e) reciben su ficha con la era de la colonia. */
  private asegurar(): void {
    for (let c = this.fichas.length; c < this.w.world.clans.length; c++)
      this.fichas.push({
        e: Math.min(ERA_MAX, this.eraColonia()),
        a: 0,
        c: 0,
        p: this.w.total(c),
        h: [],
        nace: this.sim.tick,
      });
  }

  ficha(c: number): FichaCiudad | undefined {
    return this.fichas[c];
  }

  /** La era del vecino (contrato con la guerra), o null si no tiene ficha. */
  eraDe(c: number): number | null {
    const f = this.fichas[c];
    return f ? f.e : null;
  }

  /** Cuánta gente sostiene hoy su tierra (regla 1). */
  capacidad(c: number): number {
    const cl = this.w.world.clans[c];
    const f = this.fichas[c];
    if (!f) return cl.capacity;
    return Math.max(
      20,
      idiv(cl.capacity * MULT[Math.min(ERA_MAX, f.e)] * (100 - f.c), 10000),
    );
  }

  private crowd(c: number): number {
    return idiv(this.w.total(c) * 100, Math.max(1, this.capacidad(c)));
  }

  /** Contrato con la guerra: un golpe de guerra al clan `c` (cuenta para la quiebra como una guerra de fuera). */
  golpear(c: number): void {
    this.golpes = this.golpes.filter((g) => g[0] !== c);
    this.golpes.push([c, this.sim.tick]);
    this.version++;
  }

  hito(c: number, k: Hito, otro = -1): void {
    const f = this.fichas[c];
    f.h.push([this.sim.tick, k, otro]);
    if (f.h.length > HITOS_MAX) f.h.splice(0, f.h.length - HITOS_MAX);
  }

  /** Un hecho de la ciudad para el mundo exterior: corre como rumor (y, en el círculo, se sabe ya si `yaSabido`). */
  contar(c: number, q: string, cx: string, yaSabido = false): void {
    const ex = this.ex();
    if (!ex) return;
    const h = ex.nuevoHecho(Clase.Ciudad, c, -1, 0, "ciudad", cx);
    h.q = q;
    if (yaSabido)
      ex.saber(
        h.id,
        Portador.Boca,
        -1,
        ex.fidelidadBoca(Math.max(1, this.w.distance(this.w.world.clans[c]))),
      );
  }

  // ------------------------------------------------------------------ la estación

  estacion(): void {
    const sim = this.sim;
    const w = this.w;
    this.asegurar();
    const r = this.rng;
    const ex = this.ex();
    const now = sim.tick;
    const col = this.eraColonia();
    const tope = Math.min(ERA_MAX, col + ADELANTO[this.modo]);
    // "Todavía no" (eras/): los clanes del círculo que se asentaron sin nosotros se adelantan.
    const tv = erasOf(sim)?.st.vecinos ?? 0;
    if (tv > this.tv) {
      for (const cl of w.world.clans)
        if (!w.gone[cl.id] && w.distance(cl) <= CIRCULO)
          this.fichas[cl.id].a = Math.min(
            100,
            this.fichas[cl.id].a + TODAVIA_AVANCE * (tv - this.tv),
          );
    }
    this.tv = tv;
    const hechos = ex?.hechos ?? [];
    const conGolpe = (c: number, desde: number): string | null => {
      for (const h of hechos) {
        if (h.t < desde || (h.a !== c && h.b !== c)) continue;
        if (h.k === Clase.Guerra) return CAUSA_CIUDAD.golpeGuerra;
        if (h.a === c && h.k === Clase.Peste) return CAUSA_CIUDAD.golpePeste;
        if (h.a === c && h.k === Clase.Hambruna)
          return CAUSA_CIUDAD.golpeHambre;
      }
      for (const g of this.golpes)
        if (g[0] === c && g[1] >= desde) return CAUSA_CIUDAD.golpeGuerra;
      return null;
    };
    const anioMalo = (c: number) =>
      hechos.some(
        (h) =>
          (h.k === Clase.Guerra && h.fin < 0 && (h.a === c || h.b === c)) ||
          (h.a === c &&
            (h.k === Clase.Peste || h.k === Clase.Hambruna) &&
            now - h.t < TICKS_PER_YEAR),
      );
    const n0 = w.world.clans.length;
    for (let id = 0; id < n0; id++) {
      const cl = w.world.clans[id];
      const f = this.fichas[id];
      if (w.gone[id]) {
        if (f.cae === undefined) f.cae = now; // se dispersó por lo de siempre (menos de 8)
        continue;
      }
      // Parte 3: lo roto se repara (si no están en crisis) y la guerra de fuera que los atacó rompe.
      if (f.r) {
        const crisis = f.q !== undefined && now - f.q < 2 * TICKS_PER_YEAR;
        const r2 = repararRoto(f.r, now, w.pop[id * 3 + 1], this.casasVivas(id), crisis);
        if (r2) f.r = r2;
        else delete f.r;
      }
      for (const h of hechos)
        if (h.k === Clase.Guerra && h.b === id && h.t >= now - TICKS_PER_SEASON && h.t < now) this.romper(id, h.id + 1, true);
      const cap = this.capacidad(id);
      const cr = idiv(w.total(id) * 100, Math.max(1, cap));
      // 2. La tierra se cansa o descansa.
      if (cr >= LLENA) f.c = Math.min(CANSA_MAX, f.c + CANSA_SUBE);
      else if (cr < DESCANSA) f.c = Math.max(0, f.c - CANSA_BAJA);
      // 3. Mala cosecha.
      let golpe: string | null = null;
      if (cr >= COSECHA_LLENA && r.int(100) < COSECHA_PCT) {
        w.quitarPct(id, COSECHA_QUITA);
        golpe = CAUSA_CIUDAD.golpeCosecha;
      }
      f.p = Math.max(f.p, w.total(id));
      // 4. Quiebra.
      golpe ??= conGolpe(id, now - 2 * TICKS_PER_SEASON);
      if (
        f.c >= QUIEBRA_CANSA &&
        golpe &&
        (f.q === undefined || now - f.q >= QUIEBRA_CADA) &&
        r.int(100) < QUIEBRA_PCT[this.modo]
      ) {
        f.q = now;
        // Parte 3: la crisis rompe (casas que arden en el desorden; muralla que nadie cuida) antes de que se vayan.
        this.romper(id, 0, false);
        w.quitarPct(id, QUIEBRA_QUITA);
        this.hito(id, Hito.Quiebra);
        this.contar(
          id,
          RUMOR_CIUDAD.quiebra(cl.name),
          CAUSA_CIUDAD.quiebra(golpe),
        );
      }
      // Muralla (para la ciudad de la parte 2): belicosos, atacados o desde el Hierro.
      if (
        !f.m &&
        (cl.warlike ||
          f.e >= 3 ||
          hechos.some((h) => h.k === Clase.Guerra && h.b === id) ||
          this.golpes.some((g) => g[0] === id))
      ) {
        f.m = [now, Math.min(CASAS_MAX, idiv(w.total(id), GENTE_POR_CASA))];
        this.hito(id, Hito.Muralla);
      }
      // Parte 4: lo que nos copiaron en los tratos de esta estación (si vamos más adelantados).
      const copia = copiaDeTratos(w.trades[id] - (this.tr[id] ?? 0), f.e, col);
      if (copia > 0) {
        f.a = Math.min(100, f.a + copia);
        f.cn = (f.cn ?? 0) + copia;
      }
      // 5. Avance.
      if (!anioMalo(id)) {
        let v = AVANCE_BASE + (w.pop[id * 3 + 1] >= AVANCE_ADULTOS ? 1 : 0);
        let m = 0;
        for (const d of w.world.clans)
          if (
            d.id !== id &&
            !w.gone[d.id] &&
            this.fichas[d.id] &&
            this.fichas[d.id].e > f.e &&
            cellDistance(cl.x, cl.y, d.x, d.y) <= CONTACTO_DIST
          )
            m++;
        if (col > f.e && w.distance(cl) <= CONTACTO_COLONIA) m++;
        v += Math.min(AVANCE_CONTACTO_MAX, m * AVANCE_CONTACTO);
        f.a += v;
        if (f.a >= 100 && f.e < tope) {
          f.a = 0;
          f.e++;
          this.hito(id, Hito.SubeEra);
          const nuestro = (f.cn ?? 0) >= COPIA_CAUSA;
          this.contar(
            id,
            RUMOR_CIUDAD.era(cl.name, eraCiudad(f.e)),
            nuestro ? CAUSA_CIUDAD.eraNosotros : m > 0 ? CAUSA_CIUDAD.eraContacto : CAUSA_CIUDAD.eraSola,
          );
          // Parte 4: si mucho lo aprendieron de nosotros, lo sabemos (tratamos con ellos) y queda en la crónica.
          if (nuestro) sim.cronica?.record({ t: now, k: HechoTipo.Otro, i: 1, s: "vecinos:copian", s2: cl.name, x: APRENDER.cronicaCopian(cl.name, eraCiudad(f.e)) });
          delete f.cn;
        }
        f.a = Math.min(100, f.a);
      }
      // 6. Olvido.
      if (
        f.e > 0 &&
        w.total(id) * 100 < f.p * OLVIDO_PCT &&
        (f.o === undefined || now - f.o >= OLVIDO_CADA)
      ) {
        f.e--;
        f.a = 50;
        f.o = now;
        f.p = idiv(w.total(id) * 13, 10);
        this.hito(id, Hito.Olvida);
      }
      // 7. Caída.
      if (
        w.total(id) < CAE_GENTE &&
        (f.nace === undefined || now - f.nace >= CAE_GRACIA) &&
        r.int(100) < CAE_PCT[this.modo]
      ) {
        this.caer(id);
        continue;
      }
      // 8. Hija.
      if (
        cr >= HIJA_LLENA &&
        f.e >= HIJA_ERA &&
        this.vivos() < CLANES_MAX &&
        r.int(100) < HIJA_PCT
      )
        this.hija(id);
    }
    this.golpes = this.golpes.filter((g) => now - g[1] < 2 * TICKS_PER_SEASON);
    this.tr = Array.from(w.trades);
    this.version++;
  }

  // ------------------------------------------------------------------ parte 4: aprender mirando

  /** Lo que sabe hoy la ciudad del clan `c` (ids; aprender.ts). */
  saberesDe(c: number): string[] {
    // Cabo de las ruinas: lo que sabía una ciudad caída se ve en sus ruinas (lo que sabía al caer).
    const f = this.fichas[c];
    if (!f) return [];
    const h = historiaOf(this.sim)?.h;
    const p = h ? puebloDeClan(h, c) : undefined;
    return saberesDeCiudad(this.w.world.seed, c, f.e, f.a, p?.saber ?? []);
  }

  /** Lo que una caravana vería hoy en la ciudad `c` y podría traer (con los topes de aprender.ts). */
  queMirar(c: number): { id: string; pct: number }[] {
    const sa = saberOf(this.sim);
    if (!sa || !this.fichas[c]) return [];
    const idx = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));
    return elegirMirar(
      this.w.world.seed,
      c,
      this.saberesDe(c),
      this.fichas.map((f) => f.ap),
      this.sim.tick,
      (id) => sa.has(id),
      (id) => sa.available(idx.get(id) ?? -1),
    );
  }

  /**
   * La caravana llegó a la ciudad del clan: la ficha anota lo que vieron (parte 2), si iban solo a mirar ellos también
   * nos miran (parte 4, `COPIA_MIRAR`), y se eligen los saberes que nuestros ven allá (`Viaje.vi`, se cuentan al volver).
   */
  llega(v: Viaje, nombre: (p: number) => string): void {
    const c = v.d;
    if (v.ru) return llegaRuina(this, v, nombre);
    this.vimos(c);
    const f = this.fichas[c];
    if (!f || this.w.gone[c]) return;
    if (v.mi && this.eraColonia() > f.e) {
      f.a = Math.min(100, f.a + COPIA_MIRAR);
      f.cn = (f.cn ?? 0) + COPIA_MIRAR;
    }
    const ver = this.queMirar(c);
    if (!ver.length) return;
    v.vi = ver.map((x) => x.id);
    const cl = this.w.world.clans[c];
    for (const x of ver) v.cuentan.push(APRENDER.cuentan(nombre(v.guia), cl.name, saberNombre(x.id)));
    this.version++;
  }

  /**
   * Volvieron (alguien vivo): lo que vieron adelanta su línea de indagación (`saber.exponer`), con la ciudad como su
   * ¿Por qué? y una línea en la crónica. Si todavía no se puede (no hay lugar para otra línea), queda para otra visita.
   */
  vuelven(v: Viaje, vivos: readonly number[], nombre: (p: number) => string): void {
    const ids = v.vi ?? [];
    if (!vivos.length || v.k !== 0) return;
    if (!ids.length && !v.ru) return;
    const sa = saberOf(this.sim);
    const f = this.fichas[v.d];
    const cl = this.w.world.clans[v.d];
    if (!sa || !f || !cl) return;
    const quien = vivos.includes(v.guia) ? v.guia : vivos[0];
    const n = nombre(quien);
    // El % se decide al volver (otra ciudad pudo adelantar el mismo saber mientras tanto).
    const otras = (id: string) => this.fichas.filter((g, k) => k !== v.d && g.ap?.some((x) => x[0] === id)).length;
    for (const id of ids) {
      if (f.ap?.some((x) => x[0] === id)) continue;
      const o = otras(id);
      if (o >= MIRAR_CIUDADES) continue;
      const r = sa.exponer(id, o === 0 ? MIRAR_PCT : MIRAR_PCT_OTRA, (v.ru ? RUINAS_VISITA.porque : APRENDER.porque)(n, cl.name).slice(0, 120));
      if (r === "sabido") continue;
      if (r === "espera") {
        this.sim.say(APRENDER.espera(n, saberNombre(id)));
        continue;
      }
      (f.ap ??= []).push([id, this.sim.tick]);
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: quien, s: "vecinos:mirar", s2: id, x: (v.ru ? RUINAS_VISITA.cronicaSaber : APRENDER.cronica)(n, cl.name, saberNombre(id)) });
    }
    if (v.ru) vuelvenRuina(this, v, quien, nombre);
    this.version++;
  }

  /** Casas que la ciudad necesita para vivir hoy (las de las primeras parcelas: la casa k hace falta si k < esto). */
  casasVivas(c: number): number {
    const f = this.fichas[c];
    return Math.min(CASAS_TOPE, Math.floor(this.w.total(c) / gentePorCasa(f?.e ?? 0)));
  }

  /**
   * Parte 3: lo que rompe una guerra de fuera (`guerra`) o una crisis, sin mapa: por índices (roto.ts) y sin azar de la
   * partida (sale de la semilla de la ciudad, el tick y `sal`). Con muralla, la guerra abre una puerta y una brecha de 2
   * a 4 casillas; la crisis deja caer 0 a 2 casillas. Arden 1 a 3 casas habitadas (la guerra) o 1 a 2 (la crisis).
   */
  romper(c: number, sal: number, guerra: boolean): void {
    const f = this.fichas[c];
    if (!f) return;
    const now = this.sim.tick;
    const sem = semillaCiudad(this.w.world.seed, c);
    const r = (k: number) => hashCiudad(sem, now, sal, k);
    const nuevas: EntradaRota[] = [];
    if (f.m) {
      const calles = 3 + (hashCiudad(sem, 1) % 2);
      const j = r(1) % 1000;
      const n = guerra ? 2 + (r(2) % 3) : r(2) % 3;
      for (let k = 0; k < n; k++) nuevas.push([Roto.Muro, j + k, now]);
      if (guerra) nuevas.push([Roto.Puerta, r(3) % calles, now]);
    }
    const vivas = this.casasVivas(c);
    const arden = Math.min(vivas, guerra ? 1 + (r(4) % 3) : 1 + (r(4) % 2));
    for (let k = 0; k < arden; k++) nuevas.push([Roto.Casa, r(10 + k) % Math.max(1, vivas), now]);
    if (!nuevas.length) return;
    f.r = sumarRoto(f.r, nuevas);
    this.version++;
  }

  /**
   * Parte 3, CONTRATO CON LA GUERRA (la guerra parte 5 lo llama al terminar una batalla en la ciudad de un clan):
   * aplica lo que la batalla rompió y la gente que perdió. Ya traducido a lo roto por `huellaARoto` (huella.ts), que
   * es quien conoce el mapa. Muertos y cautivos salen de los adultos; los que huyeron, de todas las edades, al clan
   * amigo más cercano; los heridos sanan (no se descuentan). Un golpe fuerte (una décima de su gente o más) cuenta
   * para la quiebra como una guerra (`golpear`): si su tierra ya estaba cansada, se puede quebrar. Nunca arrasa: lo
   * más que hace es dejar casas quemadas y gente que se fue. `tomada` no cambia nada más antes del Vapor.
   */
  aplicarRoto(c: number, roto: readonly EntradaRota[], muertos: number, huyeron: number, cautivos: number): void {
    const f = this.fichas[c];
    const w = this.w;
    if (!f || w.gone[c]) return;
    const antes = w.total(c);
    w.quitarGente(c, [0, Math.max(0, muertos | 0) + Math.max(0, cautivos | 0), 0]);
    const h = Math.max(0, huyeron | 0);
    if (h > 0) {
      const t = Math.max(1, w.total(c));
      const sale = w.quitarGente(c, [idiv(h * w.pop[c * 3], t), h - idiv(h * w.pop[c * 3], t) - idiv(h * w.pop[c * 3 + 2], t), idiv(h * w.pop[c * 3 + 2], t)]);
      const cl = w.world.clans[c];
      let amigo: ClanDef | null = null;
      for (const d of w.world.clans)
        if (d.id !== c && !w.gone[d.id] && (!amigo || cellDistance(d.x, d.y, cl.x, cl.y) < cellDistance(amigo.x, amigo.y, cl.x, cl.y))) amigo = d;
      if (amigo) w.darGente(amigo.id, sale);
    }
    if (roto.length) f.r = sumarRoto(f.r, roto);
    if ((antes - w.total(c)) * 10 >= antes) this.golpear(c);
    this.version++;
  }

  vivos(): number {
    let n = 0;
    for (let c = 0; c < this.w.world.clans.length; c++)
      if (!this.w.gone[c]) n++;
    return n;
  }

  /** El clan cae: los últimos se van con el vivo más cercano y queda la ruina. */
  caer(id: number): void {
    const w = this.w;
    const cl = w.world.clans[id];
    let con: ClanDef | null = null;
    for (const d of w.world.clans)
      if (
        d.id !== id &&
        !w.gone[d.id] &&
        (!con ||
          cellDistance(d.x, d.y, cl.x, cl.y) <
            cellDistance(con.x, con.y, cl.x, cl.y))
      )
        con = d;
    if (con) w.mudarGente(id, con.id);
    else w.quitarPct(id, 100);
    w.dejarClan(id);
    const f = this.fichas[id];
    f.cae = this.sim.tick;
    this.hito(id, Hito.Cae, con ? con.id : -1);
    const cerca = w.distance(cl) <= CIRCULO;
    this.contar(
      id,
      con ? RUMOR_CIUDAD.cae(cl.name, con.name) : RUMOR_CIUDAD.caeSola(cl.name),
      CAUSA_CIUDAD.cae,
      cerca,
    );
    if (cerca)
      this.sim.addCard({
        title: corto(CAIDA_CERCA.titulo(cl.name), 32),
        text: corto(CAIDA_CERCA.texto(cl.name, con?.name ?? null), 230),
        options: [],
        gravity: "neutra",
        cause: CAIDA_CERCA.causa,
        source: "vecinos:cae",
      });
  }

  /** La ciudad llena manda una familia: a una ruina de clan cercana o a tierra buena libre (`ruinaPedida`: la demo). */
  hija(id: number, ruinaPedida = -1): number {
    const sim = this.sim;
    const w = this.w;
    const W = w.world;
    const cl = W.clans[id];
    const f = this.fichas[id];
    const libre = (x: number, y: number, d: number) =>
      x >= 0 &&
      y >= 0 &&
      x < W.w &&
      y < W.h &&
      cellDistance(x, y, w.x, w.y) >= 3 &&
      !W.clans.some((k) => !w.gone[k.id] && cellDistance(k.x, k.y, x, y) < d);
    let ruina: ClanDef | null =
      ruinaPedida >= 0 &&
      w.gone[ruinaPedida] &&
      this.fichas[ruinaPedida]?.ru === undefined
        ? W.clans[ruinaPedida]
        : null;
    if (!ruina)
      for (const k of W.clans)
        if (
          w.gone[k.id] &&
          this.fichas[k.id]?.ru === undefined &&
          cellDistance(k.x, k.y, cl.x, cl.y) <= HIJA_RUINA_DIST &&
          libre(k.x, k.y, 3) &&
          (!ruina ||
            cellDistance(k.x, k.y, cl.x, cl.y) <
              cellDistance(ruina.x, ruina.y, cl.x, cl.y))
        )
          ruina = k;
    let x = -1,
      y = -1;
    if (ruina) ((x = ruina.x), (y = ruina.y));
    else {
      const r = this.rng;
      let best = -1;
      for (
        let yy = cl.y - HIJA_TIERRA_DIST;
        yy <= cl.y + HIJA_TIERRA_DIST;
        yy++
      )
        for (
          let xx = cl.x - HIJA_TIERRA_DIST;
          xx <= cl.x + HIJA_TIERRA_DIST;
          xx++
        ) {
          if (!libre(xx, yy, 4)) continue;
          const i = yy * W.w + xx;
          const wt = W.water[i];
          if (
            wt === 1 ||
            wt === 2 ||
            W.life[i] < 30 ||
            W.clans.some((k) => k.x === xx && k.y === yy)
          )
            continue;
          const v = W.life[i] * 32 + r.int(20 * 32);
          if (v > best) ((best = v), (x = xx), (y = yy));
        }
    }
    if (x < 0) return -1;
    const sale = w.quitarGente(id, [
      Math.min(w.pop[id * 3], HIJA_NINOS),
      idiv(w.pop[id * 3 + 1] * HIJA_ADULTOS_PCT, 100),
      Math.min(w.pop[id * 3 + 2], HIJA_ANCIANOS),
    ]);
    const i = y * W.w + x;
    const viejo = W;
    const nuevo = sumarClan(
      w,
      {
        name: this.nombreHija(cl),
        x,
        y,
        values: cl.values,
        spirit: cl.spirit,
        warlike: cl.warlike,
        pop: sale,
        lang: cl.lang,
        capacity: 60 + W.life[i] * 3 + (W.river[i] >= 0 ? 60 : 0),
      },
      { relacion: w.relation[id] },
    );
    const co = comercioOf(sim);
    if (co) crecerClanesComercio(co);
    const car = caravanasOf(sim);
    if (car) crecerClanesCaravanas(car);
    const pe = peligroExtra.get(viejo);
    if (pe) peligroExtra.set(w.world, pe);
    this.fichas[nuevo] = {
      e: Math.max(0, f.e - 1),
      a: 0,
      c: 0,
      p: w.total(nuevo),
      h: [],
      nace: sim.tick,
      de: id,
    };
    const nn = w.world.clans[nuevo].name;
    if (ruina) {
      this.fichas[ruina.id].ru = nuevo;
      this.hito(ruina.id, Hito.Repoblada, nuevo);
      this.hito(nuevo, Hito.Refundada, id);
      this.contar(
        nuevo,
        RUMOR_CIUDAD.refundada(ruina.name, cl.name),
        CAUSA_CIUDAD.hija,
      );
    } else {
      this.hito(nuevo, Hito.Nace, id);
      this.contar(nuevo, RUMOR_CIUDAD.nace(nn, cl.name), CAUSA_CIUDAD.hija);
    }
    return nuevo;
  }

  /** Nombre de la familia nueva en la lengua de su clan (puro: `name`, no `fresh`), sin repetir uno del mundo. */
  private nombreHija(cl: ClanDef): string {
    const usados = new Set(this.w.world.clans.map((k) => k.name.toLowerCase()));
    const lengua = this.sim.lengua;
    if (lengua) {
      for (let k = 0; k < 12; k++) {
        const n = lengua
          .name(
            cl.id + 1,
            "clan",
            (this.w.world.seed ^
              (this.w.world.clans.length * 7919) ^
              (k * 104729)) >>>
              0,
          )
          .word.split(" ")[0];
        if (n && !usados.has(n.toLowerCase())) return n;
      }
    }
    return `${cl.name}${this.w.world.clans.length}`;
  }

  /** Ciudades vecinas, parte 2: una caravana nuestra llegó a su ciudad: se anota cómo estaba (gente y casas). */
  vimos(c: number, ruina = false): void {
    const f = this.fichas[c];
    // Cabo de las ruinas: en las ruinas también se anota (el recuerdo las levanta como ruina, `vf[9]`).
    if (!f || (this.w.gone[c] && !ruina)) return;
    const gente = this.w.total(c);
    const casas = Math.min(CASAS_MAX, Math.floor(gente / gentePorCasa(f.e)));
    f.v = [this.sim.tick, gente, casas];
    // Parte 3: lo roto que vieron (la ficha lo cuenta y el plan de guerra lo usará).
    if (f.r?.length) f.vr = f.r.map((x) => [x[0], x[1], x[2]]);
    else delete f.vr;
    // El recuerdo: lo que hace falta para rearmar la ciudad de ese día (recuerdo.ts).
    let sube = -1;
    for (const [t, k] of f.h) if (k === Hito.SubeEra) sube = t;
    f.vf = [f.e, this.w.pop[c * 3], this.w.pop[c * 3 + 1], this.w.pop[c * 3 + 2], f.p, f.q ?? -1, sube, f.m?.[0] ?? -1, f.m?.[1] ?? -1, this.w.gone[c] ? 1 : 0];
    this.version++;
  }

  // ------------------------------------------------------------------ vista

  vista(c: number): CiudadView | null {
    const f = this.fichas[c];
    if (!f) return null;
    const w = this.w;
    const now = this.sim.tick;
    const gente = w.total(c);
    const col = this.eraColonia();
    let estado: EstadoCiudad;
    if (w.gone[c]) estado = "ruina";
    else if (f.q !== undefined && now - f.q < 2 * TICKS_PER_YEAR)
      estado = "crisis";
    else {
      const cr = this.crowd(c);
      if (cr >= LLENA && f.c >= QUIEBRA_CANSA) estado = "cansada";
      else if (gente * 100 < f.p * 70) estado = "menguando";
      else if (cr >= LLENA) estado = "llena";
      else estado = "creciendo";
    }
    const nombre = (k: number) => w.world.clans[k]?.name ?? "";
    const lineas: string[] = [];
    for (const [t, k, otro] of f.h) {
      // Se sabe lo que pudo llegar de boca en boca (dos días por celda).
      if (
        !this.verTodo &&
        now < t + Math.max(1, w.distance(w.world.clans[c])) * 2 * TICKS_PER_DAY
      )
        continue;
      lineas.push(
        VECINOS_TXT.hito(
          k as Hito,
          anioDe(t),
          eraCiudad(k === Hito.Olvida ? f.e : this.eraEnHito(f, t)),
          nombre(otro),
        ),
      );
    }
    const linea = w.gone[c]
      ? `${VECINOS_TXT.ruinaLinea(anioDe(f.cae ?? now))}${f.ru !== undefined ? ` · ${VECINOS_TXT.repoblada(nombre(f.ru))}` : ""}`
      : VECINOS_TXT.linea(eraCiudad(f.e), gente, ESTADO_CIUDAD[estado]);
    return {
      era: f.e,
      eraNombre: eraCiudad(f.e),
      estado,
      linea,
      // Parte 2: desde que una caravana llegó, lo que vimos (gente y casas de ese día) en vez de "según cuentan".
      segun: w.gone[c] && f.rv !== undefined ? segunRuina(this, f) : f.v ? VISITA.vista(anioDe(f.v[0]), f.v[1], f.v[2]) + VISITA.vistaRoto(cuentaRoto(f.vr)) : VECINOS_TXT.segun,
      ...(caravanasOf(this.sim)?.enCiudad(c) || tomadaVisitable(this.sim, c) ? { mirar: true } : {}),
      ...(f.v ? { recuerdo: true } : {}),
      adelante: w.gone[c] ? 0 : Math.max(0, f.e - col),
      hitos: lineas.reverse(),
      muralla: !!f.m,
    };
  }

  /** La era a la que llegaron en un hito de subida: la de hoy menos las subidas posteriores más los olvidos posteriores. */
  private eraEnHito(f: FichaCiudad, t: number): number {
    let e = f.e;
    for (const [tt, k] of f.h)
      if (tt > t) e += k === Hito.SubeEra ? -1 : k === Hito.Olvida ? 1 : 0;
    return Math.max(0, e);
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    // Parte 4: los tratos sin contar, solo si difieren de los de hoy (si no, al cargar se toman los de hoy).
    const w = this.w;
    const trDifiere = w.trades.some((t, c) => (this.tr[c] ?? 0) !== t);
    const parte4 = trDifiere || this.fichas.some((f) => f.ap?.length || f.cn !== undefined || f.rv !== undefined);
    const d: VecinosBlob = {
      f: parte4 ? FORMAT : FORMAT_SIN_PARTE4,
      tv: this.tv,
      g: this.golpes.map((g) => [g[0], g[1]]),
      // En un orden fijo de campos (no el de cuándo se agregó cada uno): guardar y cargar da el mismo bloque.
      c: this.fichas.map((f) => {
        const o: Record<string, unknown> = { e: f.e, a: f.a, c: f.c, p: f.p, h: f.h.map((x) => [x[0], x[1], x[2]]) };
        for (const k of CAMPOS_FICHA) if (f[k] !== undefined) o[k] = f[k];
        return o as unknown as FichaCiudad;
      }),
      ...(trDifiere ? { tr: Array.from(w.trades, (_t, c) => this.tr[c] ?? 0) } : {}),
    };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(d: VecinosBlob): void {
    this.tv = d.tv;
    this.golpes = d.g.map((g) => [g[0], g[1]]);
    this.fichas = d.c.map((f) => {
      const o: FichaCiudad = {
        e: f.e,
        a: f.a,
        c: f.c,
        p: f.p,
        h: f.h.map((x) => [x[0], x[1], x[2]]),
      };
      for (const k of ["q", "o", "nace", "de", "cae", "ru"] as const)
        if (Number.isInteger(f[k])) o[k] = f[k];
      if (Array.isArray(f.m)) o.m = [f.m[0], f.m[1]];
      if (Array.isArray(f.v)) o.v = [f.v[0], f.v[1], f.v[2]];
      if (Array.isArray(f.r) && f.r.length) o.r = f.r.map((x) => [x[0], x[1], x[2]]);
      if (Array.isArray(f.vr) && f.vr.length) o.vr = f.vr.map((x) => [x[0], x[1], x[2]]);
      if (Array.isArray(f.ap) && f.ap.length) o.ap = f.ap.map((x) => [x[0], x[1]]);
      if (Number.isInteger(f.cn)) o.cn = f.cn;
      if (Array.isArray(f.vf)) o.vf = f.vf.slice();
      if (Number.isInteger(f.rv)) o.rv = f.rv;
      if (Array.isArray(f.rp)) o.rp = [f.rp[0], f.rp[1], f.rp[2]];
      return o;
    });
    this.tr = Array.isArray(d.tr) ? d.tr.slice() : Array.from(this.w.trades);
  }
}

/** Los campos que existen a veces, en el orden en que se guardan. */
const CAMPOS_FICHA = ["m", "q", "o", "nace", "de", "cae", "ru", "v", "r", "vr", "ap", "cn", "vf", "rv", "rp"] as const;

/** El nombre de un saber por su id. */
const saberNombre = (id: string) => DESCUBRIMIENTOS.find((d) => d.id === id)?.name ?? id;

const corto = (s: string, max: number) =>
  s.length <= max ? s : `${s.slice(0, max - 1)}…`;

interface VecinosBlob {
  f: number;
  tv: number;
  g: number[][];
  c: FichaCiudad[];
  /** Parte 4 (FORMAT 3): tratos ya contados por clan, solo si difieren de los de hoy. */
  tr?: number[];
}

/** Lee y valida un bloque "vecinos" (lanza Error si está dañado; null si es de otro formato: empieza de cero). */
export function parseVecinosBlob(buf: ArrayBuffer): VecinosBlob | null {
  const d = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buf)),
  ) as VecinosBlob;
  if (d.f !== FORMAT && d.f !== FORMAT_SIN_PARTE4 && d.f !== 1) return null;
  const int = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  if (!int(d.tv) || !Array.isArray(d.g) || !Array.isArray(d.c))
    throw new Error("vecinos: bloque dañado");
  for (const f of d.c)
    if (
      !f ||
      ![f.e, f.a, f.c, f.p].every(int) ||
      f.e < 0 ||
      f.e > ERA_MAX ||
      !Array.isArray(f.h) ||
      f.h.some((x) => !Array.isArray(x) || x.length !== 3 || !x.every(int)) ||
      [f.r, f.vr].some((r) => r !== undefined && (!Array.isArray(r) || r.some((x) => !Array.isArray(x) || x.length !== 3 || !x.every(int)))) ||
      (f.ap !== undefined && (!Array.isArray(f.ap) || f.ap.some((x) => !Array.isArray(x) || x.length !== 2 || typeof x[0] !== "string" || !int(x[1])))) ||
      (f.cn !== undefined && !int(f.cn)) ||
      (f.vf !== undefined && (!Array.isArray(f.vf) || f.vf.length !== 10 || !f.vf.every(int))) ||
      (f.rv !== undefined && !int(f.rv)) ||
      (f.rp !== undefined && (!Array.isArray(f.rp) || f.rp.length !== 3 || !f.rp.every(int)))
    )
      throw new Error("vecinos: ficha dañada");
  if (d.tr !== undefined && (!Array.isArray(d.tr) || !d.tr.every(int))) throw new Error("vecinos: bloque dañado");
  return d;
}

const modules = new WeakMap<Sim, Vecinos>();

export function vecinosOf(sim: Sim): Vecinos | undefined {
  return modules.get(sim);
}

/** Contrato con la guerra: la ficha de la ciudad del clan `c` (solo lectura; null sin ciudades vecinas). */
export function fichaDe(sim: Sim, c: number): Readonly<FichaCiudad> | null {
  return modules.get(sim)?.ficha(c) ?? null;
}

/** Contrato con la guerra: la era del vecino `c` (null sin ciudades vecinas: entonces vale la de antes). */
export function eraDeClan(sim: Sim, c: number): number | null {
  return modules.get(sim)?.eraDe(c) ?? null;
}

/**
 * Instala las ciudades vecinas (lo llama registerSystems después del exterior y la sequía). Sin mundo o sin exterior no
 * hace nada. El modo es el del exterior (la dificultad de la partida).
 */
export function installVecinos(sim: Sim): Vecinos | null {
  const blob = sim.restoreBlobs?.[VECINOS_BLOB];
  if (blob) delete sim.restoreBlobs![VECINOS_BLOB];
  const w = worldOf(sim);
  const ex = exteriorOf(sim);
  if (!w || !ex) return null;
  const v = new Vecinos(sim, w, ex.dif.id);
  const d = blob ? parseVecinosBlob(blob) : null;
  if (d) v.restore(d);
  else v.iniciar(sim.tick === 0);
  modules.set(sim, v);
  w.capacidadHook = (c) => v.capacidad(c);
  w.ciudadHook = (c) => v.vista(c);
  // Ciudades vecinas, parte 2: la caravana puede ir solo a mirar, y al llegar la ficha anota lo que vieron.
  const car = caravanasOf(sim);
  if (car) {
    car.mirarHook = (c) => !!v.fichas[c] && !w.gone[c];
    // Cabo de las ruinas: a las ruinas de un clan caído se va mientras nadie las haya vuelto a poblar.
    car.ruinaHook = (c) => !!v.fichas[c] && !!w.gone[c] && v.fichas[c].ru === undefined;
    car.llegaHook = (viaje) => v.llega(viaje, (p) => car.nombre(p));
    // Parte 4: lo que vieron se trae al volver (encadenado: la enfermería E4 se engancha después).
    const prev = car.vueltaHook;
    car.vueltaHook = (viaje, vivos) => {
      prev?.(viaje, vivos);
      v.vuelven(viaje, vivos, (p) => car.nombre(p));
    };
  }
  // Cabo de las ruinas: la pieza traída de unas ruinas dice de dónde vino (las de la historia tienen su propio gancho).
  const el = elaboracionOf(sim);
  if (el) {
    const prev = el.origenHook;
    el.origenHook = (k) => origenPieza(v, el.nid[k]) ?? prev?.(k) ?? null;
  }
  sim.addSystem({
    name: "vecinos",
    period: PERIOD,
    offset: OFFSET,
    run: () => {
      if (sim.tick % TICKS_PER_SEASON < TICKS_PER_DAY) v.estacion();
    },
  });
  sim.saveHooks.set(VECINOS_BLOB, () => v.serialize());
  BLOQUES_DEL_PUEBLO.add(VECINOS_BLOB);
  return v;
}
