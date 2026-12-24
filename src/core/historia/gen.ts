/**
 * Historia previa (fase 8a): la simulación de los siglos antes de la colonia, a baja resolución.
 *
 * Un "juego de estrategia sin jugadores" sobre el mapa del mundo ya generado (no lo cambia: el mundo sale igual de su
 * semilla y WORLD_GEN_VERSION no sube). Año por año, cada pueblo:
 *   - crece en cada uno de sus lugares hasta lo que da la tierra (vida de la celda, río);
 *   - funda lugares nuevos cerca cuando se llena (aldea, mina en roca dura, santuario de vez en cuando);
 *   - descubre saberes del Asentamiento (content/saber.ts, respetando `requires`), con quien los tuvo;
 *   - hace artefactos con lo que sabe (vasija, hacha pulida, tablilla, manto…), con autor;
 *   - presta y queda la deuda en una tablilla;
 *   - va a la guerra con un vecino por rencor, codicia o porque vive de pelear: batallas, lugares tomados, botín;
 *   - pierde lugares por hambre, peste, crecida, derrumbe, frío o abandono, según su celda;
 *   - y se acaba si pierde todos: lo que solo él sabía se pierde y queda en sus ruinas.
 * Los pueblos que siguen vivos son los clanes del mundo: cada uno tiene su lugar fijo (la celda del clan), nace como
 * cuna de su familia de lenguas o se separa de un pariente, y su cuna no cae nunca (puede perder lo demás). Los
 * pueblos que ya no están (cultura 200 + k) y el propio pueblo (cultura 0, los antepasados de la colonia) se acaban
 * antes del año 0: de ellos quedan las ruinas, los artefactos y el saber perdido.
 *
 * Costo: ~15 pueblos × ≤ 8 lugares × ≤ 1000 años, sin objetos por año. Los nombres (lengua de cada pueblo) se ponen
 * al final, solo a lo que quedó. Medido en `historia.test.ts` (meta: < 1 s en el teléfono al crear el mundo).
 * Determinista: solo flujos Rng "historia:*" de la semilla del mundo. Decisión: docs/decisiones.md, "Fase 8".
 */
import { Rng } from "../rng";
import { Biome, Geology } from "../world/site";
import { Water, type World } from "../world/gen";
import { Lenguas } from "../idioma/lengua";
import { DESCUBRIMIENTOS, FUERA_DE_HISTORIA } from "../../content/saber";
import { FORMAS_ARTEFACTO, RESTO_DE_SABER } from "../../content/historia";
import { generarDioses } from "./dioses";
import { BestiasHistoria, EP_HIRIO, EP_MATO, nombrarBestias, type Viva } from "../criaturas/grandes-gen";
import {
  HISTORIA_GEN_VERSION,
  HISTORIA_GEN_VERSIONS,
  type ArtefactoPrevio,
  type CausaCaida,
  type FiguraPrevia,
  type HistoriaPrevia,
  type Largo,
  type PapelFigura,
  type PuebloPrevio,
  type RencorPrevio,
  type Resto,
  type SaberPerdidoPrevio,
  type SitioPrevio,
  type SucesoPrevio,
  type TipoSitio,
} from "./api";

/** Años según el largo (los de "media" son los de siempre). */
export const LARGOS: Readonly<Record<Largo, [number, number]>> = { corta: [200, 300], media: [400, 700], larga: [800, 1000] };

const MAX_SITIOS_PUEBLO = 7;
const MAX_SITIOS = 110;
/** Cultura de los pueblos que ya no están: 200 + k (lejos de los clanes, c.id + 1, y de los dialectos, 1000 +). */
export const CULTURA_ANTIGUA = 200;
/** Rencor que se gasta por año (de 100). */
const RENCOR_GASTO_SIGLO = 30;

const SABER_BASE = DESCUBRIMIENTOS.filter((d) => d.era === "piedra_viva").map((d) => d.id);
const SABER_ASENT = DESCUBRIMIENTOS.filter((d) => d.era === "asentamiento" && !FUERA_DE_HISTORIA.has(d.id)); // (los nuevos, fuera: lo que sale de una semilla no cambia)

interface Sit {
  pueblo: number;
  x: number;
  y: number;
  tipo: TipoSitio;
  funda: number;
  cae: number | null;
  causa?: CausaCaida;
  por: number;
  pop: number;
  cap: number;
  pico: number;
  cuna: boolean;
  arts: number[];
  saber: string[];
  restos: Set<Resto>;
}

interface Pue {
  cultura: number;
  clan: number;
  propio: boolean;
  padre: number;
  nace: number;
  cae: number | null;
  causa?: CausaCaida;
  x: number;
  y: number;
  belicoso: boolean;
  saber: Set<string>;
  sitios: number[];
  pico: number;
  /** Pueblo con quien está en guerra (−1) y año en que termina. */
  guerra: number;
  guerraHasta: number;
  jefe: number;
  jefeHasta: number;
  /** Año en que este pueblo debe acabarse (los que no son clanes); null = nunca. */
  fin: number | null;
}

interface Fig {
  pueblo: number;
  papel: PapelFigura;
  nace: number;
  muere: number;
  padre: number;
  epiteto?: string;
}

interface Art {
  forma: string;
  material: string;
  autor: number;
  pueblo: number;
  anio: number;
  donde: ArtefactoPrevio["donde"];
  deuda?: { de: number; a: number };
}

/** Lo que más pesó en una edad de la historia. */
export type Tema = "auge" | "guerras" | "peste" | "frio" | "sequia";
const TEMAS: readonly Tema[] = ["auge", "guerras", "peste", "frio", "sequia"];

const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Simula la historia previa de un mundo. Pura y determinista: misma semilla del mundo (y largo), misma historia. */
export function generarHistoria(W: World, largo: Largo = "media", v = HISTORIA_GEN_VERSION): HistoriaPrevia {
  if (!HISTORIA_GEN_VERSIONS.includes(v)) throw new Error(`historia: generador ${v}, este usa el ${HISTORIA_GEN_VERSION}`);
  const seed = W.seed >>> 0;
  const r = new Rng(seed, "historia:sim");
  const [lo, hi] = LARGOS[largo];
  const anios = lo + r.int(hi - lo + 1);
  const t0 = -anios;
  const pueblos: Pue[] = [];
  const sitios: Sit[] = [];
  const figuras: Fig[] = [];
  const arts: Art[] = [];
  const sucesos: SucesoPrevio[] = [];
  const rencor = new Map<number, { peso: number; causa: RencorPrevio["causa"]; anio: number; suceso: number }>(); // clave de * 64 + contra
  const perdido: SaberPerdidoPrevio[] = [];
  const W_ = W.w;

  const land = (x: number, y: number) => x >= 0 && y >= 0 && x < W.w && y < W.h && W.water[y * W_ + x] !== Water.Mar && W.water[y * W_ + x] !== Water.Lago;
  const capDe = (x: number, y: number) => {
    const i = y * W_ + x;
    return 20 + (W.life[i] >> 1) + (W.river[i] >= 0 ? 25 : 0);
  };
  const ev = (anio: number, k: SucesoPrevio["k"], a: number, x: number, y: number, i: 1 | 2 | 3, o: Partial<SucesoPrevio> = {}): number => {
    sucesos.push({ id: sucesos.length, anio, k, a, b: -1, f: -1, s: -1, art: -1, x, y, i, ...o });
    return sucesos.length - 1;
  };
  const fig = (pueblo: number, papel: PapelFigura, anio: number, padre = -1): number => {
    const edad = 20 + r.int(30);
    figuras.push({ pueblo, papel, nace: anio - edad, muere: Math.min(-1, anio + 10 + r.int(50)), padre });
    return figuras.length - 1;
  };
  const addRencor = (de: number, contra: number, peso: number, causa: RencorPrevio["causa"], anio: number, suceso: number) => {
    if (de === contra) return;
    const k = de * 64 + contra;
    const e = rencor.get(k);
    if (e) {
      e.peso = Math.min(100, e.peso + peso);
      e.anio = anio;
      if (peso >= 20) {
        e.causa = causa;
        e.suceso = suceso;
      }
    } else rencor.set(k, { peso: Math.min(100, peso), causa, anio, suceso });
  };
  const rencorDe = (de: number, contra: number) => rencor.get(de * 64 + contra)?.peso ?? 0;
  const ocupada = (x: number, y: number, d: number) => sitios.some((s) => s.cae === null && cheb(s.x, s.y, x, y) < d);
  const nuevoSitio = (p: number, x: number, y: number, tipo: TipoSitio, anio: number, pop: number, cuna = false): number => {
    const s: Sit = { pueblo: p, x, y, tipo, funda: anio, cae: null, por: -1, pop, cap: capDe(x, y) + (tipo === "fortaleza" ? 20 : 0), pico: pop, cuna, arts: [], saber: [], restos: new Set() };
    sitios.push(s);
    pueblos[p].sitios.push(sitios.length - 1);
    return sitios.length - 1;
  };
  const nuevoPueblo = (o: Partial<Pue> & { cultura: number; x: number; y: number; nace: number }): number => {
    pueblos.push({
      clan: -1, propio: false, padre: -1, cae: null, belicoso: false, saber: new Set(SABER_BASE), sitios: [], pico: 0, guerra: -1, guerraHasta: 0, jefe: -1, jefeHasta: 0, fin: null,
      ...o,
    });
    return pueblos.length - 1;
  };
  const vivos = (p: Pue) => p.sitios.filter((s) => sitios[s].cae === null);
  const pobDe = (p: Pue) => vivos(p).reduce((a, s) => a + sitios[s].pop, 0);

  // --- Pueblos de partida -------------------------------------------------------------------
  // Cada familia de lenguas tiene una cuna: el clan de esa familia más cerca del centro de la familia. Esa cuna está
  // desde el principio; los demás clanes de la familia se separan después, del pariente vivo más cercano.
  const porFam = new Map<number, number[]>();
  for (const c of W.clans) porFam.set(c.lang, [...(porFam.get(c.lang) ?? []), c.id]);
  const deClan = new Map<number, number>();
  const separaciones: { clan: number; anio: number }[] = [];
  for (const [, ids] of [...porFam.entries()].sort((a, b) => a[0] - b[0])) {
    const mx = ids.reduce((a, i) => a + W.clans[i].x, 0) / ids.length;
    const my = ids.reduce((a, i) => a + W.clans[i].y, 0) / ids.length;
    const cuna = ids.slice().sort((a, b) => Math.hypot(W.clans[a].x - mx, W.clans[a].y - my) - Math.hypot(W.clans[b].x - mx, W.clans[b].y - my) || a - b)[0];
    const c = W.clans[cuna];
    const p = nuevoPueblo({ cultura: c.id + 1, clan: c.id, x: c.x, y: c.y, nace: t0, belicoso: c.warlike });
    deClan.set(c.id, p);
    nuevoSitio(p, c.x, c.y, c.warlike ? "fortaleza" : "aldea", t0, 30 + r.int(20), true);
    const resto = ids.filter((i) => i !== cuna).sort((a, b) => cheb(W.clans[a].x, W.clans[a].y, c.x, c.y) - cheb(W.clans[b].x, W.clans[b].y, c.x, c.y) || a - b);
    resto.forEach((id, k) => {
      const frac = 15 + Math.floor(((k + 1) * 65) / (resto.length + 1)) + r.int(10);
      separaciones.push({ clan: id, anio: t0 + Math.floor((anios * frac) / 100) });
    });
  }
  separaciones.sort((a, b) => a.anio - b.anio || a.clan - b.clan);

  // Pueblos que ya no están y el propio: en tierra con vida, lejos de los clanes.
  const libres: number[] = [];
  for (let y = 0; y < W.h; y++)
    for (let x = 0; x < W.w; x++) {
      const i = y * W_ + x;
      if (!land(x, y) || W.life[i] < 20 || W.biome[i] === Biome.Montaña) continue;
      if (W.clans.some((c) => cheb(c.x, c.y, x, y) < 4)) continue;
      libres.push(i);
    }
  const cuantos = 2 + r.int(3);
  const elegidas: number[] = [];
  for (let k = 0; k < cuantos + 1 && libres.length; k++) {
    let best = -1;
    let bs = -1;
    for (let t = 0; t < 24; t++) {
      const i = libres[r.int(libres.length)];
      const x = i % W_, y = (i / W_) | 0;
      const lejos = elegidas.reduce((m, j) => Math.min(m, cheb(j % W_, (j / W_) | 0, x, y)), 99);
      const s = Math.min(lejos, 12) * 10 + (W.life[i] >> 2);
      if (s > bs) {
        bs = s;
        best = i;
      }
    }
    if (best < 0) break;
    elegidas.push(best);
  }
  elegidas.forEach((i, k) => {
    const x = i % W_, y = (i / W_) | 0;
    const propio = k === 0;
    const nace = propio ? t0 : t0 + r.int(Math.floor(anios / 3));
    // Se acaban antes del año 0: el propio pueblo, en el último cuarto; los demás, en cualquier momento después de su
    // primer siglo (o al final, si nadie los acabó antes).
    const fin = propio ? -1 - r.int(Math.max(20, Math.floor(anios / 5))) : nace + 80 + r.int(Math.max(1, -nace - 90));
    const p = nuevoPueblo({ cultura: propio ? 0 : CULTURA_ANTIGUA + k, propio, x, y, nace, belicoso: r.int(3) === 0, fin: Math.min(-1, fin) });
    nuevoSitio(p, x, y, "aldea", nace, 30 + r.int(30));
    ev(nace, "nace", p, x, y, propio ? 3 : 2);
  });
  for (const p of pueblos) if (p.clan >= 0) ev(t0, "nace", pueblos.indexOf(p), p.x, p.y, 2);

  // --- Lo que cae -----------------------------------------------------------------------------
  const caer = (si: number, anio: number, causa: CausaCaida, por = -1, g?: number) => {
    const s = sitios[si];
    if (s.cae !== null) return;
    s.cae = anio;
    s.causa = causa;
    s.por = por;
    const p = pueblos[s.pueblo];
    // Lo que se ve: los restos de lo que sabían, más muros y hogares; tumbas si murieron allí.
    for (const k of p.saber) if (RESTO_DE_SABER[k]) s.restos.add(RESTO_DE_SABER[k]);
    s.restos.add(s.tipo === "fortaleza" ? "muro" : "hogar");
    if (causa === "guerra" || causa === "peste" || causa === "hambre") s.restos.add("huesos");
    if (causa === "bestia") s.restos.add("garras"); // 8e (historia v2): marcas en la piedra y huesos grandes
    // Los sobrevivientes van al lugar vivo más cercano del mismo pueblo.
    const otros = vivos(p);
    if (otros.length) {
      const near = otros.slice().sort((a, b) => cheb(sitios[a].x, sitios[a].y, s.x, s.y) - cheb(sitios[b].x, sitios[b].y, s.x, s.y) || a - b)[0];
      sitios[near].pop += Math.floor(s.pop / 3);
    }
    s.pop = 0;
    ev(anio, "cae", s.pueblo, s.x, s.y, s.tipo === "fortaleza" || s.pico >= 80 ? 3 : 2, { s: si, causa, b: por, ...(g !== undefined ? { g } : {}) });
    if (!otros.length) acabar(s.pueblo, anio, causa, si);
  };
  const acabar = (pi: number, anio: number, causa: CausaCaida, ultimo: number) => {
    const p = pueblos[pi];
    if (p.cae !== null) return;
    p.cae = anio;
    p.causa = causa;
    ev(anio, "extingue", pi, p.x, p.y, 3, { causa, s: ultimo });
    // Lo que solo ellos sabían se pierde y queda en su último lugar.
    for (const k of p.saber) {
      if (SABER_BASE.includes(k)) continue;
      // Para el propio pueblo, todo lo que sabía se perdió para nosotros (la colonia empieza en la Piedra Viva).
      if (!p.propio && pueblos.some((q, j) => j !== pi && q.cae === null && q.saber.has(k))) continue;
      if (perdido.some((x) => x.saber === k && x.anio === anio)) continue;
      perdido.push({ saber: k, pueblo: pi, anio, sitio: ultimo });
      sitios[ultimo].saber.push(k);
      ev(anio, "olvida", pi, p.x, p.y, 2, { saber: k, s: ultimo });
    }
    if (p.guerra >= 0) {
      pueblos[p.guerra].guerra = -1;
      p.guerra = -1;
    }
  };

  // --- Año por año ---------------------------------------------------------------------------
  const part = (n: number, pm: number) => {
    const t = n * pm;
    return Math.floor(t / 1000) + (r.int(1000) < t % 1000 ? 1 : 0);
  };
  // Edades: la historia se parte en 2 a 4 tramos, cada uno con lo que más pesó (un siglo de guerras, una peste larga,
  // los inviernos que no terminaban, la sequía, un auge). Es lo que hace que dos mundos tengan pasados distintos.
  const re = new Rng(seed, "historia:edades");
  const nEdades = 2 + re.int(3);
  const edades: { desde: number; hasta: number; tema: Tema }[] = [];
  const cortes = [t0];
  for (let k = 1; k < nEdades; k++) cortes.push(t0 + Math.floor((anios * k) / nEdades) + re.int(Math.max(1, Math.floor(anios / (nEdades * 3)))));
  cortes.push(0);
  for (let k = 0; k < nEdades; k++) {
    let tema = TEMAS[re.int(TEMAS.length)];
    if (k > 0 && tema === edades[k - 1].tema) tema = TEMAS[(TEMAS.indexOf(tema) + 1) % TEMAS.length];
    edades.push({ desde: cortes[k], hasta: cortes[k + 1], tema });
  }
  // Historia v2 (fase 8e): las Grandes, con su propio azar ("historia:bestias"); en la v1 no existen.
  const epFig = new Map<number, string>();
  const bestias =
    v >= 2
      ? new BestiasHistoria({
          W, t0, anios, largo, sitios, pueblos,
          ev: (anio, k, a, x, y, i, o) => ev(anio, k, a, x, y, i, o),
          caer: (si, anio, g) => caer(si, anio, "bestia", -1, g),
          figura: (pueblo, papel, anio, muere) => {
            const rb = bestias!.r;
            figuras.push({ pueblo, papel, nace: anio - 20 - rb.int(30), muere: Math.min(-1, muere), padre: -1 });
            return figuras.length - 1;
          },
          epitetoFigura: (f, ep) => epFig.set(f, ep),
        })
      : null;
  let sep = 0;
  for (let anio = t0; anio < 0; anio++) {
    const tema = edades.find((e) => anio >= e.desde && anio < e.hasta)?.tema ?? "auge";
    const xGuerra = tema === "guerras" ? 3 : tema === "auge" ? 0.5 : 1;
    const xFunda = tema === "auge" ? 2 : 1;
    // Separaciones: un clan del mundo nace de su pariente vivo más cercano y se va a su celda.
    while (sep < separaciones.length && separaciones[sep].anio <= anio) {
      const c = W.clans[separaciones[sep++].clan];
      let padre = -1;
      let bd = 1e9;
      pueblos.forEach((q, j) => {
        if (q.cae !== null || q.clan < 0 || W.clans[q.clan].lang !== c.lang) return;
        const d = cheb(q.x, q.y, c.x, c.y);
        if (d < bd) {
          bd = d;
          padre = j;
        }
      });
      const p = nuevoPueblo({ cultura: c.id + 1, clan: c.id, x: c.x, y: c.y, nace: anio, belicoso: c.warlike, padre });
      if (padre >= 0) for (const k of pueblos[padre].saber) pueblos[p].saber.add(k);
      deClan.set(c.id, p);
      // Si había un lugar vivo de otro pueblo en esa celda, se lo toman (y queda el rencor).
      for (let si = 0; si < sitios.length; si++) {
        const s = sitios[si];
        if (s.cae === null && s.x === c.x && s.y === c.y && !s.cuna) caer(si, anio, "guerra", p);
      }
      nuevoSitio(p, c.x, c.y, c.warlike ? "fortaleza" : "aldea", anio, 20 + r.int(20), true);
      const f = fig(p, "fundador", anio, padre >= 0 ? pueblos[padre].jefe : -1);
      ev(anio, "separa", p, c.x, c.y, 2, { b: padre, f });
    }
    for (let pi = 0; pi < pueblos.length; pi++) {
      const p = pueblos[pi];
      if (p.cae !== null || p.nace > anio) continue;
      const vs = vivos(p);
      // Fin marcado (pueblos que no son clanes): su último lugar cae por lo que más pesa en su tierra.
      if (p.fin !== null && anio >= p.fin) {
        for (const si of vs) caer(si, anio, causaDeTierra(W, sitios[si].x, sitios[si].y, r));
        continue;
      }
      // Jefe: cuando muere el que manda, otro (a veces su hijo: el linaje).
      if (p.jefe < 0 || anio >= p.jefeHasta) {
        const hijo = p.jefe >= 0 && r.int(10) < 7 ? p.jefe : -1;
        p.jefe = fig(pi, "jefe", anio, hijo);
        p.jefeHasta = anio + 30 + r.int(50);
        figuras[p.jefe].muere = Math.min(-1, p.jefeHasta);
        ev(anio, "jefe", pi, p.x, p.y, 1, { f: p.jefe });
      }
      // Crecer y llenarse.
      let tot = 0;
      for (const si of vs) {
        const s = sitios[si];
        const g = s.pop < s.cap ? part(s.pop, 25) : -part(s.pop, 20);
        s.pop = Math.max(0, s.pop + g);
        s.pico = Math.max(s.pico, s.pop);
        tot += s.pop;
        // Desgracias según la celda (por mil y por año).
        const i = s.y * W_ + s.x;
        const b = W.biome[i];
        let pm = 0;
        let causa: CausaCaida = "abandono";
        const roll = r.int(1000);
        if (s.pop < 6) (pm = 80), (causa = "abandono");
        else if (W.river[i] >= 0 && roll < 3) (pm = 1000), (causa = "crecida");
        else if ((b === Biome.Desierto || W.rainfall[i] < 25) && roll < 4) (pm = 1000), (causa = "hambre");
        else if (b === Biome.Tundra && roll < 3) (pm = 1000), (causa = "frio");
        else if (s.tipo === "mina" && roll < 5) (pm = 1000), (causa = "derrumbe");
        else if ((s.pop > s.cap || tema === "peste") && roll < (tema === "peste" ? 9 : 6)) (pm = 1000), (causa = "peste");
        else if (tema === "frio" && b !== Biome.Desierto && b !== Biome.Selva && roll < 7) (pm = 1000), (causa = "frio");
        else if (tema === "sequia" && W.river[i] < 0 && roll < 7) (pm = 1000), (causa = "hambre");
        if (pm && r.int(1000) < pm && !s.cuna) caer(si, anio, causa);
        else if (pm === 1000 && s.cuna) s.pop = Math.max(8, Math.floor(s.pop / 2)); // la cuna aguanta: pierde gente
      }
      p.pico = Math.max(p.pico, tot);
      // Fundar un lugar nuevo cuando uno se llena.
      if (vs.length < MAX_SITIOS_PUEBLO && sitios.length < MAX_SITIOS && r.int(100) < 6 * xFunda) {
        const full = vs.find((si) => sitios[si].pop * 100 >= sitios[si].cap * 85);
        if (full !== undefined) {
          const s = sitios[full];
          for (let t = 0; t < 12; t++) {
            const x = s.x + r.int(11) - 5, y = s.y + r.int(11) - 5;
            if (!land(x, y) || ocupada(x, y, 3) || W.clans.some((c) => cheb(c.x, c.y, x, y) < 2 && deClan.get(c.id) !== pi)) continue;
            const i = y * W_ + x;
            const dura = W.geology[i] === Geology.Ignea || W.geology[i] === Geology.Metamorfica;
            const tipo: TipoSitio = W.life[i] < 15 && dura ? "mina" : r.int(14) === 0 ? "santuario" : p.belicoso && r.int(3) === 0 ? "fortaleza" : W.life[i] < 10 ? "mina" : "aldea";
            const pop = Math.floor(s.pop / 3);
            s.pop -= pop;
            const ns = nuevoSitio(pi, x, y, tipo, anio, pop);
            ev(anio, "funda", pi, x, y, 1, { s: ns });
            break;
          }
        }
      }
      // Descubrir: más fácil con más gente.
      if (r.int(1000) < (5 + Math.min(20, Math.floor(tot / 25))) * xFunda) {
        const posibles = SABER_ASENT.filter((d) => !p.saber.has(d.id) && d.requires.every((g) => g.some((q) => p.saber.has(q))));
        if (posibles.length) {
          const d = posibles[r.int(posibles.length)];
          p.saber.add(d.id);
          const primero = !pueblos.some((q, j) => j !== pi && q.saber.has(d.id));
          const f = fig(pi, "sabio", anio, -1);
          if (primero) figuras[f].epiteto = `quien trajo «${d.name}»`;
          ev(anio, "descubre", pi, p.x, p.y, primero ? 2 : 1, { saber: d.id, f });
        }
      }
      // Hacer un artefacto con lo que sabe.
      if (r.int(1000) < 4 + Math.min(8, vs.length * 2)) {
        const fa = FORMAS_ARTEFACTO.find((q) => p.saber.has(q.saber));
        if (fa && vs.length) {
          const si = vs[r.int(vs.length)];
          const f = fig(pi, "artesano", anio, -1);
          arts.push({ forma: fa.forma, material: fa.materiales[r.int(fa.materiales.length)], autor: f, pueblo: pi, anio, donde: { k: "sitio", id: si } });
          sitios[si].arts.push(arts.length - 1);
          ev(anio, "obra", pi, sitios[si].x, sitios[si].y, 2, { f, art: arts.length - 1, s: si });
        }
      }
      // Guerra o deuda con un vecino.
      if (p.guerra < 0 && vs.length) {
        let vecino = -1;
        let vd = 10;
        pueblos.forEach((q, j) => {
          if (j === pi || q.cae !== null || q.nace > anio) return;
          for (const a of vs) for (const b of vivos(q)) {
            const d = cheb(sitios[a].x, sitios[a].y, sitios[b].x, sitios[b].y);
            if (d < vd) {
              vd = d;
              vecino = j;
            }
          }
        });
        if (vecino >= 0) {
          const q = pueblos[vecino];
          const odio = rencorDe(pi, vecino);
          const codicia = pobDe(q) > 0 && vivos(q).some((si) => sitios[si].cap > 70) && tot > pobDe(q);
          const pm = ((p.belicoso ? 12 : 3) + Math.floor(odio / 6) + (codicia ? 4 : 0)) * xGuerra;
          if (r.int(1000) < pm && q.guerra < 0) {
            p.guerra = vecino;
            q.guerra = pi;
            p.guerraHasta = q.guerraHasta = anio + 2 + r.int(8);
            const por = odio >= 20 ? "rencor" : codicia ? "codicia" : "belicoso";
            ev(anio, "guerra", pi, p.x, p.y, 2, { b: vecino, por });
          } else if (r.int(1000) < 4 && p.saber.has("muescas")) {
            // Deuda: le prestan grano y queda en una tablilla del que presta.
            const f = fig(pi, "artesano", anio, -1);
            const si = vs[0];
            arts.push({ forma: "tablilla", material: "hueso", autor: f, pueblo: pi, anio, donde: { k: "sitio", id: si }, deuda: { de: vecino, a: pi } });
            sitios[si].arts.push(arts.length - 1);
            const e = ev(anio, "deuda", pi, p.x, p.y, 1, { b: vecino, art: arts.length - 1, f });
            if (r.int(2)) addRencor(pi, vecino, 15, "deuda", anio, e);
          }
        }
      }
      // Un año de guerra: una batalla (o la paz si se cansaron).
      if (p.guerra >= 0 && pi < p.guerra) {
        const qi = p.guerra;
        const q = pueblos[qi];
        if (anio >= p.guerraHasta || q.cae !== null) {
          p.guerra = q.guerra = -1;
          ev(anio, "paz", pi, p.x, p.y, 1, { b: qi });
        } else if (r.int(3) === 0) {
          const fa = pobDe(p) + (p.belicoso ? 30 : 0);
          const fb = pobDe(q) + (q.belicoso ? 30 : 0);
          const ganaP = r.int(fa + fb + 1) < fa;
          const [g, pe] = ganaP ? [pi, qi] : [qi, pi];
          const G = pueblos[g], P = pueblos[pe];
          const heroe = r.int(3) === 0 ? fig(g, "heroe", anio, -1) : -1;
          const e = ev(anio, "batalla", g, P.x, P.y, heroe >= 0 ? 2 : 1, { b: pe, f: heroe });
          if (heroe >= 0) figuras[heroe].epiteto = "quien venció a los " + pe;
          addRencor(pe, g, 20, "guerra", anio, e);
          // El que pierde puede perder el lugar más cercano al que gana (la cuna nunca: la saquean).
          const blanco = vivos(P)
            .filter((si) => !sitios[si].cuna)
            .sort((a, b) => cheb(sitios[a].x, sitios[a].y, G.x, G.y) - cheb(sitios[b].x, sitios[b].y, G.x, G.y) || a - b)[0];
          if (blanco !== undefined && r.int(2) === 0) {
            // Botín: la mitad de las veces se llevan un artefacto.
            const s = sitios[blanco];
            if (s.arts.length && r.int(2) === 0) {
              const a = s.arts.pop()!;
              const dest = vivos(G)[0];
              arts[a].donde = dest !== undefined ? { k: "sitio", id: dest } : { k: "perdido" };
              if (dest !== undefined) sitios[dest].arts.push(a);
              const er = ev(anio, "roba", g, s.x, s.y, 2, { b: pe, art: a, s: blanco });
              addRencor(pe, g, 25, "robo", anio, er);
            }
            caer(blanco, anio, "guerra", g);
            addRencor(pe, g, 15, "guerra", anio, e);
          } else if (blanco === undefined) {
            const cuna = vivos(P)[0];
            if (cuna !== undefined) sitios[cuna].pop = Math.max(8, Math.floor((sitios[cuna].pop * 2) / 3));
          }
        }
      }
    }
    bestias?.anio(anio);
    // Los rencores se gastan con los siglos.
    if (anio % 10 === 0) for (const e of rencor.values()) e.peso = Math.max(0, e.peso - Math.floor(RENCOR_GASTO_SIGLO / 10));
  }

  // Artefactos que se los llevó el río: los de lugares caídos por crecida.
  for (const s of sitios)
    if (s.causa === "crecida")
      for (const a of s.arts.splice(0)) {
        arts[a].donde = { k: "rio", x: s.x, y: s.y };
      }

  const out = nombrar(W, seed, largo, anios, pueblos, sitios, figuras, arts, sucesos, rencor, perdido, bestias?.cerrar() ?? null, epFig);
  out.v = v;
  out.edades = edades;
  if (out.bestias) {
    // Al final, para que la v1 y la v2 tengan las mismas claves en el mismo orden hasta aquí.
    const b = out.bestias;
    delete out.bestias;
    out.bestias = b;
  }
  // Historia v3 (MD6): los dioses de los pueblos, al final y con su propio azar (lo de antes no cambia).
  if (v >= 3) out.dioses = generarDioses(W, out);
  return out;
}

/** Por qué cae un lugar al final de su pueblo: lo que más pesa en su tierra. */
function causaDeTierra(W: World, x: number, y: number, r: Rng): CausaCaida {
  const i = y * W.w + x;
  const b = W.biome[i];
  if (b === Biome.Tundra) return "frio";
  if (b === Biome.Desierto || W.rainfall[i] < 25) return "hambre";
  if (W.river[i] >= 0 && r.int(2)) return "crecida";
  return (["peste", "abandono", "hambre"] as const)[r.int(3)];
}

/** Pone nombres (en la lengua de cada pueblo) y arma la salida. Solo a lo que quedó, sin repetir. */
function nombrar(
  W: World,
  seed: number,
  largo: Largo,
  anios: number,
  pueblos: Pue[],
  sitios: Sit[],
  figuras: Fig[],
  arts: Art[],
  sucesos: SucesoPrevio[],
  rencor: Map<number, { peso: number; causa: RencorPrevio["causa"]; anio: number; suceso: number }>,
  perdido: SaberPerdidoPrevio[],
  bestias: Viva[] | null = null,
  epFig: Map<number, string> = new Map(),
): HistoriaPrevia {
  const lenguas = new Lenguas(seed, (c) => W.clans[c - 1]?.lang, 2);
  const usados = new Set<string>(W.clans.flatMap((c) => [c.name.toLowerCase(), c.spirit.name.toLowerCase()]));
  const rn = new Rng(seed, "historia:nombres");
  const nombre = (cultura: number, kind: "clan" | "lugar" | "persona" | "obra") => {
    let n = lenguas.name(cultura, kind, rn.nextU32());
    for (let k = 0; k < 16 && usados.has(n.word.toLowerCase()); k++) n = lenguas.name(cultura, kind, rn.nextU32());
    usados.add(n.word.toLowerCase());
    return n;
  };
  const P: PuebloPrevio[] = pueblos.map((p, id) => {
    const n = p.clan >= 0 ? { word: W.clans[p.clan].name, gloss: lenguas.gloss(p.cultura, W.clans[p.clan].name) ?? "" } : nombre(p.cultura, "clan");
    return {
      id,
      nombre: n.word,
      glosa: n.gloss,
      cultura: p.cultura,
      clan: p.clan,
      propio: p.propio,
      padre: p.padre,
      nace: p.nace,
      cae: p.cae,
      ...(p.causa ? { causa: p.causa } : {}),
      pico: p.pico,
      x: p.x,
      y: p.y,
      belicoso: p.belicoso,
      saber: [...p.saber].filter((k) => !SABER_BASE.includes(k)).sort(),
    };
  });
  const S: SitioPrevio[] = sitios.map((s, id) => {
    const n = nombre(pueblos[s.pueblo].cultura, "lugar");
    return {
      id,
      nombre: n.word,
      glosa: n.spanish ?? n.gloss,
      pueblo: s.pueblo,
      x: s.x,
      y: s.y,
      tipo: s.tipo,
      funda: s.funda,
      cae: s.cae,
      ...(s.causa ? { causa: s.causa } : {}),
      por: s.por,
      pico: s.pico,
      restos: s.cae === null ? [] : [...s.restos].sort(),
      artefactos: s.arts.slice(),
      saber: s.saber.slice(),
      reclamable: pueblos[s.pueblo].propio && s.cae !== null,
    };
  });
  const F: FiguraPrevia[] = figuras.map((f, id) => {
    const n = nombre(pueblos[f.pueblo].cultura, "persona");
    let ep = f.epiteto;
    // "quien venció a los 3" → con el nombre del pueblo vencido.
    if (ep?.startsWith("quien venció a los ")) ep = `quien venció a los ${P[Number(ep.slice(19))]?.nombre ?? "otros"}`;
    return { id, nombre: n.word, ...(ep ? { epiteto: ep } : {}), pueblo: f.pueblo, papel: f.papel, nace: f.nace, muere: f.muere, padre: f.padre };
  });
  const A: ArtefactoPrevio[] = arts.map((a, id) => {
    const n = nombre(pueblos[a.pueblo].cultura, "obra");
    return { id, nombre: n.word, glosa: n.spanish ?? n.gloss, forma: a.forma, material: a.material, autor: a.autor, pueblo: a.pueblo, anio: a.anio, donde: a.donde, ...(a.deuda ? { deuda: a.deuda } : {}) };
  });
  const R: RencorPrevio[] = [...rencor.entries()]
    .filter(([, e]) => e.peso > 0)
    .map(([k, e]) => ({ de: Math.floor(k / 64), contra: k % 64, causa: e.causa, anio: e.anio, peso: e.peso, suceso: e.suceso }))
    .sort((a, b) => b.peso - a.peso || a.de - b.de || a.contra - b.contra);
  sucesos.sort((a, b) => a.anio - b.anio || a.id - b.id);
  const remap = new Map<number, number>();
  sucesos.forEach((s, i) => {
    remap.set(s.id, i);
    s.id = i;
  });
  for (const x of R) x.suceso = remap.get(x.suceso) ?? -1;
  const out: HistoriaPrevia = { v: HISTORIA_GEN_VERSION, seed, largo, anios, pueblos: P, sitios: S, figuras: F, artefactos: A, sucesos, rencores: R, perdido };
  if (bestias) {
    // Fase 8e (historia v2): las Grandes se nombran al final, con su propio azar, así no cambia ningún otro nombre.
    const cerca = (b: { x: number; y: number }) => {
      let best = 0, bd = 1e9;
      for (const p of P) {
        const d = cheb(p.x, p.y, b.x, b.y) * 2 + (p.cae === null ? 0 : 1);
        if (d < bd) (bd = d), (best = p.id);
      }
      return best;
    };
    out.bestias = nombrarBestias(W, bestias, lenguas, usados, (p) => P[p]?.cultura ?? 0, (si) => S[si]?.nombre ?? "un lugar", cerca, (f) => F[f]?.nombre ?? "alguien");
    // Los epítetos de quien hirió o mató a una bestia, ya con su nombre.
    for (const [f, ep] of epFig) {
      const mato = ep.startsWith(EP_MATO);
      const g = Number(ep.slice((mato ? EP_MATO : EP_HIRIO).length));
      const b = out.bestias[g];
      if (F[f] && b) F[f].epiteto = `${mato ? "quien mató a" : "quien hirió a"} ${b.nombres[0]?.nombre ?? "la bestia"}`;
    }
  }
  return out;
}

/**
 * Huella de una historia para medir cuánto se parecen dos pasados (condición de la fase 8: en 20 mundos el parecido
 * medio es ≤ 0,25). Cuenta la forma de lo que pasó, sin nombres: cada suceso notable por su clase, su causa o su
 * saber, quién lo hizo (el propio pueblo, un clan vivo o uno que ya no está) y en qué quinto de la historia; cada ruina
 * por su tipo, causa y bioma; cada pueblo por cómo terminó.
 */
export function huellaHistoria(h: HistoriaPrevia, W?: World): Map<string, number> {
  const m = new Map<string, number>();
  const add = (k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  const quinto = (anio: number) => Math.min(4, Math.floor(((anio + h.anios) * 5) / h.anios));
  const quien = (p: number) => (p < 0 ? "-" : h.pueblos[p].propio ? "P" : h.pueblos[p].clan >= 0 ? "c" : "x");
  for (const s of h.sucesos) {
    if (s.i < 2 || s.k === "jefe") continue;
    add(`${s.k}:${s.causa ?? s.saber ?? s.por ?? ""}:${quien(s.a)}:${quien(s.b)}:${quinto(s.anio)}`);
  }
  for (const s of h.sitios) if (s.cae !== null) add(`r:${s.tipo}:${s.causa}:${W ? W.biome[s.y * W.w + s.x] : ""}:${quinto(s.cae)}`);
  (h.edades ?? []).forEach((e, k) => add(`e:${e.tema}:${k}`));
  for (const p of h.pueblos) add(`p:${quien(p.id)}:${p.causa ?? "vive"}:${p.cae === null ? "" : quinto(p.cae)}:${p.saber.length >> 2}`);
  // Fase 8e (historia v2): cada Grande por su forma y su guarida, y cuándo llegó.
  for (const b of h.bestias ?? []) add(`g:${b.cuerpo}:${b.guarida}:${quinto(b.nace)}`);
  return m;
}

/** Parecido entre dos huellas (Jaccard con cuentas: suma de mínimos sobre suma de máximos), 0..1. */
export function parecido(a: Map<string, number>, b: Map<string, number>): number {
  let min = 0;
  let max = 0;
  for (const [k, x] of a) {
    const y = b.get(k) ?? 0;
    min += Math.min(x, y);
    max += Math.max(x, y);
  }
  for (const [k, y] of b) if (!a.has(k)) max += y;
  return max === 0 ? 1 : min / max;
}
