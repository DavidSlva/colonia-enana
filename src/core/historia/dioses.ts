/**
 * MD6 (magia y dioses, "El mundo"): los dioses de la historia previa (docs/diseno.md, "Magia y dioses", fila MD6 de
 * "Tramos paralelos y sus contratos"; decisión "MD6" de docs/decisiones.md).
 *
 *   generarDioses(W, h)  uno por pueblo: el de un clan vivo es el espíritu de su clan (nombre y epíteto del mundo); el de
 *                        un pueblo que ya no está, uno nuevo en su lengua. Sus santuarios son los sitios "santuario" de su
 *                        pueblo, y su leyenda (`hechos`) va aparte de los sucesos: templos, milagros en batallas y
 *                        hallazgos, profanaciones (otro pueblo tomó su santuario). Azar propio ("historia:dioses"),
 *                        después de todo lo demás: la historia (y su huella) es la misma con o sin dioses.
 *   diosesDe(W, h)       los de la historia (v3) o, si es de antes (v1, v2), los de la semilla.
 *   herederos(h, d)      los clanes vivos que lo honran: su pueblo o los que descienden de él.
 *
 * Puro: no usa el azar de la partida.
 */
import { Rng } from "../rng";
import { Biome } from "../world/site";
import type { World } from "../world/gen";
import { Lenguas } from "../idioma/lengua";
import { esferaDeClan } from "../criaturas/grandes-gen";
import { ESFERAS_DE_SIEMPRE, type Esfera } from "../../content/types";
import { ESFERAS_DEF, ESFERA_LABEL } from "../../content/tradicion";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { DIOSES_ANTES as T, MILAGRO_BATALLA, MILAGRO_SABER } from "../../content/historia-dioses";
import { tintaDe } from "../dioses/api";
import type { DiosPrevio, HechoDiosPrevio, HistoriaPrevia } from "./api";

export const FLUJO_HISTORIA_DIOSES = "historia:dioses";
/** Milagros como mucho por dios en la leyenda; probabilidad (de 100) de que una batalla ganada o un hallazgo lo sea. */
const MILAGROS_MAX = 3;
const MILAGRO_BATALLA_PCT = 25;
const MILAGRO_SABER_PCT = 12;

/** Esferas que pesan más en cada bioma (el de la cuna de un pueblo que ya no está). */
const ESFERAS_BIOMA: Readonly<Record<number, readonly Esfera[]>> = {
  [Biome.Bosque]: ["hongos", "cielo", "sueno"],
  [Biome.Pradera]: ["cielo", "fuego", "agua"],
  [Biome.Tundra]: ["fuego", "muerte", "oscuridad"],
  [Biome.Desierto]: ["agua", "fuego", "cielo"],
  [Biome.Pantano]: ["agua", "hongos", "muerte"],
  [Biome.Montaña]: ["montana", "piedra", "profundidad"],
  [Biome.Selva]: ["hongos", "agua", "sueno"],
};

const pick = <T>(r: Rng, a: readonly T[]): T => a[r.int(a.length)];

/** Los dioses de una historia, de su semilla. Determinista: mismo mundo y misma historia, mismos dioses. */
export function generarDioses(W: World, h: HistoriaPrevia): DiosPrevio[] {
  const r = new Rng(h.seed >>> 0, FLUJO_HISTORIA_DIOSES);
  const lenguas = new Lenguas(h.seed >>> 0, (c) => W.clans[c - 1]?.lang, 2);
  const usados = new Set<string>();
  for (const c of W.clans) usados.add(c.name.toLowerCase()), usados.add(c.spirit.name.toLowerCase());
  for (const x of [...h.pueblos, ...h.sitios, ...h.figuras, ...h.artefactos]) usados.add(x.nombre.toLowerCase());
  const out: DiosPrevio[] = [];
  for (const p of h.pueblos) {
    const clan = p.clan >= 0 ? W.clans[p.clan] : undefined;
    let esfera: Esfera;
    let nombre: string;
    let epiteto: string;
    if (clan) {
      esfera = esferaDeClan(W, clan.id) ?? pick(r, ESFERAS_DE_SIEMPRE);
      nombre = clan.spirit.name || lenguas.name(p.cultura, "espiritu", r.nextU32()).word;
      epiteto = clan.spirit.epithet;
    } else {
      const b = W.biome[p.y * W.w + p.x];
      esfera = r.int(3) ? pick(r, ESFERAS_BIOMA[b] ?? ESFERAS_DE_SIEMPRE) : pick(r, ESFERAS_DE_SIEMPRE);
      let n = lenguas.name(p.cultura, "espiritu", r.nextU32());
      for (let k = 0; k < 12 && usados.has(n.word.toLowerCase()); k++) n = lenguas.name(p.cultura, "espiritu", r.nextU32());
      nombre = n.word;
      const def = ESFERAS_DEF.find((e) => e.id === esfera)!;
      epiteto = `${pick(r, def.epiteto)} ${pick(r, def.epitetoFin)}`;
    }
    usados.add(nombre.toLowerCase());
    const def = ESFERAS_DEF.find((e) => e.id === esfera)!;
    const forma = pick(r, def.forma);
    const santuarios = h.sitios.filter((s) => s.pueblo === p.id && s.tipo === "santuario").map((s) => s.id);
    const hechos: HechoDiosPrevio[] = [];
    for (const si of santuarios) {
      const s = h.sitios[si];
      hechos.push({ anio: s.funda, k: "templo", otro: -1, sitio: si, suceso: h.sucesos.find((e) => e.k === "funda" && e.s === si)?.id ?? -1, i: 2 });
      if (s.cae !== null && s.causa === "guerra" && s.por >= 0)
        hechos.push({ anio: s.cae, k: "profanacion", otro: s.por, sitio: si, suceso: h.sucesos.find((e) => e.k === "cae" && e.s === si)?.id ?? -1, i: 3 });
    }
    let milagros = 0;
    for (const e of h.sucesos) {
      if (milagros >= MILAGROS_MAX || e.a !== p.id) continue;
      if ((e.k === "batalla" && r.int(100) < MILAGRO_BATALLA_PCT) || (e.k === "descubre" && r.int(100) < MILAGRO_SABER_PCT)) {
        hechos.push({ anio: e.anio, k: "milagro", otro: e.b, sitio: e.s, suceso: e.id, i: 2 });
        milagros++;
      }
    }
    hechos.sort((a, b) => a.anio - b.anio || a.suceso - b.suceso);
    let memoria: DiosPrevio["memoria"];
    if (p.cae !== null) {
      // Cómo cayó: el último de sus lugares; si lo tomaron, el rencor es contra quien lo tomó.
      const ultimo = h.sitios.filter((s) => s.pueblo === p.id && s.cae !== null).sort((a, b) => (b.cae ?? 0) - (a.cae ?? 0) || b.id - a.id)[0];
      memoria = { causa: p.causa ?? "abandono", contra: ultimo && ultimo.causa === "guerra" ? ultimo.por : -1, anio: p.cae };
    }
    out.push({ id: out.length, pueblo: p.id, nombre, epiteto, esfera, forma, santuarios, vive: p.cae === null, ...(memoria ? { memoria } : {}), hechos });
  }
  return out;
}

/** Los dioses de una historia: los guardados (v3 y legado) o, si es de antes, los de la semilla. */
export function diosesDe(W: World, h: HistoriaPrevia): DiosPrevio[] {
  return h.dioses ?? generarDioses(W, h);
}

/** El dios de un sitio "santuario" (o undefined si el sitio no es santuario o la historia no tiene dioses). */
export function diosDeSitio(h: HistoriaPrevia, sitio: number): DiosPrevio | undefined {
  if (h.sitios[sitio]?.tipo !== "santuario") return undefined;
  return h.dioses?.find((d) => d.santuarios.includes(sitio));
}

/** El dios de un pueblo. */
export function diosDePueblo(h: HistoriaPrevia, pueblo: number): DiosPrevio | undefined {
  return h.dioses?.find((d) => d.pueblo === pueblo && !d.legado) ?? h.dioses?.find((d) => d.pueblo === pueblo);
}

/** Clanes vivos que lo honran: su pueblo, si es un clan, y los clanes que descienden de él (por `padre`). */
export function herederos(h: HistoriaPrevia, d: DiosPrevio, vivo: (clan: number) => boolean = () => true): number[] {
  const out: number[] = [];
  for (const p of h.pueblos) {
    if (p.clan < 0 || !vivo(p.clan)) continue;
    const vistos = new Set<number>();
    for (let q = p.id; q >= 0 && !vistos.has(q); q = h.pueblos[q].padre) {
      vistos.add(q);
      if (q === d.pueblo) {
        out.push(p.clan);
        break;
      }
    }
  }
  return out;
}

const saberNombre = (id: string) => DESCUBRIMIENTOS.find((x) => x.id === id)?.name ?? id;

/** Un hecho de la leyenda en una línea ("Hace 312 años: Los Kud alzaron a Duru su santuario de Gana («el ojo»)."). */
export function lineaHechoDios(h: HistoriaPrevia, d: DiosPrevio, x: HechoDiosPrevio): string {
  const P = (i: number) => h.pueblos[i]?.nombre ?? "otros";
  const sitio = (i: number) => (h.sitios[i] ? `${h.sitios[i].nombre} («${h.sitios[i].glosa}»)` : "un lugar");
  let t: string;
  if (x.k === "templo") t = T.templo(P(d.pueblo), d.nombre, sitio(x.sitio));
  else if (x.k === "profanacion") t = T.profanacion(P(x.otro), d.nombre, sitio(x.sitio));
  else {
    const e = h.sucesos[x.suceso];
    t = e?.k === "descubre" ? T.milagroSaber(d.nombre, P(d.pueblo), saberNombre(e.saber ?? ""), MILAGRO_SABER[d.esfera]) : T.milagroBatalla(d.nombre, P(d.pueblo), MILAGRO_BATALLA[d.esfera]);
  }
  return T.hace(Math.max(1, -x.anio), t);
}

/** La línea de un dios para "Lo que pasó antes". */
export function lineaDios(h: HistoriaPrevia, d: DiosPrevio, clanNombre?: (c: number) => string): string {
  const p = h.pueblos[d.pueblo];
  return T.linea(d.nombre, d.epiteto, p?.nombre ?? "otros", ESFERA_LABEL[d.esfera], d.vive, p?.cae != null ? -p.cae : null, p && p.clan >= 0 ? (clanNombre?.(p.clan) ?? p.nombre) : null);
}

/** Los dioses de los pueblos sabidos, para la página (hasta 3 hechos cada uno, los más notables y nuevos). */
export function diosesVista(h: HistoriaPrevia, pueblosSabidos: ReadonlySet<number>): NonNullable<import("./api").HistoriaVista["dioses"]> {
  return (h.dioses ?? [])
    .filter((d) => pueblosSabidos.has(d.pueblo))
    .map((d) => ({
      nombre: d.nombre,
      linea: lineaDios(h, d),
      hechos: [...d.hechos].sort((a, b) => b.i - a.i || b.anio - a.anio).slice(0, 3).sort((a, b) => a.anio - b.anio).map((x) => lineaHechoDios(h, d, x)),
      tinta: tintaDe(d.nombre),
      vive: d.vive,
    }));
}

/** Huella de los dioses (para medir que dos mundos no se repiten): esfera, si vive y su leyenda por clase. */
export function huellaDioses(ds: readonly DiosPrevio[]): Map<string, number> {
  const m = new Map<string, number>();
  const add = (k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const d of ds) {
    add(`d:${d.esfera}:${d.vive ? 1 : 0}:${d.santuarios.length}`);
    for (const x of d.hechos) add(`h:${x.k}:${d.esfera}`);
  }
  return m;
}
