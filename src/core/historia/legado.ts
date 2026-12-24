/**
 * Fase 8d: LEGADO ENTRE PARTIDAS, PREPARADO Y SIN VISTA. Es la pregunta 6 abierta para David en docs/diseno.md ("¿Quieres
 * que una nueva partida pueda empezar en el mismo mundo, siglos después, entre las ruinas de la anterior?"). Hasta que
 * responda no hay botón ni opción para el jugador; aquí queda solo lo que no compromete:
 *
 *   legadoDe(sim, causa)            lee la partida en curso como un pedazo de HistoriaPrevia: la colonia como pueblo
 *                                   (propio), su lugar como ruina reclamable con restos según lo que hizo, sus figuras
 *                                   (fundadores y los que tienen hechos de los grandes en la crónica, con su linaje), sus
 *                                   primeras piezas como artefactos y los sucesos que lo cuentan. Años: los de la partida
 *                                   (0 = la fundación).
 *   sumarLegado(h, legado, siglos)  lo agrega a la historia de un mundo como el pueblo propio de una partida nueva que
 *                                   empieza `siglos` siglos después de que la colonia se acabó: corre todos los años, gasta
 *                                   los rencores (30 por siglo, como gen.ts) y el viejo pueblo propio pasa a ser el padre.
 *
 * MD6 (magia y dioses): `legadoDe` suma los dioses que despertaron en la partida (`dioses`, con su leyenda) y el altar
 * de cada uno como un santuario en las ruinas (sitio "santuario" junto a la aldea); `sumarLegado` los lleva a la
 * historia del mundo como los dioses del pueblo que se acabó.
 *
 * Puro respecto de la partida (solo lee); no usa azar.
 */
import type { Sim } from "../sim";
import { People } from "../people/people";
import { SKILLS } from "../people/api";
import { TICKS_PER_YEAR } from "../calendar";
import { elaboracionOf } from "../elaboracion";
import { FORMAS, MATERIALES } from "../../content/formas";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { RESTO_DE_SABER } from "../../content/historia";
import { worldOf } from "../world";
import { diosesOf } from "../dioses";
import { loreOf } from "../lore";
import { ESFERAS } from "../../content/types";
import type { DiosPrevio, SitioPrevio } from "./api";
import { HISTORIA_GEN_VERSION, type CausaCaida, type FiguraPrevia, type HistoriaPrevia, type PapelFigura, type Resto, type SucesoPrevio } from "./api";

/** Rencor que gastan los siglos (el mismo de gen.ts). */
const RENCOR_POR_SIGLO = 30;
/** Figuras como mucho (fundadores primero). */
const MAX_FIGURAS = 40;
/** La colonia que cayó: piezas con nombre que quedan entre sus restos, como mucho. */
const MAX_PIEZAS = 8;
/** Bit de pulida de la elaboración (FL_PULIDA de elaboracion/index.ts, que no se exporta). */
const FL_PULIDA_LEGADO = 1;

/** La partida como pasado (años de la partida: 0 = fundación, `fin` = el año en que se acabó). */
export function legadoDe(sim: Sim, causa: CausaCaida = "abandono", caida?: SitioPrevio["caida"], piezas = false): HistoriaPrevia {
  const fin = Math.max(1, Math.floor(sim.tick / TICKS_PER_YEAR) + 1);
  const mundo = worldOf(sim);
  const x = mundo ? mundo.x : sim.site.worldX;
  const y = mundo ? mundo.y : sim.site.worldY;
  const nombre = sim.lengua?.colonia?.() ?? null;
  const saber = DESCUBRIMIENTOS.filter((d) => sim.saber?.has(d.id)).map((d) => d.id);
  const p = sim.people instanceof People ? sim.people : null;
  // Figuras: fundadores y quienes protagonizan hechos de los grandes (importancia 3), en orden de persona.
  const figuras: FiguraPrevia[] = [];
  const figDe = new Map<number, number>();
  if (p) {
    const papelDe = (q: number): PapelFigura => {
      let best = 0;
      for (let k = 1; k < SKILLS.length; k++) if (p.skillLevel(q, k) > p.skillLevel(q, best)) best = k;
      return SKILLS[best] === "combate" ? "heroe" : SKILLS[best] === "artesania" ? "artesano" : "sabio";
    };
    for (let q = 0; q < p.count && figuras.length < MAX_FIGURAS; q++) {
      const fundador = p.born[q] === 0 && p.mother[q] === 0 && p.father[q] === 0;
      const grande = (sim.cronica?.count({ person: q, minImportance: 3 }) ?? 0) > 0;
      if (!fundador && !grande) continue;
      const nace = Math.floor(p.born[q] / TICKS_PER_YEAR) - p.age0[q];
      const muere = p.dead[q] ? Math.max(nace + 1, nace + p.ageOf(q)) : fin;
      figDe.set(q, figuras.length);
      figuras.push({ id: figuras.length, nombre: sim.names[q] ?? "?", pueblo: 0, papel: fundador ? "fundador" : papelDe(q), nace, muere, padre: -1 });
    }
    // Linaje entre las figuras: la madre (o el padre) si también es figura.
    for (const [q, i] of figDe) {
      const m = p.mother[q] - 1;
      const f = p.father[q] - 1;
      figuras[i].padre = figDe.get(m) ?? figDe.get(f) ?? -1;
    }
  }
  // Artefactos: la primera pieza de cada forma (Libro de inventos), con su autor si es figura. La colonia que cayó
  // (historia/caida.ts, `piezas`): también las piezas con nombre que había al caer (las de maestro y las obras primero),
  // con su forma y material para que vuelvan iguales, y su autor como figura aunque no lo fuera.
  const elab = elaboracionOf(sim);
  const artefactos: HistoriaPrevia["artefactos"] = [];
  const autorFig = (q: number): number => {
    if (q < 0) return -1;
    const f = figDe.get(q);
    if (f !== undefined || !p || !piezas || q >= p.count || figuras.length >= MAX_FIGURAS + MAX_PIEZAS) return f ?? -1;
    const nace = Math.floor(p.born[q] / TICKS_PER_YEAR) - p.age0[q];
    figDe.set(q, figuras.length);
    figuras.push({ id: figuras.length, nombre: sim.names[q] ?? "?", pueblo: 0, papel: "artesano", nace, muere: p.dead[q] ? Math.max(nace + 1, nace + p.ageOf(q)) : fin, padre: -1 });
    return figuras.length - 1;
  };
  if (elab)
    for (const [f, pr] of [...elab.primeros].sort((a, b) => a[0] - b[0]))
      artefactos.push({
        id: artefactos.length,
        nombre: pr.w,
        glosa: pr.g,
        forma: FORMAS[f]?.nombre ?? "pieza",
        material: "lo de su tierra",
        autor: piezas ? autorFig(pr.autor) : (figDe.get(pr.autor) ?? -1),
        pueblo: 0,
        anio: Math.floor(pr.tick / TICKS_PER_YEAR),
        donde: { k: "sitio", id: 0 },
      });
  if (elab && piezas) {
    const ya = new Set(artefactos.map((a) => a.nombre));
    for (const k of elab.conNombre()) {
      if (artefactos.length >= MAX_PIEZAS) break;
      const nm = elab.nombres.get(elab.nid[k]);
      if (!nm || ya.has(nm.w)) continue;
      ya.add(nm.w);
      const f = elab.forma[k], mt = elab.mat[k];
      artefactos.push({
        id: artefactos.length,
        nombre: nm.w,
        glosa: nm.g,
        forma: FORMAS[f]?.nombre ?? "pieza",
        material: MATERIALES[mt]?.nombre ?? "lo de su tierra",
        autor: autorFig(elab.autor[k]),
        pueblo: 0,
        anio: Math.floor(elab.tick[k] / TICKS_PER_YEAR),
        donde: { k: "sitio", id: 0 },
        fm: f,
        mt,
        pu: (elab.flags[k] & FL_PULIDA_LEGADO) !== 0,
      });
    }
    // Las primeras del Libro también vuelven con su forma (el material, el de su clase).
    for (const a of artefactos) if (a.fm === undefined) {
      const f = FORMAS.findIndex((x) => x.nombre === a.forma);
      if (f >= 0) a.fm = f;
    }
  }
  // Restos: lo que sabían deja su huella; muros si cavaron; tumbas si enterraron; hogares siempre.
  const restos = new Set<Resto>(["hogar", "muro"]);
  for (const id of saber) if (RESTO_DE_SABER[id]) restos.add(RESTO_DE_SABER[id]);
  if (p && Array.from(p.dead.subarray(0, p.count)).some((d) => d)) restos.add("tumbas");
  const pico = p ? p.count : 0;
  const sucesos: SucesoPrevio[] = [];
  const ev = (anio: number, k: SucesoPrevio["k"], i: 1 | 2 | 3, o: Partial<SucesoPrevio> = {}) =>
    sucesos.push({ id: sucesos.length, anio, k, a: 0, b: -1, f: -1, s: -1, art: -1, x, y, i, ...o });
  ev(0, "nace", 3);
  ev(0, "funda", 2, { s: 0 });
  artefactos.forEach((a) => ev(a.anio, "obra", 1, { f: a.autor, art: a.id }));
  // MD6: los dioses que despertaron y sus altares, que quedan como santuarios.
  const dioses: DiosPrevio[] = [];
  const santuarios: SitioPrevio[] = [];
  const dm = diosesOf(sim);
  const spirits = loreOf(sim)?.st.spirits ?? [];
  if (dm)
    for (const g of [...dm.st.dioses].sort((a, b) => a.espiritu - b.espiritu)) {
      const sp = spirits[g.espiritu];
      if (!sp || g.despierto < 0) continue;
      const al = dm.altarDe(g.espiritu);
      const sit: number[] = [];
      const hechos: DiosPrevio["hechos"] = [];
      if (al) {
        const id = 1 + santuarios.length;
        const anio = Math.floor(al.desde / TICKS_PER_YEAR);
        santuarios.push({ id, nombre: sp.n, glosa: sp.ep, pueblo: 0, x, y, tipo: "santuario", funda: anio, cae: fin, causa, por: -1, pico: 0, restos: ["muro", "hogar"], artefactos: [], saber: [], reclamable: true });
        sit.push(id);
        hechos.push({ anio, k: "templo", otro: -1, sitio: id, suceso: -1, i: 2 });
      }
      dioses.push({ id: dioses.length, pueblo: 0, nombre: sp.n, epiteto: sp.ep, esfera: ESFERAS[sp.es[0] ?? 0], forma: sp.fo, santuarios: sit, vive: false, memoria: { causa, contra: -1, anio: fin }, hechos, legado: true });
    }
  for (const sa of santuarios) ev(sa.funda, "funda", 2, { s: sa.id });
  ev(fin, "cae", 3, { s: 0, causa });
  ev(fin, "extingue", 3, { causa });
  sucesos.sort((a, b) => a.anio - b.anio || a.id - b.id).forEach((s, i) => (s.id = i));
  return {
    v: HISTORIA_GEN_VERSION,
    seed: mundo ? mundo.world.seed >>> 0 : sim.site.worldSeed ?? 0,
    largo: "media",
    anios: fin,
    pueblos: [
      { id: 0, nombre: nombre?.word ?? sim.site.placeName ?? "la colonia", glosa: nombre?.spanish ?? nombre?.gloss ?? "", cultura: 0, clan: -1, propio: true, padre: -1, nace: 0, cae: fin, causa, pico, x, y, belicoso: false, saber },
    ],
    sitios: [
      { id: 0, nombre: nombre?.word ?? sim.site.placeName ?? "la colonia", glosa: nombre?.spanish ?? nombre?.gloss ?? "", pueblo: 0, x, y, tipo: "aldea", funda: 0, cae: fin, causa, por: -1, pico, restos: [...restos], artefactos: artefactos.map((a) => a.id), saber, reclamable: true, ...(caida ? { caida } : {}) },
      ...santuarios,
    ],
    figuras,
    artefactos,
    sucesos,
    rencores: [],
    perdido: saber.map((s) => ({ saber: s, pueblo: 0, anio: fin, sitio: 0 })),
    ...(dioses.length ? { dioses } : {}),
  };
}

/**
 * Suma un legado a la historia de un mundo: la partida nueva empieza `siglos` siglos después de que la colonia del
 * legado se acabó. Todos los años se corren (el año 0 pasa a ser la fundación nueva); el pueblo del legado queda como
 * el propio y desciende del viejo pueblo propio, que deja de serlo (sus ruinas ya no se reclaman).
 */
export function sumarLegado(h: HistoriaPrevia, leg: HistoriaPrevia, siglos: number): HistoriaPrevia {
  return sumarLegadoAnios(h, leg, Math.max(1, siglos) * 100);
}

/** Como `sumarLegado`, con la partida nueva `despues` años (1 o más) después de que la del legado se acabó. */
export function sumarLegadoAnios(h: HistoriaPrevia, leg: HistoriaPrevia, despues: number): HistoriaPrevia {
  const corre = leg.anios + Math.max(1, Math.floor(despues));
  const dP = h.pueblos.length, dS = h.sitios.length, dF = h.figuras.length, dA = h.artefactos.length;
  const viejo = h.pueblos.find((p) => p.propio)?.id ?? -1;
  const yr = (a: number) => a - corre;
  const yrN = (a: number | null) => (a === null ? null : a - corre);
  const lugar = (d: HistoriaPrevia["artefactos"][number]["donde"], ds: number, dp: number) =>
    d.k === "sitio" ? { k: "sitio" as const, id: d.id + ds } : d.k === "pueblo" ? { k: "pueblo" as const, id: d.id + dp } : d;
  const pueblos = [
    ...h.pueblos.map((p) => ({ ...p, propio: false, nace: yr(p.nace), cae: yrN(p.cae) })),
    ...leg.pueblos.map((p) => ({ ...p, id: p.id + dP, padre: p.padre >= 0 ? p.padre + dP : viejo, nace: yr(p.nace), cae: yrN(p.cae) })),
  ];
  const sitios = [
    ...h.sitios.map((s) => ({ ...s, funda: yr(s.funda), cae: yrN(s.cae), reclamable: false })),
    ...leg.sitios.map((s) => ({ ...s, id: s.id + dS, pueblo: s.pueblo + dP, por: s.por >= 0 ? s.por + dP : -1, funda: yr(s.funda), cae: yrN(s.cae), artefactos: s.artefactos.map((a) => a + dA) })),
  ];
  const figuras = [
    ...h.figuras.map((f) => ({ ...f, nace: yr(f.nace), muere: yr(f.muere) })),
    ...leg.figuras.map((f) => ({ ...f, id: f.id + dF, pueblo: f.pueblo + dP, padre: f.padre >= 0 ? f.padre + dF : -1, nace: yr(f.nace), muere: yr(f.muere) })),
  ];
  const artefactos = [
    ...h.artefactos.map((a) => ({ ...a, anio: yr(a.anio) })),
    ...leg.artefactos.map((a) => ({ ...a, id: a.id + dA, autor: a.autor >= 0 ? a.autor + dF : -1, pueblo: a.pueblo + dP, anio: yr(a.anio), donde: lugar(a.donde, dS, dP) })),
  ];
  const sh = (o: number, d: number) => (o >= 0 ? o + d : -1);
  const todos = [
    ...h.sucesos.map((s) => ({ ...s, anio: yr(s.anio), viejo: s.id })),
    ...leg.sucesos.map((s) => ({ ...s, a: s.a + dP, b: sh(s.b, dP), f: sh(s.f, dF), s: sh(s.s, dS), art: sh(s.art, dA), anio: yr(s.anio), viejo: -1 })),
  ];
  todos.sort((a, b) => a.anio - b.anio);
  const remap = new Map<number, number>();
  const sucesos: SucesoPrevio[] = todos.map(({ viejo: v, ...s }, i) => {
    if (v >= 0) remap.set(v, i);
    return { ...s, id: i };
  });
  const gasta = Math.floor((corre * RENCOR_POR_SIGLO) / 100);
  const rencores = h.rencores
    .map((r) => ({ ...r, anio: yr(r.anio), peso: Math.max(0, r.peso - gasta), suceso: remap.get(r.suceso) ?? -1 }))
    .filter((r) => r.peso > 0);
  const perdido = [
    ...h.perdido.map((x) => ({ ...x, anio: yr(x.anio) })),
    ...leg.perdido.map((x) => ({ ...x, pueblo: x.pueblo + dP, anio: yr(x.anio), sitio: sh(x.sitio, dS) })),
  ];
  // MD6: los dioses de los dos, con los ids corridos (los del legado son los del pueblo que se acabó).
  const dH = h.dioses ?? [];
  const dL = leg.dioses ?? [];
  const dioses: DiosPrevio[] | undefined =
    h.dioses || leg.dioses
      ? [
          ...dH.map((d) => ({ ...d, memoria: d.memoria && { ...d.memoria, anio: yr(d.memoria.anio) }, hechos: d.hechos.map((x) => ({ ...x, anio: yr(x.anio), suceso: x.suceso >= 0 ? (remap.get(x.suceso) ?? -1) : -1 })) })),
          ...dL.map((d, i) => ({
            ...d,
            id: dH.length + i,
            pueblo: d.pueblo + dP,
            santuarios: d.santuarios.map((s) => s + dS),
            memoria: d.memoria && { ...d.memoria, contra: sh(d.memoria.contra, dP), anio: yr(d.memoria.anio) },
            hechos: d.hechos.map((x) => ({ ...x, anio: yr(x.anio), otro: sh(x.otro, dP), sitio: sh(x.sitio, dS), suceso: -1 })),
          })),
        ]
      : undefined;
  return {
    ...h,
    ...(dioses ? { dioses } : {}),
    anios: h.anios + corre,
    pueblos,
    sitios,
    figuras,
    artefactos,
    sucesos,
    rencores,
    perdido,
    ...(h.edades ? { edades: h.edades.map((e) => ({ ...e, desde: yr(e.desde), hasta: yr(e.hasta) })) } : {}),
  };
}
