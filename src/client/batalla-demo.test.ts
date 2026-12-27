/**
 * Las demos de la guerra, parte 4 (`?demo=batalla&caso=muro|tunel`), parte 6 (`caso=mina`) y parte 7 (`caso=jefe`): arrancan y pasa lo que
 * dicen, sin consola.
 */
import { KArma, kitsDe } from "../tres/kit-era";
import { describe, it, expect } from "vitest";
import { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { registerSystems } from "../core/systems";
import { defensaOf } from "../core/defensa";
import { BATALLA, Papel } from "../content/batalla";
import { demoBatalla } from "./batalla-demo";

function partida(seed: number): Sim {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists: 12 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  m.version++;
  registerSystems(sim, { events: { director: false, goals: false }, eras: false, dificultad: "calmo" } as Parameters<typeof registerSystems>[1]);
  return sim;
}

describe("demo de organizar en paz", () => {
  it("paz: tres escuadras organizadas en paz salen al campo con su papel, su práctica y quien persigue; no guarda encima", () => {
    const sim = partida(9);
    expect(demoBatalla(sim, "paz")).toMatch(/organizaste en paz/);
    const d = defensaOf(sim)!;
    expect(d.mil.activa).toBe(true);
    expect(d.mil.esc.length).toBe(3);
    expect(d.mil.n).toBe(1);
    const b = d.choqueVivo!.bat!;
    expect(b.eGr).toBeDefined();
    expect(b.ePa).toContain(Papel.Golpe);
    expect(b.ePa).toContain(Papel.Cuidadores);
    expect(b.ePe).toContain(1);
    expect(b.eGr!.some((g) => g === 3)).toBe(true);
    for (let k = 0; k < 400 && d.choqueVivo; k++) sim.step();
  }, 60_000);
});

describe("demos de la guerra, parte 4", () => {
  it("muro: en una partida en Calmo la demo pasa a Clásico, tapia la boca y rompen un muro", () => {
    const sim = partida(7);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dichos.push(t), say(t));
    expect(demoBatalla(sim, "muro")).toMatch(/tapiada/);
    const d = defensaOf(sim)!;
    expect(d.dif).toBe("clasico");
    for (let k = 0; k < BATALLA.topeTicks + 10 && d.choqueVivo; k++) sim.step();
    expect(dichos.some((t) => /rompieron el muro/.test(t))).toBe(true);
  }, 60_000);

  it("tunel: en Desquiciado, mandan cavar y a las horas bajan por la escalera nueva", () => {
    const sim = partida(8);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dichos.push(t), say(t));
    expect(demoBatalla(sim, "tunel")).toMatch(/mandó cavar/);
    for (let k = 0; k < 300 && !dichos.some((t) => /abrieron un túnel/.test(t)); k++) sim.step();
    expect(dichos.some((t) => /abrieron un túnel/.test(t))).toBe(true);
  }, 60_000);

  it("mina (parte 6): en Desquiciado se oye el pico, los nuestros cavan la contramina y les hunden el túnel antes de que abran", () => {
    const sim = partida(8);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dichos.push(t), say(t));
    expect(demoBatalla(sim, "mina")).toMatch(/cortarles el túnel/);
    expect(dichos.some((t) => /^Se oyó picar la roca/.test(t))).toBe(true);
    for (let k = 0; k < 2 * 1200 && !dichos.some((t) => /hundieron el techo/.test(t)); k++) sim.step();
    expect(dichos.some((t) => /hundieron el techo/.test(t))).toBe(true);
    expect(dichos.some((t) => /abrieron un túnel/.test(t))).toBe(false);
  }, 60_000);

  it("jefe: en Desquiciado llega un jefe astuto con nombre que ya vino, finge que huye y al irse se dice por qué", () => {
    const sim = partida(9);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dichos.push(t), say(t));
    expect(demoBatalla(sim, "jefe")).toMatch(/los guía/);
    const d = defensaOf(sim)!;
    expect(d.dif).toBe("caotico");
    expect(dichos.some((t) => /^Los guía .+: dicen que es astuto/.test(t) && /Ya vino una vez y perdió esa vez/.test(t))).toBe(true);
    for (let k = 0; k < BATALLA.topeTicks + 10 && d.choqueVivo; k++) sim.step();
    expect(dichos.some((t) => /«¡Atrás, atrás!»/.test(t))).toBe(true);
    for (let k = 0; k < 3 * BATALLA.topeTicks && !dichos.some((t) => /^Lo que hicieron/.test(t)); k++) sim.step();
    expect(dichos.some((t) => /^Lo que hicieron los de la demo \(su jefe, .+, el astuto\): fingieron que huían/.test(t))).toBe(true);
  }, 60_000);
});

describe("demo de los cabos que no siguen la huida fingida (cabo suelto de la parte 7)", () => {
  it("jefe-veteranos: el mismo jefe astuto finge, y los cabos que ya lo vieron frenan y lo dicen", () => {
    const sim = partida(11);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dichos.push(t), say(t));
    expect(demoBatalla(sim, "jefe-veteranos")).toMatch(/ya le vieron fingir/);
    const d = defensaOf(sim)!;
    expect(d.fc).toBe(1);
    expect(d.fv.length).toBeGreaterThan(0);
    for (let k = 0; k < BATALLA.topeTicks + 10 && d.choqueVivo; k++) sim.step();
    expect(dichos.some((t) => /«¡Atrás, atrás!»/.test(t))).toBe(true);
    expect(dichos.some((t) => /^No los siguieron: .+ ya había visto ese ardid\.$/.test(t))).toBe(true);
  }, 60_000);
});

describe("demo de la guerra de cada era (parte 8)", () => {
  it("era: `?demo=batalla&caso=era&era=5&ellos=6` arma la batalla con esas eras, sus tiradores y la línea de quién va adelante", () => {
    const sim = partida(10);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dichos.push(t), say(t));
    expect(demoBatalla(sim, "era:5:6")).toMatch(/Pólvora/);
    const d = defensaOf(sim)!;
    const b = d.choqueVivo!.bat!;
    expect(b.er).toEqual([5, 6]);
    expect(b.ti!.some((t, u) => b.lado[u] === 1 && t === 2)).toBe(true);
    expect(dichos.some((t) => /una era adelante/.test(t))).toBe(true);
    // La vista (parte 8): cada lado con lo de su era en la foto; los nuestros en escuadras de escudos, lanzas y tiro.
    const v = d.vistaBatalla()!;
    expect(v.er).toEqual([5, 6]);
    const kits = kitsDe(v);
    const nos = [...kits.values()].filter((k) => k.lado === 0), ellos = [...kits.values()].filter((k) => k.lado === 1);
    expect(nos.length).toBeGreaterThan(0);
    expect(ellos.length).toBeGreaterThan(0);
    expect(nos.every((k) => k.era === 5) && ellos.every((k) => k.era === 6)).toBe(true);
    expect(ellos.some((k) => k.arma === KArma.Fusil)).toBe(true);
    expect(nos.some((k) => k.arma === KArma.Arcabuz || k.arma === KArma.Pica)).toBe(true);
    for (let k = 0; k < 200 && d.choqueVivo; k++) sim.step();
  }, 60_000);
});
