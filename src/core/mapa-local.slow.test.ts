/**
 * Prueba lenta (`npm run test:lento`): el lugar cambia de verdad qué se puede hacer (condición de la fase 4).
 *
 * Diez lugares (cuatro armados a mano y seis celdas de mundos generados, src/core/testing/lugares.ts), jugados 5 años
 * con ocho semillas por la estrategia simple y por la adaptada al lugar (src/core/testing/estrategia.ts). Se exige:
 *  - que los lugares difieran de forma clara (qué se excava, mineral, cuánto aprieta el invierno, qué se pudre), con
 *    las dos semillas de siempre;
 *  - que la estrategia simple sufra justo donde la tarjeta del lugar avisa agua escasa o frío largo, y viva holgada
 *    donde no. Donde avisa se mide con la suma de las ocho semillas (decisión de David del 2026-12-25, "Vamos con la 1
 *    y la 3"; docs/decisiones.md): hambre o sed en la mitad de las semillas o más, o el invierno de la simple con la
 *    mitad o menos de lo que guarda la adaptada, sumando todas (la regla de `squeezed` de testing/estrategia.ts sobre
 *    el agregado), y la simple con menos que la adaptada en la suma. Donde no avisa, en ninguna semilla pasa hambre;
 *  - que la adaptada viva en todos, sin hambre, en cada semilla;
 *  - que la comida tenga techo (un año de comida por enano, más lo que el saber deja de pudrir: foodCeiling);
 *  - que la tarjeta diga lo que pasa: más zarpazos donde marca más peligro, y lo que se pudre donde avisa calor y humedad.
 * Los números de una corrida están en docs/decisiones.md ("Mapa local según el lugar" y "El lugar aprieta"). La versión
 * rápida está en lugar-aprieta.test.ts.
 */
import { describe, it, expect } from "vitest";
import { playSite, foodCeiling, answerThirst, SMALL_SITE, suffered, squeezed, hungerDeaths as hunger, type SiteRun } from "./testing/estrategia";
import { REAL_SITE } from "./testing/estrategia";
import { CONTRAST_SITES, REAL_CELLS, realSite } from "./testing/lugares";
import { aspectLevels } from "./world";
import type { SiteParams } from "./world/site";
import { parte, principal, compartir, tomar } from "./testing/reparto";

/** Las semillas de siempre (cada lugar en su parte del grupo "lugar"; las usan también las pruebas que comparan lugares). */
const SEEDS = [5, 2026];
/**
 * Seis semillas más por lugar (grupo "mas", una parte por lugar), para medir "la simple sufre donde la tarjeta avisa"
 * con la suma de las ocho y no semilla por semilla (decisión de David del 2026-12-25: con dos semillas la montaña caía
 * en el borde de "la mitad o menos" en una de cada tres o cuatro corridas, y el desierto por un día).
 */
const MAS_SEEDS = [1, 2, 3, 4, 6, 7];
const YEARS = 5;
interface Runs {
  site: SiteParams;
  simple: SiteRun[];
  adapted: SiteRun[];
}
const runs = new Map<string, Runs>();

function line(name: string, kind: string, seed: number, r: SiteRun): string {
  return (
    `${name.padEnd(14)} ${kind} semilla ${String(seed).padStart(4)}: ${r.alive} vivos, ${r.births} nacidos, muertes ${JSON.stringify(r.deaths)}, ` +
    `comida ${r.food} (por año ${r.foodByYear.join("/")}; mínima en invierno ${r.minWinterFood} (por cabeza ${r.minWinterPerHead.toFixed(1)}); días sin comida ${r.famineDays}; se pudrió ${r.spoiled}), ` +
    `huertos ${r.farms} (${r.farmsDry} secos), zarpazos ${r.attacks}, piedra ${r.stone}, mineral ${r.ore}, ` +
    `excavado ${JSON.stringify(r.mined)}${r.extinctAt !== null ? `, EXTINTA en el año ${r.extinctAt.toFixed(2)}` : ""} (${Math.round(r.ms / 1000)} s)`
  );
}

const sum = (rs: SiteRun[], f: (r: SiteRun) => number) => rs.reduce((a, r) => a + f(r), 0);
const SITES: [string, () => SiteParams][] = [
  ...Object.entries(CONTRAST_SITES).map(([n, s]) => [`a mano: ${n}`, () => s] as [string, () => SiteParams]),
  ...Object.keys(REAL_CELLS).map((n) => [`mundo: ${n}`, () => realSite(n as keyof typeof REAL_CELLS)] as [string, () => SiteParams]),
];

/**
 * Las corridas de un lugar: las de este archivo, o las que dejó su parte (partes/mapa-local.lugar-*.slow.test.ts,
 * src/core/testing/reparto.ts), que corre en otro núcleo.
 */
function runsOf(name: string): Runs {
  const done = runs.get(name);
  if (done) return done;
  const r = tomar("lugar", name, () => playRuns(name));
  compartir("lugar", name, r);
  runs.set(name, r);
  return r;
}

/**
 * Las corridas de un lugar, hechas una sola vez y antes de cualquier expect: las pruebas de abajo las comparten y no
 * dependen del orden ni de que la prueba de cada lugar haya pasado.
 */
function playRuns(name: string): Runs {
  const done = runs.get(name);
  if (done) return done;
  const site = SITES.find(([n]) => n === name)![1]();
  const r: Runs = { site, simple: [], adapted: [] };
  for (const seed of SEEDS) {
    const s = playSite(seed, site, YEARS, false);
    const a = playSite(seed, site, YEARS, true);
    console.log(`${line(name, "simple  ", seed, s)}\n${line(name, "adaptada", seed, a)}`);
    r.simple.push(s);
    r.adapted.push(a);
  }
  runs.set(name, r);
  return r;
}

/** Las seis semillas más de un lugar (grupo "mas"): las de este archivo, o las que dejó su parte. */
const masRuns = new Map<string, Runs>();
function masOf(name: string): Runs {
  const done = masRuns.get(name);
  if (done) return done;
  const r = tomar("mas", name, () => {
    const site = SITES.find(([n]) => n === name)![1]();
    const out: Runs = { site, simple: [], adapted: [] };
    for (const seed of MAS_SEEDS) {
      const s = playSite(seed, site, YEARS, false);
      const a = playSite(seed, site, YEARS, true);
      console.log(`${line(name, "simple  ", seed, s)}\n${line(name, "adaptada", seed, a)}`);
      out.simple.push(s);
      out.adapted.push(a);
    }
    return out;
  });
  compartir("mas", name, r);
  masRuns.set(name, r);
  return r;
}

/** ¿La tarjeta avisa agua escasa o frío largo? */
function isHard(site: SiteParams): boolean {
  const lv = aspectLevels(site);
  return lv.agua <= 1 || lv.frio === 3;
}

/**
 * Lo que se pide en cada semilla: la adaptada vive, sin hambre y con 10 o más; la comida no pasa su techo; la adaptada
 * no sufre; donde la tarjeta no avisa, la simple tampoco.
 */
function checkSeeds(name: string, r: Runs, seeds: number[]): void {
  seeds.forEach((seed, i) => {
    const a = r.adapted[i];
    expect(a.extinctAt, `${name} semilla ${seed}`).toBeNull();
    expect(hunger(a), `${name} semilla ${seed}`).toBe(0);
    expect(a.alive, `${name} semilla ${seed}`).toBeGreaterThanOrEqual(10);
    // Techo de la comida: un año por enano, subido por lo que el saber deja de pudrir (foodCeiling).
    for (const x of [r.simple[i], a]) expect(x.food, `${name} semilla ${seed}, keepPct ${x.keep}`).toBeLessThanOrEqual(foodCeiling(x.alive, x.keep));
  });
  if (!isHard(r.site)) expect(r.simple.map(suffered), `simple en ${name}`).toEqual(seeds.map(() => false));
  expect(r.adapted.map(suffered), `adaptada en ${name}`).toEqual(seeds.map(() => false));
}

describe("el lugar cambia qué se puede hacer (5 años, estrategia simple y adaptada)", () => {
  for (const [name] of parte("lugar", SITES, ([n]) => n))
    it(`${name}: la adaptada vive; la simple sufre solo donde la tarjeta avisa (semillas ${SEEDS.join(" y ")})`, () => {
      const r = runsOf(name);
      console.log(`${name}: tarjeta ${JSON.stringify(aspectLevels(r.site))} → ${isHard(r.site) ? "duro" : "holgado"}`);
      checkSeeds(name, r, SEEDS);
    }, 900_000);

  for (const [name] of parte("mas", SITES, ([n]) => n))
    it(`${name}: lo mismo en ${MAS_SEEDS.length} semillas más (${MAS_SEEDS.join(", ")})`, () => {
      checkSeeds(name, masOf(name), MAS_SEEDS);
    }, 1_800_000);

  // Donde la tarjeta avisa, la simple sufre, con las ocho semillas juntas (decisión de David del 2026-12-25, "Vamos con
  // la 1 y la 3"). Antes se pedía en una de dos semillas, y "menos que la adaptada" en cada una: la montaña quedaba en
  // 0,51 de media frente a "la mitad o menos" y fallaba en una de cada tres o cuatro corridas, y el desierto, semilla 5,
  // por 132 contra 130 un solo día. El umbral no cambia: la mitad o menos, ahora sobre la suma; y hambre o sed en la
  // mitad de las semillas o más (antes, una de dos).
  if (principal())
    for (const [name] of SITES)
      it(`${name}: donde la tarjeta avisa, la simple sufre (suma de ${SEEDS.length + MAS_SEEDS.length} semillas)`, () => {
        const o = runsOf(name);
        const m = masOf(name);
        if (!isHard(o.site)) return;
        const simple = [...o.simple, ...m.simple];
        const adapted = [...o.adapted, ...m.adapted];
        const sMin = sum(simple, (x) => x.minWinterFood);
        const aMin = sum(adapted, (x) => x.minWinterFood);
        // Hambre, o sed (lo que la tarjeta avisa con agua escasa), en cada semilla.
        const hurt = simple.filter((x) => suffered(x) || (x.deaths["sed"] ?? 0) > 0).length;
        console.log(
          `${name}: simple / adaptada, mínima en invierno ${simple.map((x, i) => `${x.minWinterFood}/${adapted[i].minWinterFood}`).join(", ")}; ` +
            `suma ${sMin}/${aMin} = ${(sMin / Math.max(1, aMin)).toFixed(2)}; con hambre o sed ${hurt} de ${simple.length}`,
        );
        expect(hurt * 2 >= simple.length || sMin * 2 <= aMin, `simple en ${name}: ${hurt} de ${simple.length} con hambre o sed, invierno ${sMin}/${aMin}`).toBe(true);
        expect(sMin, `simple en ${name}, suma de la mínima en invierno`).toBeLessThan(aMin);
      }, 2_400_000);

  if (principal()) it("los lugares difieren de forma significativa", () => {
    const g = (n: string) => runsOf(`a mano: ${n}`).simple;
    const mined = (n: string, mat: string) => sum(g(n), (r) => r.mined[mat] ?? 0);
    // Geología: cada lugar excava su propia piedra; la tundra ígnea no tiene esquisto, el bosque no tiene basalto.
    expect(mined("tundra", "basalto") + mined("tundra", "obsidiana") + mined("tundra", "granito")).toBeGreaterThan(0);
    expect(mined("bosque", "basalto")).toBe(0);
    expect(mined("desierto", "arenisca") + mined("desierto", "lutita")).toBeGreaterThan(0);
    expect(mined("selva", "toba") + mined("selva", "caliza")).toBeGreaterThan(0);
    // El mineral sigue a la geología: la roca ígnea da más que la sedimentaria (que da hulla, no mineral).
    expect(sum(g("tundra"), (r) => r.ore)).toBeGreaterThan(sum(g("desierto"), (r) => r.ore));
    // El clima: el invierno aprieta más en la tundra que en la selva (sin invierno).
    expect(sum(g("selva"), (r) => r.minWinterFood)).toBeGreaterThan(sum(g("tundra"), (r) => r.minWinterFood));
  });

  if (principal()) it("la tarjeta dice lo que pasa: peligro y comida que se pudre", () => {
    // Peligro: los zarpazos de fieras crecen con el nivel de ⚔️ de la tarjeta (promedio por nivel, ambas estrategias).
    const byLevel = new Map<number, number[]>();
    for (const r of SITES.map(([n]) => runsOf(n))) {
      const lv = aspectLevels(r.site).peligro;
      const l = byLevel.get(lv) ?? [];
      for (const x of [...r.simple, ...r.adapted]) l.push(x.attacks);
      byLevel.set(lv, l);
    }
    const levels = [...byLevel.keys()].sort();
    const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    console.log(`zarpazos por nivel de peligro: ${levels.map((k) => `${k}: ${mean(byLevel.get(k)!).toFixed(1)}`).join(", ")}`);
    for (let k = 1; k < levels.length; k++) expect(mean(byLevel.get(levels[k])!)).toBeGreaterThan(mean(byLevel.get(levels[k - 1])!));
    expect(mean(byLevel.get(0) ?? [0])).toBeLessThan(2);
    // Se pudre: en la selva caliente y húmeda se pierde más de lo que queda guardado; con la helada, menos.
    const real = (n: string) => runsOf(`mundo: ${n}`);
    for (const x of real("selva").simple) expect(x.spoiled).toBeGreaterThan(x.food);
    const keep = (n: string) => sum(real(n).adapted, (x) => x.food) / sum(real(n).adapted, (x) => x.spoiled + x.food);
    expect(keep("tundra")).toBeGreaterThan(keep("selva"));
  });
});

/**
 * REV4-04: el mismo juicio en el tamaño del juego (128×128×10, 7 fundadores; en el mapa real el agua está más lejos:
 * mediana de 18 casillas en los lugares secos). 3 años, una semilla, los cuatro lugares del mundo.
 */
// Fase 6b: la sed no frustra. La simple con una respuesta mínima (tocar "Abrir camino al agua" en la carta) no pierde
// a nadie por sed en 3 años; la simple sin tocar nada sufre, pero no se extingue antes del año 1.
describe("la sed no frustra (3 años, estrategia simple)", () => {
  for (const name of parte("sed", ["desierto", "pradera_seca"] as const))
    it(`mundo: ${name}`, () => {
      const site = realSite(name);
      for (const seed of SEEDS) {
        const tap = playSite(seed, site, 3, false, SMALL_SITE, answerThirst);
        const none = playSite(seed, site, 3, false);
        console.log(`${line(`sed: ${name}`, "un toque ", seed, tap)}\n${line(`sed: ${name}`, "nada    ", seed, none)}`);
        expect(tap.deaths["sed"] ?? 0, `${name} ${seed} con un toque`).toBe(0);
        expect(none.extinctAt === null || none.extinctAt >= 1, `${name} ${seed} sin tocar: extinta en ${none.extinctAt}`).toBe(true);
        expect(none.deaths["sed"] ?? 0, `${name} ${seed} sin tocar sufre`).toBeGreaterThan(0);
      }
    }, 900_000);
});

describe("en el mapa del juego (128×128×10, 7 fundadores, 3 años)", () => {
  for (const name of parte("real", ["desierto", "tundra", "selva", "bosque"] as const))
    it(`${name}: la adaptada vive sin hambre; la simple sufre solo donde la tarjeta avisa`, () => {
      const site = realSite(name);
      const lv = aspectLevels(site);
      const hard = lv.agua <= 1 || lv.frio === 3;
      const s = playSite(5, site, 3, false, REAL_SITE);
      const a = playSite(5, site, 3, true, REAL_SITE);
      console.log(`${line(`real: ${name}`, "simple  ", 5, s)}\n${line(`real: ${name}`, "adaptada", 5, a)}`);
      expect(a.extinctAt).toBeNull();
      expect(hunger(a)).toBe(0);
      expect(suffered(a)).toBe(false);
      // Fase 6f: donde la tarjeta avisa, la misma regla que arriba (squeezed); donde no, la simple no pasa hambre.
      if (hard) expect(squeezed(s, a), `simple en ${name}`).toBe(true);
      else expect(suffered(s), `simple en ${name}`).toBe(false);
    }, 900_000);
});
