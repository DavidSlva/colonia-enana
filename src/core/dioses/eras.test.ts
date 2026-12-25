/**
 * MD7 · esferas por era (docs/diseno.md, fila MD7 de "Fase 10: tramos paralelos y sus contratos"; decisión "MD7:
 * esferas por era" de docs/decisiones.md). Lo que la ficha pide: `ESFERAS` crece sin cambiar el reparto de hoy (la
 * tradición de una semilla de hoy es la misma), un dios de la fragua despierta junto a la fundición con su causa, y un
 * dios dormido vuelve. Hierro, Gremios y Pólvora todavía no están en ERAS: su era se pone a mano (`fijarEraDioses`).
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { Rng } from "../rng";
import { registerSystems } from "../systems";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import { worldCase } from "../testing/guardado";
import { generateWorld } from "../world/gen";
import { generateSpirits, loreOf } from "../lore";
import { People } from "../people";
import { SKILLS } from "../people/api";
import { vistaOf } from "../systems/vista";
import { leyesOf } from "../sociedad/leyes";
import { OBJ_EDADES, publicarEdad } from "../edades/api";
import { ESFERAS, ESFERAS_BASE, LIMITES, type EsferaDeEra } from "../../content/types";
import { ESFERAS_DEF } from "../../content/tradicion";
import { DIOS_ESFERAS, DIOSES_MD7 } from "../../content/dioses";
import { DIOSES_BLOB, DIOSES_ERAS_STREAM } from "./api";
import { DiosesEstado } from "./estado";
import { diosesOf } from "./index";
import { prepararDios, sostener } from "./testkit";
import { ESFERAS_ERA, fijarEraDioses, PODER_POR_ERA } from "./eras";

const DIA = TICKS_PER_DAY;
const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
};

function partida(seed: number) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, c.register);
  const st = c.newState?.();
  return {
    sim,
    step: (dias: number, cada?: (s: Sim) => void) => {
      for (let t = 0; t < dias * DIA; t++) {
        if (sim.tick % DIA === 0) {
          c.daily?.(sim, st);
          cada?.(sim);
        }
        sim.step();
      }
    },
  };
}

/** Una casilla libre cerca del primer colono (y la siguiente, para no repetir). */
function libre(sim: Sim, salto = 0): number {
  const m = sim.map;
  const a0 = sim.agents.pos[0];
  let n = 0;
  for (let r = 2; r < 14; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = m.xOf(a0) + dx, y = m.yOf(a0) + dy;
        if (!m.inBounds(x, y, m.zOf(a0))) continue;
        const i = m.idx(x, y, m.zOf(a0));
        if (m.tiles[i] === Tile.Open && m.marks[i] === 0 && !vistaOf(sim)?.ocupa(i) && n++ === salto) return i;
      }
  return -1;
}

/** Pone un objeto de las eras (como si lo hubiera hecho su tramo). */
function ponerObra(sim: Sim, t: number, salto: number): number {
  const vi = vistaOf(sim)!;
  const pos = libre(sim, salto);
  vi.objs.push({ t, pos, n: 0, p: -1, d: sim.tick });
  (vi as unknown as { rehacerOcupadas(): void }).rehacerOcupadas();
  return pos;
}

/** Todos los adultos creyentes y con `oficio` como su mejor oficio. */
function creyentesDe(sim: Sim, oficio: string): void {
  const lo = loreOf(sim)!;
  const pe = sim.people as People;
  const k = SKILLS.indexOf(oficio as (typeof SKILLS)[number]);
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead || ag.nameId[a] < 0) continue;
    const p = ag.nameId[a];
    lo.setDevotion(p, 90);
    pe.skill[p * SKILLS.length + k] = 20;
  }
}

const esferaDe = (sim: Sim, e: number) => ESFERAS[loreOf(sim)!.st.spirits[e].es[0]];
const espirituDe = (sim: Sim, esf: EsferaDeEra) => loreOf(sim)!.st.spirits.findIndex((s) => s.es[0] === ESFERAS.indexOf(esf));

describe("MD7 · ESFERAS crece sin cambiar el reparto de hoy", () => {
  it("las cuatro esferas nuevas van al final y las viejas no cambian de índice", () => {
    expect(ESFERAS.slice(0, ESFERAS_BASE)).toEqual(["piedra", "fuego", "muerte", "profundidad", "agua", "hongos", "oscuridad", "cielo", "montana", "sueno"]);
    expect(ESFERAS.slice(ESFERAS_BASE)).toEqual(["fragua", "juramento", "oficio", "letra"]);
    expect(ESFERAS_ERA.map((d) => d.esfera)).toEqual(ESFERAS.slice(ESFERAS_BASE));
    expect(ESFERAS_DEF.map((d) => d.id)).toEqual([...ESFERAS]);
  });

  it("la tradición de una semilla de hoy es la misma (espíritus y mundo, huellas de antes de MD7)", () => {
    const a: unknown[] = [];
    for (let s = 1; s <= 40; s++) a.push(generateSpirits(new Rng(s, "espiritus")));
    expect(fnv(JSON.stringify(a))).toBe("43571984");
    for (let s = 1; s <= 40; s++) for (const sp of generateSpirits(new Rng(s, "espiritus"))) for (const e of sp.es) expect(e).toBeLessThan(ESFERAS_BASE);
    expect(fnv(JSON.stringify(generateWorld(2026)))).toBe("adce69bc");
  });

  it("los textos de las esferas nuevas caben y no levantan muertos", () => {
    for (const d of ESFERAS_ERA) {
      const t = DIOS_ESFERAS[d.esfera];
      for (const s of [t.ofensa, t.ofensaTarjeta, t.senal, t.dobleFilo, t.castigo.aviso]) expect(s.length, s).toBeLessThanOrEqual(LIMITES.causa);
      for (const s of [t.favor.texto, t.castigo.texto, t.milagro.texto]) expect(s.length, s).toBeLessThanOrEqual(LIMITES.texto);
      expect(JSON.stringify(t).toLowerCase()).not.toMatch(/levant|resucit|se alza/);
    }
    for (const s of Object.values(DIOSES_MD7.animo)) expect(s.length).toBeLessThanOrEqual(LIMITES.etiquetaAnimo);
    expect(DIOSES_MD7.naceTitulo.length).toBeLessThanOrEqual(LIMITES.titulo);
  });
});

describe("MD7 · antes del Bronce no pasa nada nuevo", () => {
  it("con un dios despierto en el Asentamiento: sin espíritu nuevo, sin su flujo, el bloque sigue en FORMAT 1 y el poder no suma era", () => {
    const p = partida(2026);
    const e = prepararDios(p.sim, { esfera: "fuego" });
    p.step(34, (s) => {
      if (!diosesOf(s)!.despierto(e)) sostener(s, e);
    });
    const mod = diosesOf(p.sim)!;
    expect(mod.despierto(e)).toBe(true);
    expect(loreOf(p.sim)!.st.spirits.length).toBe(3);
    expect(p.sim.rngs.has(DIOSES_ERAS_STREAM)).toBe(false);
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(p.sim.saveHooks.get(DIOSES_BLOB)!())));
    expect(o.f).toBe(1);
    expect("nacidos" in o).toBe(false);
    expect(mod.poder(e).causas.some((c) => c.texto.startsWith("Era:"))).toBe(false);
  }, 120_000);

  it("un bloque de FORMAT 1 carga", () => {
    const s = new DiosesEstado();
    const buf = new TextEncoder().encode(JSON.stringify({ ...s, f: 1, nacidos: undefined })).buffer as ArrayBuffer;
    expect(DiosesEstado.deserialize(buf).nacidos).toEqual([]);
  });
});

describe("MD7 · la fragua", () => {
  it("nace con el Bronce junto al horno de fundir y despierta con su causa; su ofensa es el molde mojado", () => {
    const p = partida(2026);
    const sim = p.sim;
    fijarEraDioses(sim, 2);
    const horno = ponerObra(sim, OBJ_EDADES.hornoFundir, 0);
    creyentesDe(sim, "artesania");
    p.step(2);
    const e = espirituDe(sim, "fragua");
    expect(e).toBeGreaterThanOrEqual(3);
    expect(esferaDe(sim, e)).toBe("fragua");
    expect(sim.rngs.has(DIOSES_ERAS_STREAM)).toBe(true);
    expect(sim.cards.some((c) => c.source === "dios:nace:fragua" && c.lugar === horno)).toBe(true);
    const mod = diosesOf(sim)!;
    expect(mod.despierto(e)).toBe(false);
    expect(mod.faltas().some((f) => f.espiritu === e)).toBe(true);
    p.step(32, () => creyentesDe(sim, "artesania"));
    expect(mod.despierto(e)).toBe(true);
    const d = mod.diosDe(e)!;
    expect(d.origen).toBe("nuevo");
    const acto = mod.st.actos.find((a) => a.k === "despierta" && a.dios === e)!;
    expect(acto.cadena.map((c) => c.causa).join(" ")).toContain("horno de fundir");
    expect(mod.altarDe(e)?.pos).toBe(horno);
    const pw = mod.poder(e);
    expect(pw.causas.find((c) => c.texto === "Era: Bronce")?.n).toBe(PODER_POR_ERA);
    expect(pw.causas.some((c) => c.texto === "El horno de fundir")).toBe(true);
    // La ofensa: lo que publica la fundición.
    publicarEdad(sim, { k: "colada:molde_mojado", tick: sim.tick, persona: 0, casilla: horno, ciudad: 0, causa: "Coló en un molde mojado." });
    expect(d.ofensas.some((o) => o.k === "fragua")).toBe(true);
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(sim.saveHooks.get(DIOSES_BLOB)!())));
    expect(o.f).toBe(2);
    expect(o.nacidos[0][1]).toBe(e);
  }, 120_000);

  it("guardar a mitad (nacido, sin despertar) y seguir es igual a no guardar", () => {
    const c = worldCase(7, 0, []);
    const a = new Sim(c.sim);
    registerSystems(a, c.register);
    fijarEraDioses(a, 2);
    ponerObra(a, OBJ_EDADES.hornoFundir, 0);
    const paso = (s: Sim) => {
      if (s.tick % DIA === 0) creyentesDe(s, "artesania");
      s.step();
    };
    while (a.tick < 10 * DIA + 77) paso(a);
    expect(espirituDe(a, "fragua")).toBeGreaterThanOrEqual(3);
    const b = loadSim(saveSim(a));
    registerSystems(b, { ...c.register, world: undefined });
    fijarEraDioses(b, 2); // la era a mano no se guarda (en el juego la da erasOf)
    expect(stateHash(b)).toBe(stateHash(a));
    while (a.tick < 40 * DIA) {
      paso(a);
      paso(b);
    }
    expect(diosesOf(a)!.despierto(espirituDe(a, "fragua"))).toBe(true);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(new Uint8Array(saveSim(b))).toEqual(new Uint8Array(saveSim(a)));
  }, 300_000);
});

describe("MD7 · el juramento, el oficio y la letra (era puesta a mano)", () => {
  it("nacen con su era y su obra; sus ofensas son el voto roto, el secreto perdido y lo escrito mojado", () => {
    const p = partida(2026);
    const sim = p.sim;
    fijarEraDioses(sim, 5);
    ponerObra(sim, OBJ_EDADES.hornoFundir, 0);
    ponerObra(sim, OBJ_EDADES.yunque, 1);
    const archivo = ponerObra(sim, OBJ_EDADES.archivo, 2);
    const le = leyesOf(sim)!;
    le.leyes.push({ id: le.leyes[0]?.id ?? ("ronda" as never), v: 0, desde: sim.tick, quien: "", causa: "" } as never);
    le.piedra = libre(sim, 3);
    p.step(2);
    const mod = diosesOf(sim)!;
    const ids: Record<string, number> = {};
    for (const esf of ["fragua", "juramento", "oficio", "letra"] as EsferaDeEra[]) {
      ids[esf] = espirituDe(sim, esf);
      expect(ids[esf], esf).toBeGreaterThanOrEqual(3);
    }
    expect(loreOf(sim)!.st.spirits.length).toBe(7);
    expect(mod.poder(0).total).toBe(0); // dormido: sin poder
    // Se despiertan a mano (lo de esperar 30 días ya lo prueba la fragua).
    for (const esf of ["juramento", "oficio", "letra"]) mod.despertar(ids[esf], 5, mod.altarDe(ids[esf])!, false, [{ hecho: sim.tick, causa: "prueba" }]);
    expect(mod.poder(ids.letra).causas.find((c) => c.texto === "Era: Pólvora")?.n).toBe(PODER_POR_ERA * 4);
    // El juramento: un voto roto ante otro dios.
    const fuego = prepararDios(sim, { esfera: "fuego" });
    mod.despertar(fuego, 5, mod.altarDe(fuego)!, false);
    mod.ofenderDios(fuego, "voto", "Se rompió la promesa de un templo.", 0, -1, false);
    expect(mod.diosDe(ids.juramento)!.ofensas.some((o) => o.k === "juramento")).toBe(true);
    // El oficio: el gremio publica el secreto perdido con su último maestro (muerto) y no cuando cierra el taller (vivo).
    const vivoP = sim.agents.nameId[0];
    publicarEdad(sim, { k: "gremio:secreto", tick: sim.tick, persona: vivoP, casilla: -1, ciudad: 0, causa: "El gremio cerró su taller." });
    expect(mod.diosDe(ids.oficio)!.ofensas.length).toBe(0);
    publicarEdad(sim, { k: "gremio:secreto", tick: sim.tick, persona: 9999, casilla: -1, ciudad: 0, causa: "Murió el último que sabía templar." });
    expect(mod.diosDe(ids.oficio)!.ofensas.some((o) => o.k === "oficio")).toBe(true);
    // La letra: la tablilla mojada.
    publicarEdad(sim, { k: "tablilla:mojada", tick: sim.tick, persona: vivoP, casilla: archivo, ciudad: 0, causa: "El agua borró una tablilla cruda." });
    expect(mod.diosDe(ids.letra)!.ofensas.some((o) => o.k === "letra")).toBe(true);
    expect(mod.ofenderia("letra")).toContain(mod.nombre(ids.letra));
    // Los actos de las esferas nuevas corren sin romper nada.
    for (const esf of ["juramento", "oficio", "letra"] as EsferaDeEra[]) mod.darFavor(mod.diosDe(ids[esf])!, esf, [], -1);
    expect(mod.st.stats.favores).toBeGreaterThanOrEqual(3);
    p.step(1);
  }, 120_000);
});

describe("MD7 · un dios no muere: se duerme y vuelve", () => {
  it("el dios dormido vuelve a despertar, con la carta de la vuelta, y sigue siendo el mismo", () => {
    const p = partida(2026);
    const sim = p.sim;
    const e = prepararDios(sim, { esfera: "piedra" });
    p.step(34, (s) => {
      if (!diosesOf(s)!.despierto(e)) sostener(s, e);
    });
    const mod = diosesOf(sim)!;
    expect(mod.despierto(e)).toBe(true);
    const d = mod.diosDe(e)!;
    (mod as unknown as { dormir(d: unknown): void }).dormir(d);
    expect(mod.despierto(e)).toBe(false);
    const dormido = d.dormido;
    expect(dormido).toBeGreaterThan(0);
    const titulos: string[] = [];
    const add = sim.addCard.bind(sim);
    sim.addCard = ((c: Parameters<Sim["addCard"]>[0]) => (titulos.push(`${c.source}|${c.title}|${c.text}`), add(c))) as Sim["addCard"];
    p.step(34, (s) => sostener(s, e));
    expect(mod.despierto(e)).toBe(true);
    expect(mod.st.dioses.filter((x) => x.espiritu === e).length).toBe(1);
    expect(mod.diosDe(e)).toBe(d);
    expect(titulos.some((t) => t.startsWith(`dios:despierta|${mod.nombre(e)} vuelve|`) && t.includes("dormía desde el año"))).toBe(true);
    const acto = mod.st.actos.filter((a) => a.k === "despierta" && a.dios === e).pop()!;
    expect(acto.cadena[0].causa).toContain("un dios no muere");
  }, 120_000);
});
