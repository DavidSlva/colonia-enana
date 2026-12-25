/**
 * La historia por hilos (mejoras 1 y 3 de "pulir la historia", 2026-12-25): la causa de cada hecho guardada desde su
 * carta (bloque FORMAT 2, el 1 carga), la bestia que vuelve contada como un solo hilo con su causa y su conteo, lo de
 * importancia máxima nunca fuera del Relato, la caída como último hilo (sin capítulo de cero almas ni hito celebrado)
 * y los sucesos que abren y cierran. Lo de las semillas reales está en hilos.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { People } from "../people/people";
import { HechoStore } from "./store";
import { cronicaOf } from ".";
import { HechoTipo } from "./api";
import { caidaDe } from "../historia/caida";
import { obrasOf } from "../systems/obras";

function partida(seed = 7): Sim {
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 8 });
  registerSystems(sim);
  return sim;
}

function dias(sim: Sim, n: number): void {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
}

function matar(sim: Sim, p: number, causa: string): void {
  const pe = sim.people as People;
  pe.killHook!(pe.agentOf[p], causa);
}

function relatoEntero(sim: Sim): string {
  const cr = cronicaOf(sim)!;
  return cr
    .chapters()
    .map((c) => cr.relato(c.id).paragraphs.map((p) => p.text).join("\n"))
    .join("\n\n");
}

describe("la causa de cada hecho", () => {
  it("la carta que se muestra deja su causa en el hecho del mismo tick, y se ve en el Registro", () => {
    const sim = partida();
    dias(sim, 2);
    const cr = cronicaOf(sim)!;
    cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "prueba:hilo", x: "Algo pasó en la galería." });
    sim.addCard({ title: "Algo", text: "Algo pasó.", options: [], source: "prueba:hilo", cause: "La roca estaba floja." });
    const v = cr.facts({ kinds: [HechoTipo.Otro], limit: 500 }).find((h) => h.text.text.includes("Algo pasó en la galería"));
    expect(v?.causa).toBe("La roca estaba floja.");
    // Y al revés: la carta primero, el hecho después en el mismo tick.
    sim.addCard({ title: "Otra", text: "Otra.", options: [], source: "prueba:hilo2", cause: "Había agua detrás." });
    cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "prueba:hilo2", x: "Se mojó la pared." });
    const v2 = cr.facts({ kinds: [HechoTipo.Otro], limit: 500 }).find((h) => h.text.text.includes("Se mojó la pared"));
    expect(v2?.causa).toBe("Había agua detrás.");
    // Una carta que espera no pasa al tick siguiente.
    sim.addCard({ title: "Sola", text: "Sola.", options: [], source: "prueba:hilo3", cause: "Nadie." });
    dias(sim, 1);
    cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "prueba:hilo3", x: "Otro día." });
    expect(cr.facts({ kinds: [HechoTipo.Otro], limit: 500 }).find((h) => h.text.text.includes("Otro día"))?.causa).toBeUndefined();
  });

  it("el bloque FORMAT 1 (sin causas) carga, y el 2 guarda y vuelve igual", () => {
    const st = new HechoStore();
    st.push({ t: 10, k: HechoTipo.Otro, i: 2, s: "a:b", x: "Uno." });
    st.push({ t: 20, k: HechoTipo.Otro, i: 2, s: "a:c", x: "Dos.", w: "Por esto." });
    const b2 = st.toBlob();
    expect(b2.f).toBe(2);
    const back = HechoStore.fromBlob(JSON.parse(JSON.stringify(b2)));
    expect(back.get(1).w).toBe("Por esto.");
    expect(back.get(0).w).toBeUndefined();
    const b1 = JSON.parse(JSON.stringify(b2));
    b1.f = 1;
    delete b1.w;
    const viejo = HechoStore.fromBlob(b1);
    expect(viejo.len).toBe(2);
    expect(viejo.get(1).w).toBeUndefined();
    expect(viejo.get(1).x).toBe("Dos.");
  });

  it("guardar y seguir es igual a no guardar, con causas guardadas", () => {
    const a = partida(11);
    dias(a, 2);
    const cr = cronicaOf(a)!;
    cr.record({ t: a.tick, k: HechoTipo.Otro, i: 3, s: "prueba:c", x: "Se partió la roca." });
    a.addCard({ title: "Roca", text: "Roca.", options: [], source: "prueba:c", cause: "Nadie apuntaló." });
    const b = loadSim(saveSim(a));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(a));
    dias(a, 3);
    dias(b, 3);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(relatoEntero(b)).toBe(relatoEntero(a));
  });
});

describe("contar por hilos", () => {
  it("la bestia que entra muchas veces y mata es un hilo: se nombra, se cuenta y se dice por qué vino", () => {
    const sim = partida(5);
    // (Caos en tres) La colonia ahora pide sola su primera hoguera: la carta y su hecho son una entrada más en la
    // crónica, y el índice del hecho (la clave con que se elige la entrada de la causa en H_CAUSA) se corre. Con eso
    // salía "La causa: la trajo…", en minúscula. Se veta la hoguera pedida al empezar (como el No de la carta; igual
    // que obras, enfermeria y salas): la prueba pide la misma frase de antes, sin tocar la semilla.
    obrasOf(sim)!.hogNo = 2_000_000_000;
    const cr = cronicaOf(sim)!;
    dias(sim, 3);
    cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "bestia:desperto", x: "Gojok despertó y miró hacia la colonia." });
    for (let v = 1; v <= 12; v++) {
      dias(sim, 2);
      const x = v === 1 ? "Gojok entró en la colonia por primera vez." : `Gojok volvió a entrar en la colonia (vez ${v}).`;
      cr.record({ t: sim.tick, k: HechoTipo.Otro, i: v === 1 ? 2 : 1, s: "bestia:llegada", x });
      if (v === 1) sim.addCard({ title: "Gojok", text: "Entró.", options: [], source: "bestia:llegada", cause: "La trajo el humo de los hornos." });
      if (v === 6) cr.record({ t: sim.tick, k: HechoTipo.Ataque, i: 2, a: 1, s: "Gojok", n: 2 });
    }
    dias(sim, 1);
    const muerto = 1;
    matar(sim, muerto, "sus heridas");
    dias(sim, 1);
    const txt = relatoEntero(sim);
    expect(txt).toContain("Gojok");
    expect(txt).toContain("La trajo el humo de los hornos");
    expect(txt).toContain(sim.names[muerto].split(" ")[0]);
    // Las entradas sin sangre van juntas, con su número (no once frases ni el silencio).
    expect(txt).toMatch(/Gojok volvió a entrar|Entró \S+ más|Después volvió/);
    expect((txt.match(/Gojok volvió a entrar en la colonia \(vez/g) ?? []).length).toBe(0);
    // El hilo dice que sigue abierto (la colonia vive y Gojok no murió).
    expect(txt).toMatch(/volvería|seguía rondando|cuándo volvería|todavía andaba cerca/);
  });

  it("los sucesos que abren y cierran (caos/sorpresas.ts) se cuentan juntos, de la apertura al cierre", () => {
    const sim = partida(6);
    const cr = cronicaOf(sim)!;
    dias(sim, 2);
    const t0 = sim.tick;
    cr.record({ t: t0, k: HechoTipo.Otro, i: 2, s: "caos:suda", n: t0, x: "La pared del nivel 2 empezó a sudar." });
    dias(sim, 4);
    cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "prueba:otra", x: "Algo sin relación pasó en la boca." });
    dias(sim, 4);
    cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "caos:suda:cierra", n: t0, x: "La pared reventó y el agua bajó." });
    dias(sim, 1);
    const ch = cr.chapters().at(-1)!;
    const ps = cr.relato(ch.id).paragraphs.map((p) => p.text);
    const p = ps.find((q) => q.includes("empezó a sudar"));
    expect(p).toBeDefined();
    expect(p).toContain("reventó");
    expect(p).not.toContain("sin relación");
  });

  it("lo de importancia máxima nunca queda fuera del Relato, aunque el año esté lleno", () => {
    const sim = partida(3);
    const cr = cronicaOf(sim)!;
    dias(sim, 2);
    const filas: number[] = [];
    for (let k = 0; k < 14; k++) {
      dias(sim, 1);
      cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: `prueba:grande${k}`, x: `Pasó la cosa grande número ${k}.` });
      filas.push(cr.store.len - 1);
    }
    dias(sim, 1);
    const ch = cr.chapters().at(-1)!;
    const contados = cr.contados(ch.id);
    const txt = cr.relato(ch.id).paragraphs.map((p) => p.text).join(" ");
    for (let k = 0; k < 14; k++) expect(txt).toContain(`cosa grande número ${k}`);
    for (const r of filas) expect(contados.has(r)).toBe(true);
  });

  it("los nacimientos salen del Relato y van en una línea al final del capítulo", () => {
    const sim = partida(9);
    dias(sim, 2);
    const cr = cronicaOf(sim)!;
    cr.record({ t: sim.tick, k: HechoTipo.Nacimiento, i: 2, a: 2, b: 3 });
    dias(sim, 1);
    const ch = cr.chapters().at(-1)!;
    const ps = cr.relato(ch.id).paragraphs.map((p) => p.text);
    const conNombre = ps.findIndex((p) => p.includes(sim.names[2].split(" ")[0]) && /naci/.test(p));
    expect(conNombre).toBeGreaterThan(0);
  });

});

describe("la caída", () => {
  it("es el último hilo: sin capítulo de cero almas, sin hito celebrado ese día, con el primero y el último", () => {
    const sim = partida(13);
    dias(sim, 3);
    const cr = cronicaOf(sim)!;
    const pe = sim.people as People;
    const vivos: number[] = [];
    for (let p = 0; p < pe.count; p++) if (pe.deathTick[p] === 0) vivos.push(p);
    for (let k = 0; k < vivos.length; k++) {
      matar(sim, vivos[k], "hambre");
      if (k === vivos.length - 1) cr.record({ t: sim.tick, k: HechoTipo.Hito, i: 3, s: "meta:invierno", x: "La colonia sobrevivió a su primer invierno." });
      sim.step();
    }
    expect(sim.agents.alive).toBe(0);
    dias(sim, 20);
    const chs = cr.chapters();
    const txt = relatoEntero(sim);
    const ultimo = vivos[vivos.length - 1];
    expect(txt).not.toContain("sobrevivió a su primer invierno");
    expect(txt).toContain(sim.names[ultimo].split(" ")[0]);
    expect(txt).toMatch(/fue (el|la) últim|(El|La) últim[oa] fue/);
    expect(txt).not.toMatch(/con cero almas|daba techo a nadie|\b0 almas/);
    // Ningún capítulo empieza después de la última muerte.
    const fin = Math.max(...vivos.map((p) => pe.deathTick[p] - 1));
    for (const c of chs) expect(c.fromTick).toBeLessThanOrEqual(fin);
    // La ruina de la partida siguiente lo cuenta igual.
    const caida = cr.caida();
    expect(caida && caida.length).toBeTruthy();
    expect(caidaDe(sim).relato).toBe(caida!.join(" "));
  });
});
