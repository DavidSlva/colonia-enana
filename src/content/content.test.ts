import { describe, expect, it } from "vitest";
import { SKILLS } from "../core/people/api";
import { FACETS, FEARS } from "../core/people/data";
import { AFINIDAD, DUREZAS, RITMOS } from "./director";
import { TEMPERAMENTOS } from "./tradicion";
import { EVENTOS_ERA1 as SOLO_ERA1 } from "./events-era1";
import { METAS_ERA1 as METAS_SOLO_ERA1 } from "./goals";
import { EVENTOS_ASENTAMIENTO, METAS_ASENTAMIENTO } from "./asentamiento";

// Las validaciones cubren las plantillas de todas las eras (AUD5-07: el Asentamiento suma las suyas).
const EVENTOS_ERA1 = [...SOLO_ERA1, ...EVENTOS_ASENTAMIENTO];
const METAS_ERA1 = [...METAS_SOLO_ERA1, ...METAS_ASENTAMIENTO];
import { PISTAS } from "./hints";
import * as ERAS_CONTENT from "./eras";
import { ESFERAS_DEF, SENALES, VALOR_DE_FAMILIA, VALOR_DE_TONO } from "./tradicion";
import { VALUES } from "../core/people/data";
import {
  ESFERAS,
  LIMITES,
  MOMENTOS,
  ROLES,
  VARIABLES_LIBRES,
  VARIABLES_ROL,
  type Condicion,
  type Efecto,
  type FiltroActor,
  type Rol,
} from "./types";

const VAR_RE = /\{([^{}]*)\}/g;

/** Errores de variables en un texto: mal formadas, desconocidas o de un rol no declarado. */
function variableErrors(text: string, roles: readonly Rol[], where: string): string[] {
  const errs: string[] = [];
  const stripped = text.replace(VAR_RE, "");
  if (/[{}]/.test(stripped)) errs.push(`${where}: llave suelta en «${text}»`);
  for (const [, v] of text.matchAll(VAR_RE)) {
    const dot = v.split(".");
    if (dot.length === 2) {
      const [rol, campo] = dot;
      if (!(ROLES as readonly string[]).includes(rol)) errs.push(`${where}: rol desconocido {${v}}`);
      else if (!roles.includes(rol as Rol)) errs.push(`${where}: usa {${v}} pero no declara el actor ${rol}`);
      if (!(VARIABLES_ROL as readonly string[]).includes(campo)) errs.push(`${where}: campo desconocido {${v}}`);
    } else if (dot.length === 1) {
      if (!(VARIABLES_LIBRES as readonly string[]).includes(v)) errs.push(`${where}: variable desconocida {${v}}`);
    } else errs.push(`${where}: variable mal formada {${v}}`);
  }
  return errs;
}

function lengthError(text: string, max: number, where: string): string[] {
  return text.length > max ? [`${where}: ${text.length} > ${max} caracteres`] : [];
}

const eventIds = new Set(EVENTOS_ERA1.map((e) => e.id));
const metaIds = new Set(METAS_ERA1.map((m) => m.id));
const pistaIds = new Set(PISTAS.map((p) => p.id));
const facetIds = new Set(FACETS.map((f) => f.id));
const fearIds = new Set(FEARS.map((f) => f.id));
const valueIds = new Set(VALUES.map((v) => v.id));

function filtroErrors(f: FiltroActor, declared: readonly Rol[], where: string): string[] {
  const errs: string[] = [];
  if (f.oficio && !(SKILLS as readonly string[]).includes(f.oficio.id)) errs.push(`${where}: oficio ${f.oficio.id}`);
  if (f.rasgo && !facetIds.has(f.rasgo.id)) errs.push(`${where}: rasgo ${f.rasgo.id} no está en FACETS`);
  if (f.miedo && !fearIds.has(f.miedo)) errs.push(`${where}: miedo ${f.miedo} no está en FEARS`);
  if (f.relacion && !declared.includes(f.relacion.con)) errs.push(`${where}: relación con rol no elegido antes`);
  return errs;
}

function condErrors(cs: readonly Condicion[], where: string): string[] {
  const errs: string[] = [];
  for (const c of cs) {
    if ("ocurrio" in c && !eventIds.has(c.ocurrio)) errs.push(`${where}: evento ${c.ocurrio} no existe`);
    if ("noOcurrio" in c && !eventIds.has(c.noOcurrio)) errs.push(`${where}: evento ${c.noOcurrio} no existe`);
    if ("cumplido" in c && !metaIds.has(c.cumplido)) errs.push(`${where}: meta ${c.cumplido} no existe`);
    if ("noCumplido" in c && !metaIds.has(c.noCumplido)) errs.push(`${where}: meta ${c.noCumplido} no existe`);
    if ("hayColono" in c) errs.push(...filtroErrors(c.hayColono, [], where));
  }
  return errs;
}

function efectoErrors(es: readonly Efecto[], roles: readonly Rol[], where: string): string[] {
  const errs: string[] = [];
  const usaRol = (r: string, campo: string) => {
    if ((ROLES as readonly string[]).includes(r) && !roles.includes(r as Rol)) errs.push(`${where}: ${campo} usa el rol ${r} sin declararlo`);
  };
  for (const e of es) {
    if ("a" in e) usaRol(e.a, `efecto ${e.tipo}`);
    if (e.tipo === "relacion") usaRol(e.b, "efecto relacion");
    if (e.tipo === "pensamiento" && e.otro) usaRol(e.otro, "efecto pensamiento");
    if (e.tipo === "animo") {
      errs.push(...lengthError(e.etiqueta, LIMITES.etiquetaAnimo, `${where} etiqueta`));
      errs.push(...variableErrors(e.etiqueta, roles, `${where} etiqueta`));
    }
    if (e.tipo === "encadenar") {
      const target = EVENTOS_ERA1.find((x) => x.id === e.evento);
      if (!target) errs.push(`${where}: encadena a ${e.evento}, que no existe`);
      if (e.enDias[0] > e.enDias[1]) errs.push(`${where}: rango de días invertido`);
    }
    if (e.tipo === "encargo" && !metaIds.has(e.id)) errs.push(`${where}: encargo ${e.id} no existe`);
    if (e.tipo === "recursoAzar" && e.min > e.max) errs.push(`${where}: min > max`);
    if (e.tipo === "valorCultura" && !valueIds.has(e.valor)) errs.push(`${where}: valor ${e.valor} no está en VALUES`);
  }
  return errs;
}

describe("validador de variables", () => {
  it("detecta variables malas", () => {
    expect(variableErrors("{a.nombre} y {cantidad}", ["a"], "x")).toEqual([]);
    expect(variableErrors("{b.nombre}", ["a"], "x")).toHaveLength(1); // rol no declarado
    expect(variableErrors("{a.apodo}", ["a"], "x")).toHaveLength(1); // campo desconocido
    expect(variableErrors("{d.nombre}", ["a"], "x").length).toBeGreaterThan(0); // rol inexistente
    expect(variableErrors("{nombre}", [], "x")).toHaveLength(1); // libre desconocida
    expect(variableErrors("{a.nombre", ["a"], "x")).toHaveLength(1); // llave suelta
    expect(variableErrors("{a.b.c}", ["a"], "x")).toHaveLength(1); // mal formada
  });
});

describe("contenido: eventos de la era 1", () => {
  it("tiene al menos 40 plantillas con ids únicos y de las cinco familias", () => {
    expect(EVENTOS_ERA1.length).toBeGreaterThanOrEqual(40);
    expect(eventIds.size).toBe(EVENTOS_ERA1.length);
    const familias = new Set(EVENTOS_ERA1.map((e) => e.familia));
    expect([...familias].sort()).toEqual(["arrebato", "natural", "personal", "social", "subsuelo"]);
    for (const e of EVENTOS_ERA1) expect(e.id).toMatch(/^[a-z0-9_]+$/);
  });

  /**
   * Cimiento 16 (ramas fuego-texto y fuego-texto-2): una plantilla que puede salir sin hoguera encendida no habla de un
   * fuego que no existe. Se arma lo que la colonia leería sin hoguera (primeraVez, si no sinFuego, si no lo de siempre;
   * opciones, resultados, crónicas y etiquetas de ánimo) y nada nombra el fuego. Las que pueden salir en la era 1 (las del
   * paso al Bronce salen con el horno de fundir ya en pie: su humo existe).
   */
  it("cimiento 16: sin hoguera encendida, ninguna plantilla habla de fuego", () => {
    const FUEGO_RE = /\b(fuegos?|hogueras?|humos?|brasas?|lumbre|fogatas?|rescoldos?)\b/i;
    // Donde el fuego es metáfora o es el tema mismo de la carta (no "un fuego que no existe").
    const PERMITIDO: Readonly<Record<string, readonly string[]>> = {
      arrebato_inicio: ["Un fuego en las manos"], // el arrebato del artista
      era_crisis_fuego: ["*"], // la crisis es que el combustible no alcanza: el fuego es el tema
      // "No había fuego" lo dice justamente sin él.
      social_noche_de_cuentos: ["No había fuego"],
    };
    const errs: string[] = [];
    const todas = [...EVENTOS_ERA1, ...ERAS_CONTENT.EVENTOS_ERAS.filter((e) => e.eras.includes(1))];
    for (const e of todas) {
      const ok = PERMITIDO[e.id] ?? [];
      if (ok.includes("*")) continue;
      const sf = e.sinFuego;
      const pv = e.primeraVez;
      const et = (l: string) => sf?.etiquetas?.[l] ?? l;
      const textos: [string, string][] = [
        ["título", sf?.titulo ?? e.titulo],
        ["texto", sf?.texto ?? e.texto],
        ["causa", sf?.causa ?? e.causa],
        ["crónica", sf?.cronica ?? e.cronica],
        ...((pv ? [["título 1.ª", pv.titulo ?? ""], ["texto 1.ª", pv.texto ?? ""], ["crónica 1.ª", pv.cronica ?? ""]] : []) as [string, string][]),
        ...(e.efectos ?? []).flatMap((f): [string, string][] => (f.tipo === "animo" ? [["ánimo", et(f.etiqueta)]] : [])),
      ];
      for (const [i, o] of (e.opciones ?? []).entries()) {
        const so = sf?.opciones?.[i];
        textos.push([`opción ${i}`, so?.texto ?? o.texto], [`resultado ${i}`, so?.resultado ?? o.resultado], [`crónica ${i}`, so?.cronica ?? o.cronica ?? ""]);
        for (const f of o.efectos) if (f.tipo === "animo") textos.push([`ánimo ${i}`, et(f.etiqueta)]);
      }
      for (const [k, t] of textos) {
        let limpio = t;
        for (const x of ok) limpio = limpio.split(x).join("");
        if (FUEGO_RE.test(limpio)) errs.push(`${e.id} ${k}: «${t}»`);
      }
    }
    expect(errs).toEqual([]);
  });

  it("textos dentro de los límites y variables bien formadas", () => {
    const errs: string[] = [];
    for (const e of EVENTOS_ERA1) {
      const roles = (e.actores ?? []).map((a) => a.rol);
      const w = e.id;
      errs.push(...lengthError(e.titulo, LIMITES.titulo, `${w} título`));
      errs.push(...lengthError(e.texto, LIMITES.texto, `${w} texto`));
      errs.push(...lengthError(e.causa, LIMITES.causa, `${w} causa`));
      errs.push(...lengthError(e.cronica, LIMITES.cronica, `${w} crónica`));
      for (const [k, t] of [["título", e.titulo], ["texto", e.texto], ["causa", e.causa], ["crónica", e.cronica]] as const)
        errs.push(...variableErrors(t, roles, `${w} ${k}`));
      const pv = e.primeraVez;
      if (pv) {
        if (pv.titulo) errs.push(...lengthError(pv.titulo, LIMITES.titulo, `${w} título (primera vez)`), ...variableErrors(pv.titulo, roles, `${w} título 1.ª`));
        if (pv.texto) errs.push(...lengthError(pv.texto, LIMITES.texto, `${w} texto (primera vez)`), ...variableErrors(pv.texto, roles, `${w} texto 1.ª`));
        if (pv.cronica) errs.push(...lengthError(pv.cronica, LIMITES.cronica, `${w} crónica (primera vez)`), ...variableErrors(pv.cronica, roles, `${w} crónica 1.ª`));
      }
      const sf = e.sinFuego;
      if (sf) {
        for (const [k, t, lim] of [["título", sf.titulo, LIMITES.titulo], ["texto", sf.texto, LIMITES.texto], ["causa", sf.causa, LIMITES.causa], ["crónica", sf.cronica, LIMITES.cronica]] as const)
          if (t) {
            errs.push(...lengthError(t, lim, `${w} ${k} (sin fuego)`), ...variableErrors(t, roles, `${w} ${k} sin fuego`));
            if (/fuego|hoguera|humo|brasa/i.test(t.replace("No había fuego", ""))) errs.push(`${w}: el texto sin fuego habla de fuego: «${t}»`);
          }
        for (const [k, so] of Object.entries(sf.opciones ?? {})) {
          if (!e.opciones?.[Number(k)]) errs.push(`${w}: sinFuego.opciones[${k}] no es una opción`);
          if (so.texto) errs.push(...lengthError(so.texto, LIMITES.opcion, `${w} opción ${k} (sin fuego)`), ...variableErrors(so.texto, roles, `${w} opción ${k} sin fuego`));
          for (const t of [so.resultado, so.cronica]) if (t) errs.push(...lengthError(t, LIMITES.resultado, `${w} resultado ${k} (sin fuego)`), ...variableErrors(t, roles, `${w} resultado ${k} sin fuego`));
        }
        const animos = [...(e.efectos ?? []), ...(e.opciones ?? []).flatMap((o) => o.efectos)].flatMap((f) => (f.tipo === "animo" ? [f.etiqueta] : []));
        for (const [de, a] of Object.entries(sf.etiquetas ?? {})) {
          if (!animos.includes(de)) errs.push(`${w}: sinFuego.etiquetas «${de}» no es la etiqueta de ningún ánimo`);
          errs.push(...lengthError(a, LIMITES.etiquetaAnimo, `${w} etiqueta (sin fuego)`));
        }
      }
      // Lo que se repite no dice "primera": eso va en primeraVez (REV-P2).
      if (e.enfriamiento > 0 && !e.condiciones.some((c) => "noOcurrio" in c && c.dias === undefined && c.noOcurrio === e.id))
        for (const t of [e.titulo, e.texto, e.cronica]) if (/\bprimer[ao]?\b/i.test(t) && !/primero/i.test(t)) errs.push(`${w}: dice «primera» y se repite: «${t}»`);
      for (const [i, o] of (e.opciones ?? []).entries()) {
        errs.push(...lengthError(o.texto, LIMITES.opcion, `${w} opción ${i}`));
        errs.push(...lengthError(o.resultado, LIMITES.resultado, `${w} resultado ${i}`));
        errs.push(...variableErrors(o.texto, roles, `${w} opción ${i}`));
        errs.push(...variableErrors(o.resultado, roles, `${w} resultado ${i}`));
        if (o.cronica) errs.push(...lengthError(o.cronica, LIMITES.resultado, `${w} crónica ${i}`), ...variableErrors(o.cronica, roles, `${w} crónica ${i}`));
      }
    }
    expect(errs).toEqual([]);
  });

  it("lo que se eligió entra a la crónica en pasado (REV6-07)", () => {
    // Formas en presente que delatan una línea de carta escrita para el momento ("se oyen", "hay caras", "mira hacia").
    const PRESENTE = /\b(se oyen|hay caras|tiene aprendices|mira hacia|ya le hablan|no lo olvida|se queda|se encierra|se guarda lo|descansa con|vuelve al|desde hoy|esta noche|hoy no|se turnan|se raciona|se ahorra|se arman|se marcan|se hace como|ganan la|escuchan a|comen más|nadie hace|pasa la fiebre|pasa los días|empieza a|enseña de|no le perdona|ya no se hablan|duerme|siguen siendo|sigue cambiando|queda para|es de todos|tiene un altar|tiene una boca)\b/i;
    const errs: string[] = [];
    const { EVENTOS_ERAS } = ERAS_CONTENT;
    for (const e of [...EVENTOS_ERA1, ...EVENTOS_ERAS])
      for (const [i, o] of (e.opciones ?? []).entries()) {
        const t = o.cronica ?? o.resultado;
        if (PRESENTE.test(t)) errs.push(`${e.id} opción ${i}: «${t}»`);
      }
    expect(errs).toEqual([]);
  });

  it("actores, condiciones, efectos y cadenas son coherentes", () => {
    const errs: string[] = [];
    for (const e of EVENTOS_ERA1) {
      const roles: Rol[] = [];
      for (const a of e.actores ?? []) {
        if (roles.includes(a.rol)) errs.push(`${e.id}: rol ${a.rol} repetido`);
        errs.push(...filtroErrors(a.filtro, roles, `${e.id} actor ${a.rol}`));
        if (a.elegir === "mas_habil" && !a.oficioClave) errs.push(`${e.id}: mas_habil sin oficioClave`);
        roles.push(a.rol);
      }
      errs.push(...condErrors(e.condiciones, e.id));
      for (const m of e.modPeso ?? []) errs.push(...condErrors(m.si, `${e.id} modPeso`));
      errs.push(...efectoErrors(e.efectos ?? [], roles, e.id));
      for (const o of e.opciones ?? []) {
        errs.push(...efectoErrors(o.efectos, roles, `${e.id} opción`));
        errs.push(...condErrors(o.requiere ?? [], `${e.id} requiere`));
      }
      if (!e.efectos && !e.opciones?.length) errs.push(`${e.id}: sin efectos ni opciones`);
      if (e.efectos && e.opciones?.length) errs.push(`${e.id}: tiene efectos y opciones a la vez`);
      if ((e.opciones?.length ?? 0) > 3) errs.push(`${e.id}: más de 3 opciones no caben en el teléfono`);
      if ((e.gravedad === "buena" || e.gravedad === "neutra") && e.costo !== 0) errs.push(`${e.id}: buena/neutra con costo`);
      if ((e.gravedad === "mala" || e.gravedad === "amenaza") && e.costo <= 0) errs.push(`${e.id}: mala sin costo`);
      if (!e.soloEncadenado && e.condiciones.length === 0) errs.push(`${e.id}: sin causa (condiciones vacías)`);
    }
    // Todo evento soloEncadenado debe tener quien lo encadene.
    const encadenados = new Set<string>();
    for (const e of EVENTOS_ERA1)
      for (const ef of [...(e.efectos ?? []), ...(e.opciones ?? []).flatMap((o) => o.efectos)])
        if (ef.tipo === "encadenar") encadenados.add(ef.evento);
    for (const e of EVENTOS_ERA1) if (e.soloEncadenado && !encadenados.has(e.id)) errs.push(`${e.id}: nadie lo encadena`);
    expect(errs).toEqual([]);
  });
});

describe("contenido: opciones posibles (REV3-01)", () => {
  /** ¿La lista de condiciones garantiza la condición `r`? (mismo `m` con un umbral igual o más exigente, o idéntica). */
  function implica(cs: readonly Condicion[], r: Condicion): boolean {
    if (!("m" in r)) return cs.some((c) => JSON.stringify(c) === JSON.stringify(r));
    return cs.some((c) => {
      if (!("m" in c) || c.m !== r.m || !!c.porColono !== !!r.porColono) return false;
      const lo = (x: { op: string; v: number }) => (x.op === ">" ? x.v + 1 : x.op === ">=" || x.op === "==" ? x.v : -Infinity);
      const hi = (x: { op: string; v: number }) => (x.op === "<" ? x.v - 1 : x.op === "<=" || x.op === "==" ? x.v : Infinity);
      return lo(c) >= lo(r) && hi(c) <= hi(r);
    });
  }

  it("toda carta con opciones ofrece al menos 2 en cualquier estado en que puede salir", () => {
    // El arrebato salía con 3 de mineral y pedía 6: con 3 a 5 la única respuesta era "No hay mineral para eso"
    // (el mismo enano perdió "la obra de su vida" 82 veces en un siglo). Una carta con una sola salida no es
    // una decisión: o la condición de la plantilla garantiza lo que pide la opción, o hay otra opción real.
    const errs: string[] = [];
    for (const e of EVENTOS_ERA1) {
      if (!e.opciones) continue;
      const posibles = e.opciones.filter((o) => (o.requiere ?? []).every((r) => implica(e.condiciones, r)));
      if (posibles.length < 2)
        errs.push(`${e.id}: con sus condiciones puede salir con ${posibles.length} opción(es) posible(s): ${posibles.map((o) => o.texto).join(" / ")}`);
    }
    expect(errs).toEqual([]);
  });

  it("el detector encuentra el arrebato de antes (3 de mineral para una opción de 6)", () => {
    const viejo = [{ m: "mineral", op: ">=", v: 3 }] as Condicion[];
    expect(implica(viejo, { m: "mineral", op: ">=", v: 6 })).toBe(false);
    expect(implica([{ m: "mineral", op: ">=", v: 6 }], { m: "mineral", op: ">=", v: 6 })).toBe(true);
    expect(implica([{ m: "comida", op: ">", v: 5 }], { m: "comida", op: ">=", v: 4 })).toBe(true);
  });
});

describe("contenido: encargos e hitos", () => {
  it("unos 20, ids únicos, textos cortos y referencias válidas", () => {
    expect(METAS_ERA1.length).toBeGreaterThanOrEqual(20);
    expect(metaIds.size).toBe(METAS_ERA1.length);
    const errs: string[] = [];
    for (const m of METAS_ERA1) {
      expect(m.id).toMatch(m.clase === "hito" ? /^hito_/ : /^enc_/);
      errs.push(...lengthError(m.titulo, LIMITES.metaTitulo, `${m.id} título`));
      errs.push(...lengthError(m.descripcion, LIMITES.metaDescripcion, `${m.id} descripción`));
      errs.push(...lengthError(m.cronica, LIMITES.cronica, `${m.id} crónica`));
      for (const t of [m.titulo, m.descripcion, m.cronica]) errs.push(...variableErrors(t, [], m.id));
      if (m.pista && !pistaIds.has(m.pista)) errs.push(`${m.id}: pista ${m.pista} no existe`);
      errs.push(...condErrors(m.disponible, m.id));
      if (m.meta.tipo === "sostener") errs.push(...condErrors(m.meta.si, `${m.id} meta`));
      errs.push(...efectoErrors(m.recompensa, [], `${m.id} recompensa`));
      for (const r of m.recompensa) if ("a" in r && r.a !== "todos") errs.push(`${m.id}: la recompensa no tiene actores`);
    }
    expect(errs).toEqual([]);
    // La era sale por los medidores (fase 5): ningún hito es "de salida" de la era, y cada era tiene los suyos.
    expect(METAS_ERA1.filter((m) => m.categoria === "era")).toEqual([]);
    for (const era of [1, 2]) expect(METAS_ERA1.filter((m) => m.clase === "hito" && m.eras.includes(era)).length, `hitos de la era ${era}`).toBeGreaterThanOrEqual(4);
    expect(EVENTOS_ERA1.filter((e) => e.eras.includes(2) && !e.eras.includes(1)).length).toBeGreaterThanOrEqual(5);
  });
});

describe("contenido: pistas", () => {
  it("ids únicos, textos cortos, disparador válido", () => {
    expect(PISTAS.length).toBeGreaterThanOrEqual(20);
    expect(pistaIds.size).toBe(PISTAS.length);
    const errs: string[] = [];
    for (const p of PISTAS) {
      errs.push(...lengthError(p.texto, LIMITES.pista, p.id));
      errs.push(...variableErrors(p.texto, [], p.id));
      if (!p.momento && !p.si?.length) errs.push(`${p.id}: sin disparador`);
      if (p.momento && !(MOMENTOS as readonly string[]).includes(p.momento)) errs.push(`${p.id}: momento ${p.momento}`);
      errs.push(...condErrors(p.si ?? [], p.id));
    }
    expect(errs).toEqual([]);
  });
});

describe("contenido: director", () => {
  it("ritmos y durezas con ids únicos y valores sanos", () => {
    expect(new Set(RITMOS.map((r) => r.id)).size).toBe(RITMOS.length);
    expect(new Set(DUREZAS.map((d) => d.id)).size).toBe(DUREZAS.length);
    for (const r of RITMOS) {
      expect(r.ciclo.length === 4 || !!r.plana).toBe(true);
      expect(r.minEntreAmenazas).toBeGreaterThanOrEqual(r.minEntreMalas);
    }
    for (const d of DUREZAS) expect(d.adaptMin).toBeLessThan(d.adaptMax);
    // Ningún evento puede costar más que el presupuesto máximo razonable de la era 1 en la dureza más alta.
    expect(Math.max(...EVENTOS_ERA1.map((e) => e.costo))).toBeLessThanOrEqual(40);
  });
});

describe("contenido: tradición oral y espíritus", () => {
  it("señales, esferas y valores válidos", () => {
    const errs: string[] = [];
    for (const [id, esfera] of Object.entries(SENALES)) {
      if (!eventIds.has(id)) errs.push(`SENALES: ${id} no es un evento`);
      if (!(ESFERAS as readonly string[]).includes(esfera)) errs.push(`SENALES: esfera ${esfera}`);
    }
    expect(ESFERAS_DEF.map((e) => e.id)).toEqual([...ESFERAS]);
    for (const v of [...Object.values(VALOR_DE_TONO), ...Object.values(VALOR_DE_FAMILIA).flatMap((m) => Object.values(m))])
      if (!valueIds.has(v)) errs.push(`valor ${v} no está en VALUES`);
    expect(errs).toEqual([]);
  });

  it("{relato} solo en eventos que piden un relato, y hay de cada tipo", () => {
    const errs: string[] = [];
    for (const e of EVENTOS_ERA1) {
      const textos = [e.titulo, e.texto, e.causa, e.cronica, ...(e.opciones ?? []).flatMap((o) => [o.texto, o.resultado])];
      if (textos.some((t) => t.includes("{relato}")) && !e.condiciones.some((c) => "relatos" in c)) errs.push(`${e.id}: usa {relato} sin condición relatos`);
      const efs = [...(e.efectos ?? []), ...(e.opciones ?? []).flatMap((o) => o.efectos)];
      if (efs.some((f) => f.tipo === "fijarRelato") && !e.condiciones.some((c) => "relatos" in c)) errs.push(`${e.id}: fijarRelato sin relato`);
    }
    expect(errs).toEqual([]);
    expect(EVENTOS_ERA1.filter((e) => e.condiciones.some((c) => "relatos" in c)).length).toBeGreaterThanOrEqual(5);
    expect(EVENTOS_ERA1.filter((e) => e.id.startsWith("espiritu_")).length).toBeGreaterThanOrEqual(5);
  });
});

describe("afinidades del director (cultura, gente y espíritus)", () => {
  it("usan plantillas, valores, rasgos y temperamentos que existen", () => {
    const errs: string[] = [];
    const ids = new Set(EVENTOS_ERA1.map((e) => e.id));
    const values = new Set(VALUES.map((v) => v.id));
    const facets = new Set(FACETS.map((f) => f.id));
    const tempers = new Set<string>(TEMPERAMENTOS.map((t) => t.id));
    for (const [id, af] of Object.entries(AFINIDAD)) {
      if (!ids.has(id)) errs.push(`${id}: no es una plantilla`);
      for (const v of Object.keys(af.valores ?? {})) if (!values.has(v)) errs.push(`${id}: valor ${v}`);
      for (const f of Object.keys(af.rasgos ?? {})) if (!facets.has(f)) errs.push(`${id}: rasgo ${f}`);
      if (af.temperamento && !tempers.has(af.temperamento)) errs.push(`${id}: temperamento ${af.temperamento}`);
    }
    expect(errs).toEqual([]);
    // La mayoría de lo que hace la gente tiene afinidad (si no, todas las colonias se parecen).
    const human = EVENTOS_ERA1.filter((e) => /^(personal|social|tradicion|espiritu|arrebato)_/.test(e.id));
    expect(human.filter((e) => AFINIDAD[e.id]).length).toBeGreaterThanOrEqual(Math.floor(human.length * 0.7));
  });
});
