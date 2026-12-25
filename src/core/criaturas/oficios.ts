/**
 * Fase 8e, tramo C5: lo que la colonia hace con lo que sabe y junta de las criaturas (docs/diseno.md, "Criaturas
 * fantásticas", tramo C5; decisión del 24-12-2026 "C5: materiales, saber, oficios y sucesos raros de las criaturas").
 *
 *  - Materia: lo que deja una criatura cazada (`CRIATURA[sp].deja`, solo los ids de `MATERIALES_CRIATURA`) se suma a la
 *    materia de la crianza (`crianzaOf(sim).materia`, la misma que llenan la lana, el musgo, la seda y los gastrolitos de
 *    los criados). La magia la lee por su contrato (esencias en `MATERIALES` de content/formas.ts).
 *  - Oficios, una vez por día: la lana va al huso (hilo), la seda de velo a la cuerda, el musgo vivo a la tierra de los
 *    bancales, la hiel apura la tina, cuatro gastrolitos se cuelgan como pesas del telar (desde entonces el día que se
 *    teje se ahorra un ovillo) y, con "Cera de sello", la cera de tambor sella vasijas (guardan más: `conservaExtraHook`
 *    de vista.ts). La cera sale de la caza del tamborilero y, cada cinco días, del muro de un nido ya frenado.
 *  - Rastreo: toda fiera avisa un día más (`FaunaFantastica.avisoExtraHook` → `diasAviso` de senales.ts) y cada rastro
 *    fresco de una fiera sale en el registro con quien lo leyó.
 *  - Trampa de foso: con amenaza (hueste o rastro fresco de fiera), el foso tapado junto a la boca principal
 *    (`OBJ_FOSO`); en el choque resta a los que atacan la casa (`registrarCriaturasChoque` de guerra/api.ts).
 *  - Campana de hueso (Bronce, `SABER_FUTURO`): colgada junto a la boca con un hueso que suena; suma aguante a quien
 *    defiende y sostiene el suceso raro "La campana que sonó sola". Hoy no se alcanza: espera la era.
 *  - Brasilla: una brasilla criada que vive cerca de la boca alumbra el choque de noche.
 *  - Ganchos de sucesos raros: cada día, lo que el estado muestra (un velo entero, un cachorro criado, el bramador
 *    rezagado, el tocón de las ofrendas, la campana) queda como gancho en `rarezasOf(sim).st.ganchos`, y se quita cuando
 *    ya no está: así la causa del suceso es verdad (src/content/rarezas-criaturas.ts).
 *
 * Bloque "criaturas-oficios" (JSON, FORMAT 1) solo desde que algo se guarda (pesas, vasijas selladas, primeras veces);
 * sin flujo de azar propio (todo sale del estado). `{ criaturas: false }` o `{ oficiosCriaturas: false }` lo apagan.
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY } from "../calendar";
import { CRIATURA, MATERIALES_CRIATURA, OFICIOS_CRIATURA_TEXTO as T } from "../../content/criaturas";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { GANCHOS_CRIATURA, type GanchoCriatura } from "../../content/rarezas-criaturas";
import { SPECIES, SP_BRASILLA, SP_GARRON, SP_TAMBORILERO } from "../systems/fauna";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { OBJ_CAMPANA, OBJ_FOSO, OBJ_TELAR, OBJ_VASIJAS, VASIJA_CAP, vistaOf, type Objeto } from "../systems/vista";
import { huertosOf } from "../systems/huertos";
import { elaboracionOf } from "../elaboracion";
import { HILO_MAX } from "../elaboracion/oficios";
import { rarezasOf } from "../events/rarezas";
import { registrarCriaturasChoque, type ChoqueEntrada, type Modificador } from "../guerra/api";
import { defensaOf } from "../defensa";
import { crianzaOf, type Crianza } from "./crianza";
import { faunaFantasticaOf, type FaunaFantastica } from "./fauna";

export const OFICIOS_CRIATURAS_BLOB = "criaturas-oficios";
export const OFICIOS_CRIATURAS_FORMAT = 1;
/** La pasada del día (después de la de la fauna, 60, y la de la crianza, 90). */
const DIA_OFFSET = 130;
const DAY = TICKS_PER_DAY;

/** Lo que suman las vasijas selladas a la conserva (%), sobre la parte que cubren (las vasijas solas: 40). */
export const CONSERVA_SELLO = 20;
/** Vasijas que sella una cera; gastrolitos que pide el telar; cada cuántos días da cera un nido frenado. */
export const SELLO_POR_CERA = 2, PESAS_GASTROLITOS = 4, CERA_NIDO_DIAS = 5;
/** Días que la hiel le quita a la tina; tierra que da un musgo vivo a los bancales y hasta dónde. */
export const HIEL_DIAS = 2, MUSGO_MATERIA = 6, MUSGO_HASTA = 8;
/** Radio (casillas, en el plano) de la boca en que una brasilla alumbra el choque; días de un rastro "fresco" de fiera. */
export const BRASILLA_R = 6, RASTRO_FRESCO_DIAS = 10;
/** Lo que suman al choque (fuerza en %, aguante). */
export const FOSO_FUERZA = -10, FOSO_AGUANTE = -5, CAMPANA_AGUANTE = 8, BRASILLA_FUERZA = 5;

const IDS_CRIATURA = new Set(MATERIALES_CRIATURA.map((m) => m.id));
const NOMBRE_MAT = new Map(MATERIALES_CRIATURA.map((m) => [m.id, m.nombre]));
const CON_NOMBRE = new Set(MATERIALES_CRIATURA.filter((m) => m.conNombre).map((m) => m.id));
const IDX_SABER = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));

/** Primeras veces que se dicen en el registro (bits del bloque). */
const P_LANA = 1, P_SEDA = 2, P_MUSGO = 4, P_HIEL = 8, P_CERA = 16, P_SELLO = 32;

interface OficiosBlob {
  f: number;
  /** Pesas de gastrolito colgadas del telar (0/1), vasijas selladas, primeras veces (bits). */
  pe: number;
  se: number;
  pr: number;
}

export class OficiosCriaturas {
  pesas = 0;
  selladas = 0;
  pr = 0;
  activa = false;
  /** C5d: lo que es siempre pieza con nombre se vuelve trofeo (lo pone criaturas/piezas.ts; true si lo hizo). */
  trofeoHook: ((mat: string, sp: number, a: number) => boolean) | null = null;
  /** Tick del último choque en que se contó a los que cayeron en el foso. */
  private fosoTick = -1;

  constructor(readonly sim: Sim) {}

  private get cr(): Crianza | undefined {
    return crianzaOf(this.sim);
  }
  private get ff(): FaunaFantastica | undefined {
    return faunaFantasticaOf(this.sim);
  }
  private sabe(k: string): boolean {
    return this.sim.saber?.unlocked(k) === true;
  }
  activar(): void {
    if (this.activa) return;
    this.activa = true;
    this.sim.saveHooks.set(OFICIOS_CRIATURAS_BLOB, () => this.serialize());
  }
  private dato(cambio: () => void): void {
    this.activar();
    cambio();
  }
  private primera(bit: number, linea: string): void {
    if (this.pr & bit) return;
    this.dato(() => (this.pr |= bit));
    this.sim.say(linea);
  }

  // ---------------------------------------------------------------- la caza

  /** Lo que deja una criatura cazada (solo materia de criatura; carne y cuero los lleva stoneage.ts). */
  abatida(_k: number, sp: number, a: number): void {
    const def = CRIATURA[sp];
    const cr = this.cr;
    if (!def || !cr) return;
    const partes: string[] = [];
    for (const d of def.deja) {
      if (!IDS_CRIATURA.has(d.mat) || d.n <= 0) continue;
      // C5d (criaturas/piezas.ts): lo que es siempre pieza con nombre (el cuerno espiral, la crin blanca) va a la
      // repisa como trofeo de quien la cazó, no a la materia. Sin el gancho (sin elaboración), a la materia como antes.
      if (CON_NOMBRE.has(d.mat) && this.trofeoHook?.(d.mat, sp, a)) continue;
      cr.activar();
      cr.sumar(d.mat, d.n);
      partes.push(`${d.n} de ${NOMBRE_MAT.get(d.mat)}`);
    }
    if (partes.length) this.sim.say(T.caza(this.nombre(this.sim.agents.nameId[a] ?? -1), partes.join(" y ")));
  }

  // ---------------------------------------------------------------- la pasada del día

  dia(): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / DAY);
    this.oficios(day);
    this.objetos();
    if (this.sabe("rastreo")) this.leerRastros();
    this.ganchos();
  }

  private oficios(day: number): void {
    const sim = this.sim;
    const cr = this.cr;
    const e = elaboracionOf(sim);
    const vi = vistaOf(sim);
    if (!cr || !e) return;
    const of = e.of;
    const hay = (m: string) => cr.materia.get(m) ?? 0;
    // La lana al huso: un vellón, dos ovillos.
    if (hay("lana") > 0 && e.sabe("hilo") && of.hilo + 2 <= HILO_MAX && cr.tomar("lana", 1)) {
      of.hilo += 2;
      this.primera(P_LANA, T.lana);
    }
    // La seda de velo a la cuerda (no se pudre).
    const pide = e.cuerdaPide();
    if (hay("seda_velo") > 0 && pide > 0 && e.cuerda < pide && cr.tomar("seda_velo", 1)) {
      e.cuerda += 2;
      this.primera(P_SEDA, T.seda);
    }
    // El musgo vivo a la tierra de los bancales.
    const hu = huertosOf(sim);
    if (hu && hay("musgo_vivo") > 0 && hu.materia < MUSGO_HASTA && cr.tomar("musgo_vivo", 1)) {
      hu.materia += MUSGO_MATERIA;
      this.primera(P_MUSGO, T.musgo);
    }
    // La hiel apura la tina (una vez por tanda).
    if (hay("hiel") > 0 && of.tinaN > 0 && of.tinaHasta - sim.tick > (HIEL_DIAS + 1) * DAY && cr.tomar("hiel", 1)) {
      of.tinaHasta -= HIEL_DIAS * DAY;
      this.primera(P_HIEL, T.hiel);
    }
    // Los gastrolitos como pesas del telar: una vez; desde entonces, el día que se teje se ahorra un ovillo.
    const telar = vi?.objeto(OBJ_TELAR);
    if (!this.pesas && telar && hay("gastrolito") >= PESAS_GASTROLITOS && e.sabe("tela")) {
      cr.tomar("gastrolito", PESAS_GASTROLITOS);
      this.dato(() => (this.pesas = 1));
      sim.say(T.pesas);
    } else if (this.pesas && telar && telar.n === 1 && of.hilo < HILO_MAX) of.hilo++;
    // La cera: del muro de un nido frenado, cada cinco días; con ella se sellan vasijas.
    const ff = this.ff;
    if (this.sabe("cera_sello") && ff && day % CERA_NIDO_DIAS === 0 && ff.nidos.some((n) => n[5] === 1)) {
      cr.activar();
      cr.sumar("cera_tambor", 1);
      this.primera(P_CERA, T.cera);
    }
    const v = vi?.objeto(OBJ_VASIJAS);
    const nv = v ? vi!.cuantas(v) : 0;
    if (this.selladas > nv) this.dato(() => (this.selladas = nv));
    if (this.sabe("cera_sello") && v && this.selladas < nv && hay("cera_tambor") > 0 && cr.tomar("cera_tambor", 1)) {
      const n = Math.min(SELLO_POR_CERA, nv - this.selladas);
      this.dato(() => (this.selladas += n));
      vi!.usar("cera_sello", -1, v.pos);
      if (!(this.pr & P_SELLO)) this.primera(P_SELLO, T.sello(n));
    }
  }

  /** El foso y la campana junto a la boca principal (los pone la colonia sola cuando hacen falta). */
  private objetos(): void {
    const sim = this.sim;
    const vi = vistaOf(sim);
    const def = defensaOf(sim);
    if (!vi || !def) return;
    const amenaza = def.amenaza() !== null || this.fieraCerca();
    let boca = -2;
    const bocaP = () => (boca === -2 ? (boca = def.bocaPrincipal()) : boca);
    if (this.sabe("trampa_foso") && amenaza && !vi.objeto(OBJ_FOSO) && bocaP() >= 0) {
      const o = vi.ponerCerca(OBJ_FOSO, 2, 4, false, boca);
      if (o) {
        vi.usar("trampa_foso", -1, o.pos);
        sim.say(T.foso);
      }
    }
    const cr = this.cr;
    if (this.sabe("campana_hueso") && cr && (cr.materia.get("hueso_suena") ?? 0) > 0 && !vi.objeto(OBJ_CAMPANA) && bocaP() >= 0) {
      const o = vi.ponerCerca(OBJ_CAMPANA, 1, 3, false, boca);
      if (o) {
        cr.tomar("hueso_suena", 1);
        sim.say(T.campana);
      }
    }
    const c = vi.objeto(OBJ_CAMPANA);
    if (c) vi.ponerN(c, amenaza ? 1 : 0);
  }

  /** ¿Hay un rastro fresco (de los últimos días) de una fiera que hiere? */
  private fieraCerca(): boolean {
    const ff = this.ff;
    if (!ff) return false;
    const d = ff.rastros.d, t0 = this.sim.tick - RASTRO_FRESCO_DIAS * DAY;
    for (let r = 0; r < d.length; r += 4) if (d[r + 3] >= t0 && CRIATURA[d[r + 2]]?.hiere) return true;
    return false;
  }

  /** Rastreo: el rastro de fiera más nuevo del último día, leído por quien sabe rastrear (el más cerca). */
  private leerRastros(): void {
    const ff = this.ff;
    if (!ff) return;
    const sim = this.sim;
    const d = ff.rastros.d, t0 = sim.tick - DAY;
    let best = -1;
    for (let r = 0; r < d.length; r += 4) if (d[r + 3] > t0 && CRIATURA[d[r + 2]]?.hiere && (best < 0 || d[r + 3] > d[best + 3])) best = r;
    if (best < 0) return;
    const pos = d[best], sp = d[best + 2];
    const a = this.quienSabe("rastreo", pos);
    if (a < 0) return;
    sim.say(T.rastro(this.nombre(sim.agents.nameId[a]), SPECIES[sp].name));
    vistaOf(sim)?.usar("rastreo", a, pos);
  }

  /** El que sabe `id` más cerca de la casilla (−1 si nadie). */
  private quienSabe(id: string, pos: number): number {
    const sim = this.sim;
    const ag = sim.agents, m = sim.map, sab = sim.saber as { knows?(p: number, d: number): boolean } | null;
    const di = IDX_SABER.get(id);
    if (di === undefined) return -1;
    let best = -1, bd = Infinity;
    for (let k = 0; k < ag.count; k++) {
      if (ag.tier[k] !== Tier.Detailed || ag.activity[k] === Activity.Dead) continue;
      if (sab?.knows && !sab.knows(ag.nameId[k], di)) continue;
      const q = ag.pos[k];
      const dd = Math.max(Math.abs(m.xOf(q) - m.xOf(pos)), Math.abs(m.yOf(q) - m.yOf(pos))) + 64 * Math.abs(m.zOf(q) - m.zOf(pos));
      if (dd < bd) (bd = dd), (best = k);
    }
    return best;
  }

  private nombre(p: number): string {
    return (p >= 0 ? this.sim.names[p] : undefined)?.split(" ")[0] ?? "Alguien";
  }

  // ---------------------------------------------------------------- ganchos de los sucesos raros

  /** Lo que hoy muestra el estado, como gancho (casilla, persona y desde cuándo); lo que ya no está, se quita. */
  ganchosHoy(): Map<GanchoCriatura, { p: number; l: number; t: number | null }> {
    const sim = this.sim;
    const out = new Map<GanchoCriatura, { p: number; l: number; t: number | null }>();
    const ff = this.ff;
    const m = sim.map, P = m.w * m.h;
    if (ff) {
      const v = ff.velos;
      for (let r = 0; r < v.length; r += 3)
        if (v[r + 1] === 0 && v[r] >= P) {
          out.set("cr_velo", { p: -1, l: v[r], t: v[r + 2] });
          break;
        }
      const k = ff.paso[5];
      const f = stoneAgeOf(sim)?.fauna;
      if (k >= 0 && f && k < f.cap) out.set("cr_rezagado", { p: -1, l: f.pos[k], t: null });
      if (ff.toco[0] >= 0) out.set("cr_tocon", { p: -1, l: ff.toco[0], t: ff.toco[1] });
    }
    const cr = this.cr;
    if (cr?.activa) {
      const c = cr.criados.find((c) => c.sp === SP_GARRON && !c.arisco);
      if (c) out.set("cr_cachorro", { p: c.dueno, l: c.casa, t: c.desde });
    }
    const camp = vistaOf(sim)?.objeto(OBJ_CAMPANA);
    if (camp) out.set("cr_campana", { p: -1, l: camp.pos, t: camp.d });
    return out;
  }

  private ganchos(): void {
    const rz = rarezasOf(this.sim);
    if (!rz) return;
    const hoy = this.ganchosHoy();
    const g = rz.st.ganchos;
    const nuestros = GANCHOS_CRIATURA as readonly string[];
    // Quitar lo que ya no está; poner al día la casilla de lo que sigue.
    if (g.some((x) => nuestros.includes(x.k) && !hoy.has(x.k as GanchoCriatura))) rz.st.ganchos = g.filter((x) => !nuestros.includes(x.k) || hoy.has(x.k as GanchoCriatura));
    for (const [k, v] of hoy) {
      const ya = rz.st.ganchos.find((x) => x.k === k);
      if (ya) {
        if (ya.l !== v.l) ya.l = v.l;
        if (ya.p !== v.p) ya.p = v.p;
      } else rz.st.ganchos.push({ k, p: v.p, l: v.l, t: v.t === null ? this.sim.tick : Math.min(v.t, this.sim.tick) });
    }
  }

  // ---------------------------------------------------------------- el choque (fase 9)

  /** Los modificadores de las criaturas para un lado del choque: solo cuando la colonia defiende su casa. */
  lance(e: ChoqueEntrada, bando: 0 | 1): Modificador[] {
    if (e.defiende !== 0) return [];
    const sim = this.sim;
    const vi = vistaOf(sim);
    const out: Modificador[] = [];
    if (bando === 1) {
      const foso = vi?.objeto(OBJ_FOSO);
      if (foso && this.sabe("trampa_foso")) {
        out.push({ bando: 1, fuerzaPct: FOSO_FUERZA, aguante: FOSO_AGUANTE, golpes: [], causa: T.causaFoso });
        if (this.fosoTick !== sim.tick) {
          this.fosoTick = sim.tick;
          vi!.ponerN(foso, Math.min(9, foso.n + 1));
        }
      }
      return out;
    }
    if (vi?.objeto(OBJ_CAMPANA) && this.sabe("campana_hueso")) out.push({ bando: 0, fuerzaPct: 0, aguante: CAMPANA_AGUANTE, golpes: [], causa: T.causaCampana });
    if (e.lugar.noche) {
      const b = this.brasillaEnBoca();
      if (b) out.push({ bando: 0, fuerzaPct: BRASILLA_FUERZA, aguante: 0, golpes: [], causa: T.causaBrasilla(b) });
    }
    return out;
  }

  /** El nombre de una brasilla criada que vive cerca de la boca principal (null si no hay). */
  brasillaEnBoca(): string | null {
    const cr = this.cr;
    const def = defensaOf(this.sim);
    if (!cr?.activa || !def) return null;
    const bs = cr.criados.filter((c) => c.sp === SP_BRASILLA && !c.arisco && c.casa >= 0);
    if (!bs.length) return null;
    const boca = def.bocaPrincipal();
    if (boca < 0) return null;
    const m = this.sim.map;
    for (const c of bs)
      if (m.zOf(c.casa) <= 1 && Math.max(Math.abs(m.xOf(c.casa) - m.xOf(boca)), Math.abs(m.yOf(c.casa) - m.yOf(boca))) <= BRASILLA_R) return c.nombre || SPECIES[SP_BRASILLA].name;
    return null;
  }

  // ---------------------------------------------------------------- lo que leen vista.ts y los sucesos raros

  conserva(raw: number, nv: number): number {
    const s = Math.min(this.selladas, nv);
    if (s <= 0 || !this.sabe("cera_sello")) return 0;
    return raw <= 0 ? CONSERVA_SELLO : Math.floor((CONSERVA_SELLO * Math.min(raw, s * VASIJA_CAP)) / raw);
  }

  tarjeta(o: Objeto): { titulo: string; texto: string } | null {
    if (o.t === OBJ_FOSO) return { titulo: T.tarjetaFoso.titulo, texto: T.tarjetaFoso.texto(o.n, this.sabe("trampa_foso")) };
    if (o.t === OBJ_CAMPANA) return { titulo: T.tarjetaCampana.titulo, texto: T.tarjetaCampana.texto(o.n === 1) };
    return null;
  }

  /** ¿Hay un foso a `r` casillas de `i`, en el mismo nivel? (para C4: una Grande que entra por la boca). */
  fosoCerca(i: number, r = 3): boolean {
    const o = vistaOf(this.sim)?.objeto(OBJ_FOSO);
    if (!o) return false;
    const m = this.sim.map;
    return m.zOf(o.pos) === m.zOf(i) && Math.max(Math.abs(m.xOf(o.pos) - m.xOf(i)), Math.abs(m.yOf(o.pos) - m.yOf(i))) <= r;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o: OficiosBlob = { f: OFICIOS_CRIATURAS_FORMAT, pe: this.pesas, se: this.selladas, pr: this.pr };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as OficiosBlob;
    if (o.f !== OFICIOS_CRIATURAS_FORMAT) return; // otro formato: empieza de cero
    const ok = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
    if (!ok(o.pe) || !ok(o.se) || !ok(o.pr)) throw new Error("criaturas-oficios: bloque dañado");
    this.activar();
    this.pesas = o.pe ? 1 : 0;
    this.selladas = o.se;
    this.pr = o.pr;
  }
}

const modulos = new WeakMap<Sim, OficiosCriaturas>();

export function oficiosCriaturasOf(sim: Sim): OficiosCriaturas | undefined {
  return modulos.get(sim);
}

/**
 * Instala los oficios de las criaturas (al final de registerSystems, después de la crianza: encadena su `abatidaHook`).
 * Sin la crianza no hay materia que juntar (la caza, la seda y los oficios no hacen nada); lo demás corre igual.
 */
export function installOficiosCriaturas(sim: Sim): OficiosCriaturas | null {
  const blob = sim.restoreBlobs?.[OFICIOS_CRIATURAS_BLOB];
  if (blob) delete sim.restoreBlobs![OFICIOS_CRIATURAS_BLOB];
  const sys = stoneAgeSystemOf(sim);
  if (!sys) return null;
  const oc = new OficiosCriaturas(sim);
  if (blob) oc.restore(blob);
  modulos.set(sim, oc);
  const prev = sys.abatidaHook;
  sys.abatidaHook = (k, sp, a) => {
    prev?.(k, sp, a);
    oc.abatida(k, sp, a);
  };
  const ff = faunaFantasticaOf(sim);
  if (ff) ff.avisoExtraHook = () => (sim.saber?.unlocked("rastreo") === true ? 1 : 0);
  const vi = vistaOf(sim);
  if (vi) {
    vi.conservaExtraHook = (raw, nv) => oc.conserva(raw, nv);
    vi.vasijasTarjetaHook = () => (oc.selladas > 0 && sim.saber?.unlocked("cera_sello") === true ? T.vasijas(oc.selladas) : null);
    // Encadenado (salas equipadas, 2026-12-25): antes pisaba las tarjetas de los demás módulos.
    const prevT = vi.tarjetaExtraHook;
    vi.tarjetaExtraHook = (o) => oc.tarjeta(o) ?? prevT?.(o) ?? null;
  }
  const rz = rarezasOf(sim);
  if (rz) {
    const prevM = rz.materiaHook;
    rz.materiaHook = (mat, n) => {
      prevM?.(mat, n);
      const cr = crianzaOf(sim);
      if (!cr || !IDS_CRIATURA.has(mat) || n <= 0) return;
      cr.activar();
      cr.sumar(mat, n);
    };
  }
  registrarCriaturasChoque(sim, { lance: (e, b) => oc.lance(e, b) });
  sim.addSystem({ name: "criaturas-oficios", period: TICKS_PER_DAY, offset: DIA_OFFSET, run: () => oc.dia() });
  return oc;
}

/** Para las pruebas: las especies cuya caza deja materia de criatura (la cera del tamborilero, por ejemplo). */
export const DEJA_MATERIA: readonly number[] = CRIATURA.map((c, sp) => (c && c.deja.some((d) => IDS_CRIATURA.has(d.mat)) ? sp : -1)).filter((sp) => sp >= 0);
export { SP_TAMBORILERO };
