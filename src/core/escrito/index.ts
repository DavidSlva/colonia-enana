/**
 * Fase 10, tramo 10c, "La palabra que queda" (B11 "Muesca que habla", B12 "Barro que recuerda", P1 "Hoja de pulpa" y
 * P2 "Letras sueltas" de "Eras futuras" en docs/diseno.md; ficha de vista 10c; decisión "Fase 10, tramo 10c" de
 * docs/decisiones.md). Cimiento 14: el saber vive en las personas, y desde aquí también en el barro.
 *
 *  - LA PIEDRA CON RUNAS (`runas`): el día que la colonia sabe runas, quien las sabe talla la primera piedra junto al
 *    fuego más viejo (momento, crónica); después, una junto a cada tumba nueva (tope PIEDRAS_RUNICAS_TOPE). Objeto
 *    `OBJ_EDADES.piedraRunica` (65) de vista.ts, con su tarjeta (qué dice, quién la talló, cuántos la leen).
 *  - EL ARCHIVO (`tablillas`): un objeto (66) junto al fuego. Cada TABLILLA_DIAS días un escriba (quien sabe
 *    tablillas) escribe en barro el saber escribible más frágil que todavía no está escrito (primero los que corren
 *    peligro, después los de menos portadores). La primera tablilla es "Desde aquí, lo escrito": hecho de la crónica
 *    (`edad:escrito:desde`) desde el que la crónica cambia de voz (cronica/texto.ts) y el momento en pantalla.
 *  - COCER: con el horno de barro encendido, una tablilla cruda por día se cuece (ya no la borra el agua).
 *  - LA HUMEDAD (cimiento 16, aviso antes): si hay agua a ARCHIVO_HUMEDO_R casillas del archivo y quedan tablillas
 *    crudas, la carta avisa el primer día; desde HUMEDAD_DIAS días seguidos se borra una cruda por día (la más vieja),
 *    con su carta y el hecho `tablilla:mojada` para 10h.
 *  - EL SABER DORMIDO: un saber con tablilla (o libro) cuyo último portador murió no se recuerda a la mitad sino a
 *    DORMIDO_RECORDAR_PCT del costo, si alguien vivo lee runas: se adelanta su línea de recuerdo con `exponer` del
 *    saber (ADELANTO_DORMIDO, con la tablilla como su "¿Por qué?"). Sin nadie que lea, espera (y la carta lo dice).
 *    El gancho `SaberEdadesHook.dormido` del contrato dice qué saber duerme; lo consulta el saber (lo enchufa 10a).
 *  - EL LIBRO (`prensa`, "libro"; la Pólvora todavía no está en ERAS): cada LIBRO_DIAS días quien lee copia en un
 *    libro una tablilla que no tenga libro; cada libro enseña su saber sin maestro, a LIBRO_RITMO por día (la mitad de
 *    un maestro común), a un lector adulto que no lo sabe y no aprende otra cosa; al llegar a 100, `darSaber`.
 *
 * Sin `runas` sabido no hace nada: no hay bloque ni flujo, ni objetos, ni cartas (una partida que no usa el tramo tiene
 * el mismo `stateHash` con y sin el módulo: escrito.test.ts). No usa azar: todo sale de lo que hay. El bloque
 * "escrito" (JSON, FORMAT 1) nace con lo primero que guarda.
 *
 * Costo: una pasada por día. Sin runas, un `has` (O(1)). Con runas, un recorrido de las personas por día (lectores y
 * escribas), las tablillas (≤ 64) y los libros: muy por debajo de la meta de la era (≤ 0,02 ms por tick de media).
 */
import type { Sim } from "../sim";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY } from "../calendar";
import { ADULT_AGE } from "../people/life";
import type { People } from "../people";
import { saberOf, type SaberModule } from "../saber";
import { SaberEstado } from "../saber/api";
import { vistaOf, OBJ_HORNO, type Objeto } from "../systems/vista";
import { vistaGanchos, ponerVistaGanchos } from "../systems/vista-ganchos";
import { ESCRITO_BLOB, EDADES_FORMAT, OBJ_EDADES, ganchosEdades, publicarEdad, type EscritoHook, type SaberEdadesHook, type PruebaMedida } from "../edades/api";
import { eventsOf } from "../events";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { ESCRITO_TXT as T, TABLILLA_DIAS, TABLILLAS_TOPE, HUMEDAD_DIAS, PIEDRAS_RUNICAS_TOPE, LIBRO_DIAS, PRUEBA_MUESCAS } from "../../content/escrito";
import { ESCRIBIBLES, ADELANTO_DORMIDO, LIBRO_RITMO, aguaCerca } from "./archivo";

export const OBJ_PIEDRA_RUNICA = OBJ_EDADES.piedraRunica;
export const OBJ_ARCHIVO = OBJ_EDADES.archivo;
/** Prefijo de sus hechos en la crónica (familia `edad:` del contrato). */
export const HECHO_DESDE = "edad:escrito:desde";
const DIA_OFFSET = 37;

const INDEX = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));
const nombre = (d: number) => DESCUBRIMIENTOS[d].name;
/** Las almas que pide "Muesca que habla" (su `when`), para decir cuántas faltan en la prueba del paso. */
const RUNAS_ALMAS = Number(/poblacion>=(\d+)/.exec(DESCUBRIMIENTOS.find((d) => d.id === "runas")?.when ?? "")?.[1] ?? 0);

/** Una tablilla del archivo: saber (índice), autor (persona), día, cocida. */
export interface Tablilla { d: number; a: number; dia: number; c: boolean }
/** Un libro (P2): saber, autor, día. */
export interface Libro { d: number; a: number; dia: number }

interface Bloque {
  v: number;
  tab: [number, number, number, number][];
  lib: [number, number, number][];
  /** Lectores en curso: [libro, persona, %]. */
  lee: [number, number, number][];
  desde: number;
  piedra: number;
  piedras: number;
  hum: number;
  /** Saberes dormidos ya adelantados: [d, veces que se perdió cuando se adelantó]. */
  apl: [number, number][];
  /** Saberes dormidos que esperan lector (ya avisados). */
  esp: number[];
  diaEsc: number;
  diaLib: number;
}

export class Escrito implements SaberEdadesHook, EscritoHook {
  readonly sim: Sim;
  tab: Tablilla[] = [];
  libros: Libro[] = [];
  lee: [number, number, number][] = [];
  /** Tick de la primera tablilla ("Desde aquí, lo escrito"), o -1. */
  desde = -1;
  /** Persona que talló la primera piedra (o -2 si no hubo quién), -1 si todavía no. */
  piedra = -1;
  piedras = 0;
  /** Días seguidos con el archivo mojado. */
  hum = 0;
  private apl = new Map<number, number>();
  private esp = new Set<number>();
  private diaEsc = -1;
  private diaLib = -1;
  private activo = false;
  version = 0;
  /** Si la colonia imprime (P2). Hasta que la Pólvora entre en ERAS (10g) nadie sabe "libro"; las pruebas lo ponen. */
  imprentaHook: (() => boolean) | null = null;

  constructor(sim: Sim) {
    this.sim = sim;
  }

  private get saber(): SaberModule | undefined {
    return saberOf(this.sim);
  }
  private get people(): People {
    return this.sim.people as People;
  }

  /** El bloque se guarda desde lo primero que cambia (sin runas, nunca). */
  private activar(): void {
    if (this.activo) return;
    this.activo = true;
    this.sim.saveHooks.set(ESCRITO_BLOB, () => this.serialize());
  }

  // ---------------------------------------------------------------- ganchos del contrato

  sirve(): string | null {
    return null;
  }
  /** Duerme (no se olvida del todo) si tiene tablilla o libro en el archivo. */
  dormido(id: string): boolean {
    const d = INDEX.get(id);
    return d !== undefined && this.escrito(d) !== null;
  }
  escribe(): boolean {
    return this.desde >= 0;
  }
  leen(): number {
    return this.lectores().length;
  }

  /**
   * "Una tablilla o veinte muescas" (`PASO_BRONCE`): una tablilla en el archivo, o PRUEBA_MUESCAS muescas en la tabla
   * y alguien vivo que lea runas. Si falta, la línea dice qué, en palabras. Solo lee.
   */
  pruebaEscrito(): PruebaMedida {
    const P = T.prueba;
    if (this.tab.length > 0) return { ok: true, linea: P.tablillas(this.tab.length) };
    const n = vistaOf(this.sim)?.tablaN ?? 0;
    const lect = this.lectores();
    if (n >= PRUEBA_MUESCAS && lect.length > 0) return { ok: true, linea: P.muescas(n, this.primero(lect[0])) };
    const pob = Math.max(0, Math.floor(eventsOf(this.sim)?.ctx.metrics.get("poblacion") ?? 0));
    return {
      ok: false,
      linea: P.falta([P.sinTablilla(this.saber?.has("tablillas") === true, !!vistaOf(this.sim)?.objeto(OBJ_ARCHIVO)), P.sinMuescas(n, lect.length > 0, this.saber?.has("runas") ? 0 : Math.max(0, RUNAS_ALMAS - pob))]),
    };
  }

  /** Si la colonia sabe lo que abre `clave` (para las pruebas del paso de era). */
  sabe(clave: string): boolean {
    return this.saber?.unlocked(clave) === true;
  }

  imprime(): boolean {
    return this.imprentaHook ? this.imprentaHook() : this.saber?.unlocked("libro") === true;
  }

  /** Lo escrito de un saber (la tablilla o el libro), o null. */
  escrito(d: number): { k: "tablilla" | "libro"; a: number } | null {
    const t = this.tab.find((x) => x.d === d);
    if (t) return { k: "tablilla", a: t.a };
    const l = this.libros.find((x) => x.d === d);
    return l ? { k: "libro", a: l.a } : null;
  }

  // ---------------------------------------------------------------- personas

  private vivo(p: number): boolean {
    const s = this.saber;
    return !!s && p >= 0 && s.agentOf(p) >= 0;
  }
  private quienSabe(d: number, adulto = true): number[] {
    const s = this.saber;
    const pe = this.people;
    const out: number[] = [];
    if (!s || !pe) return out;
    for (let p = 0; p < pe.count; p++) if (!pe.dead[p] && s.knows(p, d) && s.agentOf(p) >= 0 && (!adulto || pe.ageOf(p) >= ADULT_AGE)) out.push(p);
    return out;
  }
  /** Quienes leen runas (vivos, adultos). */
  lectores(): number[] {
    const d = INDEX.get("runas");
    return d === undefined ? [] : this.quienSabe(d);
  }
  private nombreDe(p: number): string {
    return p >= 0 ? (this.sim.names[p] ?? "Alguien") : "Alguien";
  }
  private primero(p: number): string {
    return this.nombreDe(p).split(" ")[0];
  }
  /** El nombre de la colonia en su lengua (lo que dice la primera piedra), o null sin lengua. */
  private colonia(): string | null {
    const L = this.sim.lengua as unknown as { colonia?: () => { word?: string } } | null;
    try {
      return L?.colonia?.()?.word || null;
    } catch {
      return null;
    }
  }
  /** Pone un objeto junto a la persona `p` (cuando no hay hoguera encendida), o null. */
  private ponerJunto(t: number, rmin: number, rmax: number, pared: boolean, p: number): Objeto | null {
    const pos = this.posDe(p);
    const vi = vistaOf(this.sim);
    return pos >= 0 && vi ? (vi.ponerCerca(t, rmin, rmax, pared, pos) ?? (pared ? vi.ponerCerca(t, rmin, rmax, false, pos) : null)) : null;
  }
  private posDe(p: number): number {
    const a = this.saber?.agentOf(p) ?? -1;
    return a >= 0 ? this.sim.agents.pos[a] : -1;
  }

  // ---------------------------------------------------------------- el día

  dia(): void {
    const s = this.saber;
    if (!s || (!this.activo && !s.has("runas"))) return;
    const hoy = Math.floor(this.sim.tick / TICKS_PER_DAY);
    if (s.unlocked("piedra_runica") && this.piedra === -1) this.primeraPiedra();
    if (s.unlocked("archivo")) this.archivo(hoy);
    this.cocer();
    this.humedad();
    this.dormidos();
    if (this.imprime()) this.imprimir(hoy);
    this.leer();
  }

  private primeraPiedra(): void {
    const vi = vistaOf(this.sim);
    const d = INDEX.get("runas")!;
    const quien = this.quienSabe(d)[0] ?? -1;
    if (!vi || quien < 0) return;
    // Junto al fuego más viejo; sin hoguera encendida, junto a quien la talla.
    const o = vi.ponerCerca(OBJ_PIEDRA_RUNICA, 2, 5, false) ?? this.ponerJunto(OBJ_PIEDRA_RUNICA, 1, 4, false, quien);
    if (!o) return;
    this.activar();
    o.p = quien;
    o.n = 0;
    this.piedra = quien;
    const dice = this.colonia() ?? this.primero(quien);
    vi.momentoOtro("escrito:piedra", "Muesca que habla", T.momentoPiedra(this.primero(quien), dice), quien, o.pos);
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, a: quien, s: "edad:escrito:piedra", x: T.piedraPrimera(this.nombreDe(quien), dice) });
    this.version++;
  }

  /** Una piedra con runas junto a la tumba de `muerto` (envoltorio de `VistaGanchos.tumba`). */
  tumba(pos: number, muerto: number): void {
    const s = this.saber;
    const vi = vistaOf(this.sim);
    if (!s || !vi || !s.unlocked("piedra_runica") || this.piedras >= PIEDRAS_RUNICAS_TOPE) return;
    const quien = this.lectores()[0] ?? -1;
    if (quien < 0) return;
    const o = vi.ponerCerca(OBJ_PIEDRA_RUNICA, 1, 2, false, pos);
    if (!o) return;
    this.activar();
    o.p = quien;
    o.n = 1 + Math.max(0, muerto); // 1 + el muerto (0 es la primera)
    this.piedras++;
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: quien, b: muerto >= 0 ? muerto : undefined, s: "edad:escrito:piedra_tumba", x: T.piedraTumba(this.nombreDe(quien), this.nombreDe(muerto)) });
    this.version++;
  }

  private archivo(hoy: number): void {
    const vi = vistaOf(this.sim);
    const s = this.saber!;
    if (!vi) return;
    let ar = vi.objeto(OBJ_ARCHIVO);
    if (!ar) {
      const dt0 = INDEX.get("tablillas")!;
      ar = vi.ponerCerca(OBJ_ARCHIVO, 2, 6, true) ?? this.ponerJunto(OBJ_ARCHIVO, 1, 5, true, this.quienSabe(dt0)[0] ?? -1) ?? undefined;
      if (!ar) return;
      this.activar();
      this.version++;
    }
    if (this.tab.length >= TABLILLAS_TOPE || (this.diaEsc >= 0 && hoy - this.diaEsc < TABLILLA_DIAS)) return;
    const dt = INDEX.get("tablillas")!;
    const escriba = this.quienSabe(dt)[0] ?? -1;
    if (escriba < 0) return;
    // Lo más frágil primero: los que corren peligro, después los de menos portadores (y el orden de la lista).
    const riesgo = new Set(s.atRisk());
    let best = -1, bestK = Infinity;
    for (const d of ESCRIBIBLES) {
      if (s.state[d] !== SaberEstado.Sabido || this.tab.some((t) => t.d === d)) continue;
      const k = (riesgo.has(DESCUBRIMIENTOS[d].id) ? 0 : 1_000_000) + s.carriers[d] * 1000 + d;
      if (k < bestK) {
        bestK = k;
        best = d;
      }
    }
    if (best < 0) return;
    this.activar();
    this.diaEsc = hoy;
    this.tab.push({ d: best, a: escriba, dia: hoy, c: false });
    ar.n = this.tab.length;
    this.version++;
    if (this.desde < 0) {
      this.desde = this.sim.tick;
      vi.momentoOtro("escrito:tablilla", "Barro que recuerda", T.momentoTablilla(this.primero(escriba)), escriba, ar.pos);
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 3, a: escriba, s: HECHO_DESDE, x: T.desdeEscrito(this.nombreDe(escriba), nombre(best)) });
    } else this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: escriba, s: `edad:escrito:tablilla:${DESCUBRIMIENTOS[best].id}`, x: T.escribio(this.nombreDe(escriba), nombre(best)) });
  }

  private cocer(): void {
    const vi = vistaOf(this.sim);
    const s = this.saber!;
    if (!vi || !s.unlocked("horno")) return;
    const h = vi.objeto(OBJ_HORNO);
    if (!h || !vi.fuegoCerca(h.pos)) return;
    const t = this.tab.find((x) => !x.c);
    if (!t) return;
    t.c = true;
    this.version++;
    this.sim.say(T.cocida(nombre(t.d)));
  }

  private humedad(): void {
    const vi = vistaOf(this.sim);
    const ar = vi?.objeto(OBJ_ARCHIVO);
    const crudas = this.tab.filter((t) => !t.c);
    const agua = ar ? aguaCerca(this.sim, ar.pos) : -1;
    if (!ar || agua < 0 || !crudas.length) {
      if (this.hum) this.version++;
      this.hum = 0;
      return;
    }
    this.hum++;
    this.version++;
    if (this.hum === 1)
      this.sim.addCard({ title: T.avisoHumedo.titulo, text: T.avisoHumedo.texto(crudas.length, HUMEDAD_DIAS), options: [], gravity: "amenaza", cause: T.avisoHumedo.causa, source: "escrito:humedo", lugar: ar.pos });
    if (this.hum <= HUMEDAD_DIAS) return;
    const t = crudas[0];
    this.tab.splice(this.tab.indexOf(t), 1);
    ar.n = this.tab.length;
    const queda = this.saber?.state[t.d] === SaberEstado.Sabido;
    this.sim.addCard({ title: T.borrada.titulo, text: T.borrada.texto(nombre(t.d), this.nombreDe(t.a), queda), options: [], gravity: "mala", cause: T.borrada.causa, source: "escrito:borrada", lugar: ar.pos });
    publicarEdad(this.sim, { k: "tablilla:mojada", tick: this.sim.tick, persona: t.a, casilla: ar.pos, ciudad: 0, causa: T.borrada.causa });
  }

  private dormidos(): void {
    const s = this.saber!;
    const ds = new Set<number>([...this.tab.map((t) => t.d), ...this.libros.map((l) => l.d)]);
    let lect: number[] | null = null;
    for (const d of [...ds].sort((a, b) => a - b)) {
      if (s.state[d] !== SaberEstado.Olvidado || this.apl.get(d) === s.lostTimes[d]) continue;
      const e = this.escrito(d)!;
      lect ??= this.lectores();
      if (!lect.length) {
        if (!this.esp.has(d)) {
          this.esp.add(d);
          this.activar();
          this.sim.addCard({ title: T.dormidoSinLector.titulo(nombre(d)), text: T.dormidoSinLector.texto(nombre(d)), options: [], gravity: "neutra", cause: T.dormidoSinLector.causa, source: `escrito:dormido:${DESCUBRIMIENTOS[d].id}` });
        }
        continue;
      }
      const r = s.exponer(DESCUBRIMIENTOS[d].id, ADELANTO_DORMIDO, T.fuenteDormido(this.nombreDe(e.a), e.k));
      if (r !== "abierta" && r !== "adelanta") continue; // sin lugar para la línea hoy: mañana
      this.activar();
      this.apl.set(d, s.lostTimes[d]);
      this.esp.delete(d);
      this.version++;
      this.sim.addCard({ title: T.dormido.titulo(nombre(d)), text: T.dormido.texto(nombre(d), this.nombreDe(e.a), this.primero(lect[0])), options: [], gravity: "neutra", cause: T.dormido.causa, source: `escrito:dormido:${DESCUBRIMIENTOS[d].id}`, personId: lect[0] });
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, a: e.a, s: `edad:escrito:dormido:${DESCUBRIMIENTOS[d].id}`, x: T.cronicaDormido(nombre(d), this.nombreDe(e.a)) });
    }
  }

  private imprimir(hoy: number): void {
    if (this.diaLib >= 0 && hoy - this.diaLib < LIBRO_DIAS) return;
    const t = this.tab.find((x) => !this.libros.some((l) => l.d === x.d));
    const quien = this.lectores()[0] ?? -1;
    if (!t || quien < 0) return;
    this.activar();
    this.diaLib = hoy;
    this.libros.push({ d: t.d, a: quien, dia: hoy });
    this.version++;
    if (this.libros.length === 1) {
      const ar = vistaOf(this.sim)?.objeto(OBJ_ARCHIVO);
      vistaOf(this.sim)?.momentoOtro("escrito:libro", "Letras sueltas", T.momentoLibro(this.primero(quien)), quien, ar?.pos ?? this.posDe(quien));
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 3, a: quien, s: "edad:escrito:libro", x: T.primerLibro(this.nombreDe(quien), nombre(t.d)) });
    }
  }

  /** Cada libro enseña su saber a un lector por vez, sin maestro. */
  private leer(): void {
    if (!this.libros.length) return;
    const s = this.saber!;
    const pe = this.people;
    // Los que siguen: avanzan o terminan.
    const sigue: [number, number, number][] = [];
    for (const [b, p, pct] of this.lee) {
      const l = this.libros[b];
      if (!l || !this.vivo(p) || s.knows(p, l.d)) continue;
      const v = pct + LIBRO_RITMO;
      if (v < 100) {
        sigue.push([b, p, v]);
        continue;
      }
      s.darSaber(p, l.d);
      this.sim.say(T.aprendioLibro(this.primero(p), nombre(l.d)));
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: p, s: `edad:escrito:leyo:${DESCUBRIMIENTOS[l.d].id}`, x: T.aprendioLibro(this.nombreDe(p), nombre(l.d)) });
    }
    this.lee = sigue;
    // Un lector nuevo por libro libre (de un saber que se sabe: lo dormido va por su línea de recuerdo).
    let lect: number[] | null = null;
    for (let b = 0; b < this.libros.length; b++) {
      if (this.lee.some((x) => x[0] === b)) continue;
      const d = this.libros[b].d;
      if (s.state[d] !== SaberEstado.Sabido) continue;
      lect ??= this.lectores();
      const p = lect.find((q) => !s.knows(q, d) && !s.learningOf(q) && !s.inquiring(q) && !this.lee.some((x) => x[1] === q) && pe.ageOf(q) >= ADULT_AGE);
      if (p === undefined) continue;
      this.lee.push([b, p, 0]);
    }
    this.version++;
  }

  // ---------------------------------------------------------------- la tarjeta

  tarjeta(o: Objeto): { titulo: string; texto: string } | null {
    if (o.t === OBJ_PIEDRA_RUNICA) {
      const dice = o.n === 0 ? (this.colonia() ?? this.primero(o.p)) : this.nombreDe(o.n - 1);
      return { titulo: T.tarjetaPiedra.titulo, texto: T.tarjetaPiedraTexto(dice, this.nombreDe(o.p), this.lectores().length) };
    }
    if (o.t !== OBJ_ARCHIVO) return null;
    if (!this.tab.length && !this.libros.length) return { titulo: T.tarjetaArchivo.titulo, texto: T.archivoVacio };
    const cocidas = this.tab.filter((t) => t.c).length;
    let texto = T.archivoTexto(this.tab.length - cocidas, cocidas, this.libros.length);
    texto += T.archivoLista(this.tab.slice(0, 4).map((t) => T.tablillaDe(nombre(t.d), this.primero(t.a), t.c)));
    const agua = aguaCerca(this.sim, o.pos);
    if (agua >= 0 && this.tab.some((t) => !t.c)) texto += T.archivoHumedo(agua);
    if (!this.lectores().length) texto += T.archivoSinLector;
    return { titulo: T.tarjetaArchivo.titulo, texto };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Bloque = {
      v: EDADES_FORMAT,
      tab: this.tab.map((t) => [t.d, t.a, t.dia, t.c ? 1 : 0]),
      lib: this.libros.map((l) => [l.d, l.a, l.dia]),
      lee: this.lee.map((x) => [x[0], x[1], x[2]]),
      desde: this.desde,
      piedra: this.piedra,
      piedras: this.piedras,
      hum: this.hum,
      apl: [...this.apl].sort((x, y) => x[0] - y[0]),
      esp: [...this.esp].sort((x, y) => x - y),
      diaEsc: this.diaEsc,
      diaLib: this.diaLib,
    };
    const u8 = new TextEncoder().encode(JSON.stringify(b));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<Bloque>;
    if (!o || o.v !== EDADES_FORMAT) throw new Error("escrito: bloque dañado");
    const D = DESCUBRIMIENTOS.length;
    const okD = (d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) < D;
    const filas = (x: unknown, n: number) => (Array.isArray(x) ? (x as number[][]).filter((r) => Array.isArray(r) && r.length >= n && r.every((v) => typeof v === "number")) : []);
    this.tab = filas(o.tab, 4).filter((r) => okD(r[0])).map((r) => ({ d: r[0], a: r[1] | 0, dia: r[2] | 0, c: r[3] === 1 }));
    this.libros = filas(o.lib, 3).filter((r) => okD(r[0])).map((r) => ({ d: r[0], a: r[1] | 0, dia: r[2] | 0 }));
    this.lee = filas(o.lee, 3).map((r) => [r[0] | 0, r[1] | 0, r[2] | 0] as [number, number, number]);
    const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
    this.desde = num(o.desde, -1);
    this.piedra = num(o.piedra, -1);
    this.piedras = num(o.piedras, 0);
    this.hum = num(o.hum, 0);
    this.apl = new Map(filas(o.apl, 2).filter((r) => okD(r[0])).map((r) => [r[0], r[1]] as [number, number]));
    this.esp = new Set((Array.isArray(o.esp) ? o.esp : []).filter(okD) as number[]);
    this.diaEsc = num(o.diaEsc, -1);
    this.diaLib = num(o.diaLib, -1);
    this.activar();
  }
}

const modulos = new WeakMap<Sim, Escrito>();
/** Eras jugables: las tablillas del archivo que valen la prueba "gremio_archivo" (diseño: "un archivo de veinte tablillas"). */
const ARCHIVO_PRUEBA = 20;

export function escritoOf(sim: Sim): Escrito | undefined {
  return modulos.get(sim);
}

/**
 * Instala el escrito (al final de registerSystems, después de los oficios de las criaturas, en el orden de la fase 10:
 * metal, carros, escrito…). Engancha la tarjeta de sus objetos y la tumba de vista.ts encadenando lo que había, y
 * pone sus ganchos del contrato (`SaberEdadesHook.dormido`, `EscritoHook`). Sin saber ni vista no hace nada.
 */
export function installEscrito(sim: Sim): Escrito | null {
  const blob = sim.restoreBlobs?.[ESCRITO_BLOB];
  if (blob) delete sim.restoreBlobs![ESCRITO_BLOB];
  const vi = vistaOf(sim);
  if (!saberOf(sim) || !vi) return null;
  const e = new Escrito(sim);
  if (blob) e.restore(blob);
  modulos.set(sim, e);
  const g = ganchosEdades(sim);
  g.saber.push(e);
  g.escrito = e;
  g.pruebas.set("escrito", () => e.pruebaEscrito());
  // Eras jugables (2026-12-25): lo que este tramo mide del paso a los Gremios ("un gremio formado o un archivo de
  // veinte tablillas": compone con la del gremio de 10g, vale si cualquiera vale) y a la Pólvora (papel y prensa).
  const prevG = g.pruebas.get("gremio_archivo");
  const archivo = () => {
    const n = e.tab.length;
    return n >= ARCHIVO_PRUEBA ? { ok: true, linea: `El archivo guarda ${n} tablillas.` } : { ok: false, linea: `El archivo guarda ${n} de ${ARCHIVO_PRUEBA} tablillas.` };
  };
  g.pruebas.set("gremio_archivo", prevG ? () => {
    const a = prevG();
    if (a.ok) return a;
    const b = archivo();
    return b.ok ? b : a;
  } : archivo);
  g.pruebas.set("papel", () => (e.sabe("papel") ? { ok: true, linea: "Se hacen hojas de pulpa en el molino." } : { ok: false, linea: "Nadie sabe hacer hojas de pulpa todavía." }));
  g.pruebas.set("prensa", () => {
    const n = e.libros.length;
    if (n > 0) return { ok: true, linea: `${n === 1 ? "Un libro impreso" : `${n} libros impresos`} enseñan sin maestro.` };
    return { ok: false, linea: e.imprime() ? "La prensa está, pero todavía no salió ningún libro." : "Nadie sabe imprimir con letras sueltas todavía." };
  });
  const prevT = vi.tarjetaExtraHook;
  vi.tarjetaExtraHook = (o) => e.tarjeta(o) ?? prevT?.(o) ?? null;
  const vg = vistaGanchos(sim);
  if (vg)
    ponerVistaGanchos(sim, {
      ...vg,
      tumba: (pos, person, digger) => {
        const r = vg.tumba(pos, person, digger);
        e.tumba(pos, person);
        return r;
      },
    });
  sim.addSystem({ name: "escrito", period: TICKS_PER_DAY, offset: DIA_OFFSET, run: () => e.dia() });
  return e;
}
