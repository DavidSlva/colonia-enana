/**
 * Historia previa en la partida (fase 8a). Lo que pasó antes (gen.ts) y lo que la colonia SABE de eso.
 *
 *   installHistoria(sim)   lo llama registerSystems después de la crónica, el mundo y el comercio. Sin mundo no hace nada.
 *   historiaOf(sim)        el módulo; `h` es la HistoriaPrevia (contrato en api.ts) que leen las otras partes de la fase 8.
 *   historiaVista(sim)     la página "Lo que pasó antes" y las ruinas sabidas para el mapa del mundo.
 *
 * Partida nueva (tick 0, sin bloque): se simula el pasado del mundo y deja lo suyo en lo que ya existe:
 *   - la crónica abre con "lo de antes" (hecho `antes:origen`): quiénes fueron los antepasados y cómo se acabaron;
 *   - cada clan vivo con rencor contra el propio pueblo lo pasa a la colonia como agravio viejo (comercio, 7c);
 *   - se saben lo del propio pueblo, las ruinas a la vista (a 5 celdas o menos) y nada más.
 * Después, se descubre jugando: cada visita de un clan cuenta una o dos cosas de su pasado (hecho `antes:cuentan`), con
 * las ruinas que nombra, que pasan a verse en el mapa del mundo.
 * Partida vieja (sin bloque y tick > 0): se genera el pasado igual (es de la semilla del mundo) sin efectos de inicio.
 *
 * Bloques: "historia" (la historia entera, JSON compacto; cambia una vez) y "historia-sabe" (lo sabido; cambia con
 * cada visita), así el autoguardado por partes no reescribe la historia. Azar del juego: solo sim.stream("historia").
 * Sistema "historia" (cada día, tick % 1200 = 1201 - 611): las visitas nuevas cuentan.
 */
import type { Sim } from "../sim";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY } from "../calendar";
import { worldOf, type World, type WorldModule } from "../world";
import { comercioOf } from "../comercio";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { ANTES, CAUSA_TEXTO, RESTO_TEXTO, TIPO_SITIO, caidaFrase } from "../../content/historia";
import { generarHistoria } from "./gen";
import { lineaBestia, tumboFrase } from "../criaturas/grandes-gen";
import { sumarRelatoAntepasados } from "./antepasados";
import { recuerdanDe } from "./figuras";
import {
  HISTORIA_BLOB,
  rencoresContraPropio,
  puebloPropio,
  type HistoriaPrevia,
  type HistoriaVista,
  type Largo,
  type SitioPrevio,
  type SucesoPrevio,
} from "./api";

export * from "./api";
export { generarHistoria, LARGOS } from "./gen";
export { conRuinas, ruinasOf, parseRuinasBlob, RUINAS_BLOB, type RuinasModule } from "./ruinas";
import { installRuinas, ruinasOf } from "./ruinas";
export { linajeDe, recuerdanDe, antepasadosDeFundadores, hechoDe } from "./figuras";
export { textoAntepasados } from "./antepasados";
export { legadoDe, sumarLegado, sumarLegadoAnios } from "./legado";
export { caidaDe, comoCayo, cadenaDe, sumarCaidas, leerCaida, caidasOf, seguirTrasCaida, CAIDAS_BLOB, ANIOS_DESPUES, MAX_CAIDAS_MUNDO, type Caida, type Eslabon, type CaidasModule } from "./caida";
import { installCaidas, caidasOf, leerCaida, sumarCaidas, claveCaidas, type Caida } from "./caida";
export { resumenAntes } from "./resumen";
export { generarDioses, diosesDe, diosDeSitio, diosDePueblo, herederos, lineaDios, lineaHechoDios, huellaDioses } from "./dioses";
import { generarDioses, diosDeSitio, diosesVista } from "./dioses";
import { DIOSES_ANTES } from "../../content/historia-dioses";

export const HISTORIA_SABE_BLOB = "historia-sabe";
const CAIDAS_BLOB_ = "caidas";
const HISTORIA_FORMAT = 1;
const SABE_FORMAT = 1;
/** Ruinas que se ven desde la colonia al llegar. */
export const RUINAS_A_LA_VISTA = 5;
/** Cosas que cuenta una visita. */
const CUENTA_VISITA = 2;

const saberNombre = (id: string) => DESCUBRIMIENTOS.find((d) => d.id === id)?.name ?? id;

/** Caché del último pasado generado (un mundo pide el mismo al crear, al cargar y en cada ciudad). */
let ultima: { seed: number; w: number; h: number; largo: Largo; hist: HistoriaPrevia } | null = null;
/**
 * La colonia que cae (caida.ts): las caídas de un mundo que la pantalla guardó y mandó con la elección del lugar. Las suma
 * `historiaDe` a la historia de ese mundo (la partida nueva las tiene; luego viajan en su bloque "historia"). Sin ellas,
 * el pasado de siempre.
 */
let caidasPend: { seed: number; lista: Caida[] } | null = null;
let ultimaSuma: { base: HistoriaPrevia; clave: string; hist: HistoriaPrevia } | null = null;
export function prepararCaidas(seed: number, lista: readonly unknown[] | undefined): number {
  const cs = (lista ?? []).map(leerCaida).filter((c): c is Caida => !!c && c.mundo >>> 0 === seed >>> 0);
  caidasPend = cs.length ? { seed: seed >>> 0, lista: cs } : null;
  return cs.length;
}
/** ¿Hay caídas preparadas para el mundo `seed`? (sin ellas no hace falta generar el pasado para el mapa de elegir lugar). */
export const hayCaidas = (seed: number) => !!caidasPend && caidasPend.seed === seed >>> 0;
export function historiaDe(world: World, largo: Largo = "media"): HistoriaPrevia {
  let base: HistoriaPrevia;
  if (ultima && ultima.seed === world.seed && ultima.w === world.w && ultima.h === world.h && ultima.largo === largo) base = ultima.hist;
  else {
    base = generarHistoria(world, largo);
    ultima = { seed: world.seed, w: world.w, h: world.h, largo, hist: base };
  }
  if (!caidasPend || caidasPend.seed !== world.seed >>> 0) return base;
  const clave = claveCaidas(caidasPend.lista);
  if (ultimaSuma && ultimaSuma.base === base && ultimaSuma.clave === clave) return ultimaSuma.hist;
  const hist = sumarCaidas(base, caidasPend.lista);
  ultimaSuma = { base, clave, hist };
  return hist;
}

export class HistoriaModule {
  /** Sucesos y lugares que la colonia sabe (1). */
  readonly sabe: Uint8Array;
  readonly sabeSitio: Uint8Array;
  /** Tick de la última visita que ya contó. */
  visto = -1;
  version = 0;

  constructor(
    readonly sim: Sim,
    readonly h: HistoriaPrevia,
    readonly mundo: WorldModule,
  ) {
    this.sabe = new Uint8Array(h.sucesos.length);
    this.sabeSitio = new Uint8Array(h.sitios.length);
  }

  /** Lo que se sabe al llegar: lo del propio pueblo y las ruinas a la vista. */
  inicial(): void {
    const propio = puebloPropio(this.h);
    if (propio) {
      const suyos = this.h.sucesos.filter((s) => (s.a === propio.id || s.b === propio.id) && s.i >= 2);
      for (const s of suyos.slice(-6)) this.saber(s);
      for (const s of this.h.sitios) if (s.pueblo === propio.id && s.cae !== null) this.sabeSitio[s.id] = 1;
    }
    for (const s of this.h.sitios)
      if (s.cae !== null && Math.max(Math.abs(s.x - this.mundo.x), Math.abs(s.y - this.mundo.y)) <= RUINAS_A_LA_VISTA) this.sabeSitio[s.id] = 1;
    this.visto = this.sim.tick;
  }

  private saber(s: SucesoPrevio): void {
    this.sabe[s.id] = 1;
    if (s.s >= 0) this.sabeSitio[s.s] = 1;
    this.version++;
  }

  /** Partida nueva: el pasado deja su huella en la crónica, la tradición y el comercio. */
  alEmpezar(): void {
    const sim = this.sim;
    const h = this.h;
    const propio = puebloPropio(h);
    if (propio && propio.cae !== null) {
      const ultimo = h.sitios.filter((s) => s.pueblo === propio.id).sort((a, b) => (b.cae ?? 0) - (a.cae ?? 0) || b.id - a.id)[0];
      const x = ANTES.cronicaOrigen(propio.nombre, -propio.cae, CAUSA_TEXTO[propio.causa ?? "abandono"], ultimo ? `${ultimo.nombre} («${ultimo.glosa}»)` : null);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "antes:origen", x });
      // Fase 8d: el relato de los antepasados en la tradición oral, con su propio flujo de azar (antepasados.ts).
      sumarRelatoAntepasados(sim, h);
    }
    // Rencores contra los antepasados: el clan los guarda contra nosotros.
    const com = comercioOf(sim);
    if (com) {
      for (const { clan, r } of rencoresContraPropio(h)) {
        if (r.peso < 10 || this.mundo.gone[clan]) continue;
        const s = h.sucesos[r.suceso];
        const lo = r.causa === "robo" ? "lo que se llevaron" : r.causa === "deuda" ? "una deuda sin pagar" : "la guerra";
        com.agraviar(clan, "viejo", `${lo} (hace ${-r.anio} años)`);
        const l = com.agr[clan];
        if (l.length) l[l.length - 1].p = Math.max(8, Math.min(30, Math.round(r.peso / 3)));
        if (s) this.saber(s);
      }
    }
  }

  /** Cada día: las visitas nuevas cuentan lo que saben del pasado de su pueblo. */
  run(): void {
    const vs = this.mundo.visitors.filter((v) => v.a > this.visto);
    if (!vs.length) return;
    for (const v of vs) this.visto = Math.max(this.visto, v.a);
    const r = this.sim.stream("historia");
    for (const v of vs) {
      const p = this.h.pueblos.find((q) => q.clan === v.c);
      if (!p) continue;
      // Su pueblo y sus antepasados (padres), y sus vecinos de pelea: lo que se cuenta en su casa.
      const suyos = new Set<number>([p.id]);
      for (let q = p.padre; q >= 0 && !suyos.has(q); q = this.h.pueblos[q].padre) suyos.add(q);
      const cand = this.h.sucesos.filter((s) => !this.sabe[s.id] && s.i >= 2 && (suyos.has(s.a) || suyos.has(s.b)));
      cand.sort((a, b) => b.i - a.i || b.anio - a.anio || a.id - b.id);
      for (let k = 0; k < CUENTA_VISITA && cand.length; k++) {
        const s = cand.splice(r.int(Math.min(3, cand.length)), 1)[0];
        this.saber(s);
        this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, s: "antes:cuentan", x: ANTES.cuentan(this.mundo.world.clans[v.c].name, lineaSuceso(this.h, s)) });
      }
    }
  }

  /** Cuántas cosas del pasado faltan por saber (sucesos notables y ruinas). */
  faltan(): { sabidos: number; total: number } {
    let sabidos = 0;
    let total = 0;
    for (const s of this.h.sucesos) if (s.i >= 2) (total++, (sabidos += this.sabe[s.id]));
    for (const s of this.h.sitios) if (s.cae !== null) (total++, (sabidos += this.sabeSitio[s.id]));
    return { sabidos, total };
  }

  serializeSabe(): ArrayBuffer {
    const idx = (a: Uint8Array) => {
      const o: number[] = [];
      for (let i = 0; i < a.length; i++) if (a[i]) o.push(i);
      return o;
    };
    return new TextEncoder().encode(JSON.stringify({ f: SABE_FORMAT, s: idx(this.sabe), r: idx(this.sabeSitio), u: this.visto })).buffer as ArrayBuffer;
  }

  restoreSabe(d: { s: number[]; r: number[]; u: number }): void {
    for (const i of d.s) if (i < this.sabe.length) this.sabe[i] = 1;
    for (const i of d.r) if (i < this.sabeSitio.length) this.sabeSitio[i] = 1;
    this.visto = d.u;
  }
}

// --- Guardado ---

/** Orden fijo de las claves de un suceso guardado (para que guardar lo cargado dé los mismos bytes). */
const CLAVES_SUCESO = ["anio", "k", "a", "b", "f", "s", "art", "saber", "causa", "por", "x", "y", "i", "g"] as const; // "g": 8e, historia v2

/** La historia entera, compacta: los -1 de los sucesos no se escriben. */
export function encodeHistoria(h: HistoriaPrevia): ArrayBuffer {
  const sucesos = h.sucesos.map((s) => {
    const o: Record<string, unknown> = {};
    for (const k of CLAVES_SUCESO) {
      const v = s[k];
      if (v === undefined || (v === -1 && (k === "b" || k === "f" || k === "s" || k === "art"))) continue;
      o[k] = v;
    }
    return o;
  });
  return new TextEncoder().encode(JSON.stringify({ f: HISTORIA_FORMAT, h: { ...h, sucesos } })).buffer as ArrayBuffer;
}

/** Lee el bloque "historia" (lanza Error si está dañado). */
export function parseHistoriaBlob(buf: ArrayBuffer): HistoriaPrevia {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as { f: number; h: HistoriaPrevia };
  if (d.f !== HISTORIA_FORMAT) throw new Error(`historia: formato ${d.f}`);
  const h = d.h;
  const int = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  if (!h || !int(h.v) || !int(h.seed) || !int(h.anios) || ![h.pueblos, h.sitios, h.figuras, h.artefactos, h.sucesos, h.rencores, h.perdido].every(Array.isArray))
    throw new Error("historia: dañada");
  h.sucesos = h.sucesos.map((s, id) => ({ ...({ b: -1, f: -1, s: -1, art: -1 } as const), ...(s as Partial<SucesoPrevio>), id }) as SucesoPrevio);
  if (h.sucesos.some((s) => !int(s.anio) || !int(s.a) || s.a >= h.pueblos.length || s.s >= h.sitios.length)) throw new Error("historia: sucesos dañados");
  return h;
}

export function parseSabeBlob(buf: ArrayBuffer): { s: number[]; r: number[]; u: number } {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as { f: number; s: number[]; r: number[]; u: number };
  if (d.f !== SABE_FORMAT || !Array.isArray(d.s) || !Array.isArray(d.r) || typeof d.u !== "number") throw new Error("historia-sabe: dañado");
  return d;
}

const modules = new WeakMap<Sim, HistoriaModule>();

export function historiaOf(sim: Sim): HistoriaModule | undefined {
  return modules.get(sim);
}

/** Instala la historia previa (después del mundo, el comercio, la tradición y la crónica). Sin mundo, nada. */
export function installHistoria(sim: Sim, largo: Largo = "media"): HistoriaModule | null {
  const mundo = worldOf(sim);
  const blob = sim.restoreBlobs?.[HISTORIA_BLOB];
  const sabe = sim.restoreBlobs?.[HISTORIA_SABE_BLOB];
  if (blob) delete sim.restoreBlobs![HISTORIA_BLOB];
  if (sabe) delete sim.restoreBlobs![HISTORIA_SABE_BLOB];
  if (!mundo) {
    if (sim.restoreBlobs?.[CAIDAS_BLOB_]) delete sim.restoreBlobs[CAIDAS_BLOB_];
    return null;
  }
  // Fase 8d: el largo elegido en la pantalla de elegir lugar viaja en el lugar (SiteParams.historiaLargo).
  const h = blob ? parseHistoriaBlob(blob) : historiaDe(mundo.world, sim.site.historiaLargo ?? largo);
  // MD6: el bloque guarda la historia como vino (una v1 o v2 guardada no cambia sus bytes); sus dioses salen de la semilla.
  const enc = encodeHistoria(h);
  if (!h.dioses) h.dioses = generarDioses(mundo.world, h);
  const mod = new HistoriaModule(sim, h, mundo);
  if (sabe) mod.restoreSabe(parseSabeBlob(sabe));
  else {
    mod.inicial();
    if (!blob && sim.tick === 0) mod.alEmpezar();
  }
  modules.set(sim, mod);
  sim.saveHooks.set(HISTORIA_BLOB, () => enc.slice(0));
  sim.saveHooks.set(HISTORIA_SABE_BLOB, () => mod.serializeSabe());
  sim.addSystem({ name: "historia", period: TICKS_PER_DAY, offset: TICKS_PER_DAY - 611, run: () => mod.run() });
  // Fase 8b: las ruinas del mapa local, sus hallazgos y lo que trae el río (bloque "ruinas").
  installRuinas(sim, mod);
  // La colonia que cae: las ciudades que cayeron en esta partida y los que se fueron (bloque "caidas", solo si hay).
  installCaidas(sim);
  return mod;
}

// --- Textos y vista ---

/** Por qué cayó una ruina, en palabras; si fue una Grande (historia v2), con su nombre. */
export function causaDeRuina(h: HistoriaPrevia, s: SitioPrevio): string {
  if (s.caida) return s.caida.frase;
  if (s.causa === "bestia") {
    const e = h.sucesos.find((x) => x.k === "cae" && x.s === s.id);
    if (e) return tumboFrase(h, e);
  }
  return caidaFrase(s.causa ?? "abandono", s.por >= 0 ? (h.pueblos[s.por]?.nombre ?? null) : null);
}

/** Un suceso en una línea ("Hace 312 años: Cae Kud Gunuchi, de los Rirubes: lo vació una peste."). */
export function lineaSuceso(h: HistoriaPrevia, s: SucesoPrevio): string {
  const P = (i: number) => h.pueblos[i]?.nombre ?? "otros";
  const sitio = (i: number) => (h.sitios[i] ? `${h.sitios[i].nombre} («${h.sitios[i].glosa}»)` : "un lugar");
  const fig = (i: number) => {
    const f = h.figuras[i];
    return f ? `${f.nombre}${f.epiteto ? `, ${f.epiteto}` : ""}` : "";
  };
  const art = (i: number) => {
    const a = h.artefactos[i];
    return a ? `${a.nombre} («${a.glosa}»)` : "algo suyo";
  };
  let t: string;
  switch (s.k) {
    case "nace": t = ANTES.nace(P(s.a)); break;
    case "separa": t = ANTES.separa(P(s.a), P(s.b), h.sitios.find((q) => q.pueblo === s.a)?.nombre ?? "tierras nuevas"); break;
    case "funda": t = ANTES.funda(P(s.a), sitio(s.s), TIPO_SITIO[h.sitios[s.s]?.tipo ?? "aldea"]); break;
    case "guerra": t = ANTES.guerra(P(s.a), P(s.b), s.por); break;
    case "batalla": t = ANTES.batalla(P(s.a), P(s.b), s.f >= 0 ? fig(s.f) : null); break;
    case "paz": t = ANTES.paz(P(s.a), P(s.b)); break;
    case "cae": t = ANTES.cae(sitio(s.s), P(s.a), s.causa === "bestia" ? tumboFrase(h, s) : caidaFrase(s.causa ?? "abandono", s.b >= 0 ? P(s.b) : null)); break;
    case "descubre": t = ANTES.descubre(P(s.a), fig(s.f) || "Alguien", saberNombre(s.saber ?? "")); break;
    case "olvida": t = ANTES.olvida(P(s.a), saberNombre(s.saber ?? "")); break;
    case "obra": t = ANTES.obra(fig(s.f), P(s.a), art(s.art), `${h.artefactos[s.art]?.forma ?? "una pieza"} de ${h.artefactos[s.art]?.material ?? "piedra"}`); break;
    case "roba": t = ANTES.roba(P(s.a), art(s.art), P(s.b)); break;
    case "deuda": t = ANTES.deuda(P(s.a), P(s.b), art(s.art)); break;
    case "jefe": t = ANTES.jefe(fig(s.f), P(s.a)); break;
    case "extingue": t = ANTES.extingue(P(s.a), CAUSA_TEXTO[s.causa ?? "abandono"]); break;
    // 8e (criaturas, C0): solo en historias v2; C3 pone los textos propios con el nombre de la bestia.
    case "bestia_llega": case "bestia_mata": case "bestia_herida": case "bestia_duerme": case "bestia_muere":
      t = lineaBestia(h, s) ?? ANTES.bestia(s.k, P(s.a), fig(s.f)); break;
  }
  return `Hace ${-s.anio} años: ${t}`;
}

/** Vista de lo sabido (para la pantalla: mapa del mundo y página "Lo que pasó antes"). */
export function historiaVista(sim: Sim): HistoriaVista | null {
  const mod = modules.get(sim);
  if (!mod) return null;
  const h = mod.h;
  const sabidos = h.sucesos.filter((s) => mod.sabe[s.id]);
  const pueblosSabidos = new Set<number>();
  for (const s of sabidos) {
    pueblosSabidos.add(s.a);
    if (s.b >= 0) pueblosSabidos.add(s.b);
  }
  for (const s of h.sitios) if (mod.sabeSitio[s.id]) pueblosSabidos.add(s.pueblo);
  const P = (i: number) => h.pueblos[i]?.nombre ?? "otros";
  const ruinas = h.sitios
    .filter((s) => s.cae !== null && mod.sabeSitio[s.id])
    .map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      nombre: s.nombre,
      glosa: s.glosa,
      linea: `${TIPO_SITIO[s.tipo][0].toUpperCase()}${TIPO_SITIO[s.tipo].slice(1)} de los ${P(s.pueblo)}; hace ${-(s.cae ?? 0)} años ${causaDeRuina(h, s)}.`,
      propio: h.pueblos[s.pueblo]?.propio ?? false,
      restos: s.restos.map((r) => RESTO_TEXTO[r]).join(", "),
      saber: s.saber.map(saberNombre),
      estudio: ruinasOf(sim)?.estudioDe(s.id) ?? -1,
      ...((d) => (d ? { dios: DIOSES_ANTES.ruina(d.nombre, d.epiteto, !d.vive) } : {}))(diosDeSitio(h, s.id)),
    }));
  // Por siglos, de lo más viejo a lo más nuevo.
  const siglos: HistoriaVista["siglos"] = [];
  for (const s of sabidos) {
    const titulo = ANTES.siglo(-s.anio);
    let g = siglos[siglos.length - 1];
    if (!g || g.titulo !== titulo) siglos.push((g = { titulo, lineas: [] }));
    g.lineas.push(lineaSuceso(h, s));
  }
  const pueblos = h.pueblos
    .filter((p) => pueblosSabidos.has(p.id))
    .map((p) => ({
      nombre: p.nombre,
      glosa: p.glosa,
      propio: p.propio,
      linea: p.cae === null ? ANTES.vive(p.nombre) : `${p.propio ? `${ANTES.propio} ` : ""}${ANTES.cayo(-p.cae, CAUSA_TEXTO[p.causa ?? "abandono"])}`,
    }));
  const rencores = h.rencores
    .filter((r) => r.suceso >= 0 && mod.sabe[r.suceso])
    .map((r) => ANTES.rencor(P(r.de), P(r.contra), r.causa, -r.anio));
  const perdido = h.perdido
    .filter((x) => pueblosSabidos.has(x.pueblo) && (x.sitio < 0 || mod.sabeSitio[x.sitio]))
    .map((x) => ANTES.perdido(saberNombre(x.saber), P(x.pueblo), x.sitio >= 0 ? h.sitios[x.sitio].nombre : null));
  const figs = new Set<number>();
  for (const s of sabidos) if (s.f >= 0 && h.figuras[s.f].epiteto) figs.add(s.f);
  const figuras = [...figs].slice(-8).map((i) => {
    const f = h.figuras[i];
    return ANTES.figura(f.nombre, f.epiteto, P(f.pueblo), ANTES.papel[f.papel]);
  });
  const { sabidos: n, total } = mod.faltan();
  const hallado = ruinasOf(sim)?.halladoLineas() ?? [];
  // Fase 8d (V8D-2): lo que recuerdan los clanes de los que ya se sabe algo.
  const recuerdan: Record<number, string[]> = {};
  for (const p of h.pueblos) if (p.clan >= 0 && pueblosSabidos.has(p.id)) recuerdan[p.clan] = recuerdanDe(h, p.clan);
  // MD6: los dioses de los pueblos que se conocen.
  const dioses = diosesVista(h, pueblosSabidos);
  // La colonia que cae: las ciudades que cayeron en esta partida, en el mapa del mundo.
  for (const r of caidasOf(sim)?.ruinasVista() ?? []) ruinas.push({ ...r, estudio: -1 });
  return { anios: h.anios, ruinas, siglos, pueblos, rencores, perdido, figuras, faltan: total - n, sabidos: n, total, hallado, recuerdan, ...(dioses.length ? { dioses } : {}) };
}
