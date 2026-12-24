/**
 * Fase 10, tramo 10h: sucesos raros y cadenas de las eras. Los otros tramos todavía no publican: las pruebas arman las
 * partidas publicando a mano por el canal del contrato (`publicarEdad`), como lo harán 10a a 10g.
 *  - Sin hechos publicados: ningún bloque ni flujo y la misma huella que sin el módulo.
 *  - Cada una de las siete cadenas se cuenta entera, con su "¿Por qué?" eslabón por eslabón y verdadero.
 *  - Calmo avisa antes y nunca mata; desquiciado puede matar; guardar a mitad y seguir es igual a no guardar.
 *  - "20 partidas de 30 años con las eras puestas a mano": cada una ve al menos 3 sucesos y una cadena de dos.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY, TICKS_PER_YEAR, TICKS_PER_SEASON } from "../calendar";
import { Rng } from "../rng";
import { worldCase, strategyCase, checkSaveResume } from "../testing/guardado";
import { publicarEdad, EDADES_RAREZAS_BLOB, EDADES_RAREZAS_STREAM, EDADES_CADENA_STREAM, type HechoEdad } from "./api";
import { rarezasEdadesOf, installRarezasEdades, type RegistroEdad } from "./rarezas";
import { CADENAS_EDADES, SUCESOS_EDADES, TX_EDADES, RITMO_RAREZAS_EDADES, ritmoRarezasEdades, AVISO_EDADES } from "../../content/rarezas-edades";
import { EDADES_POR_DIFICULTAD } from "../../content/edades";
import { People } from "../people";
import { Mat } from "../materials";
import { worldOf } from "../world";

const DAY = TICKS_PER_DAY;

function correr(sim: Sim, dias: number): void {
  for (let t = 0; t < dias * DAY; t++) sim.step();
}

/** Una partida de verdad con el mundo (clanes, visitas) y una dificultad. */
function partida(seed: number, dificultad?: "calmo" | "clasico" | "caotico") {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...(c.register ?? {}), ...(dificultad ? { dificultad } : {}) });
  correr(sim, 1);
  const mod = rarezasEdadesOf(sim)!;
  const cartas: RegistroEdad[] = [];
  mod.onCarta = (r) => {
    // Cada cláusula es verdad en el momento en que sale la carta.
    for (const c of r.clausulas) expect(c.ok(), `${r.id}:${r.des} «${c.t}»`).toBe(true);
    cartas.push(r);
  };
  const p0 = sim.agents.nameId[0];
  const i0 = sim.agents.pos[0];
  const pub = (k: HechoEdad, causa = "", persona = p0) => publicarEdad(sim, { k, tick: sim.tick, persona, casilla: i0, ciudad: 0, causa });
  return { sim, mod, cartas, pub, p0 };
}

describe("10h · sin hechos no pasa nada", () => {
  it("una partida en la que nadie publica no crea el bloque ni los flujos y su huella es la de sin el módulo", () => {
    for (const seed of [2026, 7]) {
      const hashes: number[] = [];
      for (const rarezasEdades of [undefined, false] as const) {
        const c = worldCase(seed, 0, []);
        const sim = new Sim(c.sim);
        registerSystems(sim, { ...(c.register ?? {}), ...(rarezasEdades === false ? { rarezasEdades } : {}) });
        const st = c.newState?.();
        for (let t = 0; t < 15 * DAY; t++) {
          if (sim.tick % DAY === 0) c.daily?.(sim, st);
          sim.step();
        }
        expect(sim.saveHooks.has(EDADES_RAREZAS_BLOB)).toBe(false);
        expect(sim.rngs.has(EDADES_RAREZAS_STREAM)).toBe(false);
        expect(sim.rngs.has(EDADES_CADENA_STREAM)).toBe(false);
        hashes.push(stateHash(sim));
      }
      expect(hashes[0], `semilla ${seed}`).toBe(hashes[1]);
    }
  }, 240_000);
});

describe("10h · el catálogo y el ritmo", () => {
  it("cada suceso tiene sus textos dentro de los topes, y los avisos y cadenas nombran sucesos que existen", () => {
    const ids = new Set(SUCESOS_EDADES.map((d) => d.id));
    expect(ids.size).toBe(SUCESOS_EDADES.length);
    for (const d of SUCESOS_EDADES) {
      expect(d.nombre.length, d.id).toBeLessThanOrEqual(32);
      expect(d.hecho.length > 0 || !!d.tras, d.id).toBe(true);
      if (d.tras) expect(ids.has(d.tras), d.id).toBe(true);
      const tx = TX_EDADES[d.id];
      expect(tx, d.id).toBeDefined();
      for (const t of Object.values(tx)) {
        expect(t.titulo.length).toBeLessThanOrEqual(32);
        expect(t.texto.length).toBeLessThanOrEqual(230);
      }
      if (d.peligro !== "ninguno" || d.invisible) expect(AVISO_EDADES[d.id], `aviso de ${d.id}`).toBeDefined();
    }
    expect(CADENAS_EDADES.length).toBe(7);
    for (const c of CADENAS_EDADES) {
      expect(c.pasos.length).toBeGreaterThanOrEqual(2);
      expect(c.cierre.length).toBeLessThanOrEqual(100);
      for (const p of c.pasos) if (p.s) expect(ids.has(p.s), `${c.id}: ${p.s}`).toBe(true);
    }
  });

  it("el ritmo sigue al juego desquiciado: calmo con aviso y sin muerte, clásico más seguido, desquiciado sin respiros", () => {
    const { calmo, clasico, caotico } = RITMO_RAREZAS_EDADES;
    expect(clasico.porMil).toBeGreaterThan(calmo.porMil);
    expect(caotico.porMil).toBeGreaterThan(clasico.porMil);
    expect(calmo.avisoDias).toBeGreaterThan(0);
    expect(calmo.mataPct).toBe(0);
    expect(calmo.dano).toBe("leve");
    expect(caotico.separacionDias).toBe(0);
    expect(caotico.dado).not.toBeNull();
    for (const r of [calmo, clasico, caotico]) expect(r.avisoInvisibleDias).toBeGreaterThanOrEqual(1);
    expect(calmo.cadenaMax).toBe(EDADES_POR_DIFICULTAD.calmo.cadenaMax);
    expect(ritmoRarezasEdades("desquiciado")).toBe(caotico);
  });
});

describe("10h · las siete cadenas, contadas enteras", () => {
  it("cada cadena se cierra con su capítulo y su «¿Por qué?» eslabón por eslabón", () => {
    const guion: Record<string, (x: ReturnType<typeof partida>) => void> = {
      bosque_humo: ({ sim, pub, mod }) => {
        pub("bosque:raleado", "se talaron 14 árboles del bosque de la leña dormida");
        pub("carbonera:sin_cuidar", "el carbonero fue a la fiesta");
        correr(sim, 1);
        pub("carbonera:ardio", "la carbonera llevaba 14 horas sin cuidar");
        correr(sim, 2);
        // El invierno: el horno frío lo pide (la cadena sigue viva hasta 90 días).
        sim.tick = Math.ceil(sim.tick / TICKS_PER_YEAR) * TICKS_PER_YEAR - 3 * TICKS_PER_SEASON + TICKS_PER_SEASON * 3 - 10 * DAY;
        while (Math.floor((sim.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON) !== 3) sim.tick += DAY;
        pub("bosque:raleado", "el bosque se acabó antes del invierno");
        void mod;
        correr(sim, 2);
      },
      estano: ({ sim, pub }) => {
        pub("estano:falta", "la guerra entre clanes cortó la ruta del estaño");
        correr(sim, 1);
        pub("veta_gris:abierta", "sin estaño, se abrió la veta gris");
        correr(sim, 1);
        pub("fundicion:humo", "la fundición echa humo blanco sin chimenea");
        correr(sim, 2);
        pub("colada:molde_mojado", "el molde estaba junto a la acequia", -1);
        correr(sim, 2);
      },
      rueda: ({ sim, pub }) => {
        pub("rueda:crecida", "nadie sacó la rueda con el aviso de crecida");
        correr(sim, 2);
        pub("rueda:quieta", "sin rueda, la muela de mano volvió a las casas");
        correr(sim, 1);
      },
      montana: ({ sim, pub }) => {
        pub("mina:cruje", "hay 12 galerías sin postes");
        correr(sim, 4);
      },
      memoria: ({ sim, pub }) => {
        pub("archivo:humo", "las brasas de la hoguera llegaron al archivo");
        correr(sim, 2);
      },
      errata: ({ sim, pub }) => {
        pub("prensa:apurada", "la prensa tiene 9 encargos");
        correr(sim, 5);
        correr(sim, 12);
      },
      ruido: ({ sim, pub }) => {
        pub("hondo:abierto", "la escalera llegó al fondo");
        correr(sim, 1);
        pub("via:cruce", "las vagonetas suenan junto a la boca honda");
        correr(sim, 8);
        correr(sim, 4);
      },
    };
    for (const c of CADENAS_EDADES) {
      const x = partida(11, "clasico");
      x.mod.siempre = true;
      guion[c.id](x);
      const cierre = x.cartas.find((r) => r.id === `cadena:${c.id}`);
      expect(cierre, `la cadena ${c.id} se cerró (cartas: ${x.cartas.map((r) => r.id).join(", ")})`).toBeDefined();
      expect(cierre!.cadena, c.id).toBe(Math.min(c.pasos.length, EDADES_POR_DIFICULTAD.clasico.cadenaMax));
      expect(cierre!.clausulas.length).toBe(cierre!.cadena);
      const cron = x.sim.cronica!.facts({ limit: 400 }).some((f) => JSON.stringify(f.text).includes(c.cierre.slice(0, 20)));
      expect(cron, `crónica de ${c.id}`).toBe(true);
      // Los sucesos de la cadena citan lo que vino antes.
      const conCadena = x.cartas.filter((r) => !r.id.startsWith("cadena:") && !r.senal && r.cadena >= 2);
      expect(conCadena.length, c.id).toBeGreaterThan(0);
    }
  }, 300_000);
});

describe("10h · avisos, daño y dificultad", () => {
  it("en calmo un peligro a la vista trae carta de aviso antes y el daño es leve", () => {
    const x = partida(5, "calmo");
    x.mod.siempre = true;
    x.pub("colada:molde_mojado", "el molde estaba junto a la acequia");
    correr(x.sim, 1);
    const aviso = x.cartas.find((r) => r.id === "colada_salto" && r.senal);
    expect(aviso).toBeDefined();
    expect(x.cartas.some((r) => r.id === "colada_salto" && !r.senal)).toBe(false);
    correr(x.sim, 4);
    const pasa = x.cartas.find((r) => r.id === "colada_salto" && !r.senal);
    expect(pasa).toBeDefined();
    expect(pasa!.dano).toBe("leve");
    expect(pasa!.mato).toBe(false);
    expect(pasa!.clausulas.some((c) => c.t.startsWith("Hubo aviso"))).toBe(true);
  }, 120_000);

  it("en clásico la señal es la del mundo: pasa sin carta previa y la herida grave va por la fiebre", () => {
    const x = partida(5, "clasico");
    x.mod.siempre = true;
    x.pub("colada:molde_mojado", "el molde estaba junto a la acequia");
    correr(x.sim, 1);
    expect(x.cartas.some((r) => r.id === "colada_salto" && r.senal)).toBe(false);
    const pasa = x.cartas.find((r) => r.id === "colada_salto");
    expect(pasa?.dano).toBe("grave");
    expect(pasa?.mato).toBe(false);
  }, 120_000);

  it("en desquiciado un peligro puede matar, y lo invisible avisa igual", () => {
    let mato = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const x = partida(seed, "caotico");
      x.mod.siempre = true;
      x.sim.tick += 20 * DAY; // fuera de la red de seguridad de los primeros días
      x.pub("colada:molde_mojado", "el molde estaba junto a la acequia");
      correr(x.sim, 1);
      const r = x.cartas.find((c) => c.id === "colada_salto");
      expect(r?.dano).toBe("muerte");
      if (r?.mato) {
        mato = true;
        expect(rarezasEdadesOf(x.sim)!.agenteDe(x.p0)).toBe(-1);
        break;
      }
    }
    expect(mato).toBe(true);
    const y = partida(9, "caotico");
    y.mod.siempre = true;
    y.pub("hondo:abierto", "la escalera llegó al fondo");
    y.pub("via:cruce", "las vagonetas suenan junto a la boca");
    correr(y.sim, 1);
    expect(y.cartas.some((r) => r.id === "ruido_hondo" && r.senal)).toBe(true);
  }, 240_000);

  it("los sucesos con condición del núcleo: la piedra imán, el invierno y el muerto que vuelve", () => {
    const x = partida(3, "clasico");
    x.mod.siempre = true;
    x.sim.mined[Mat.PiedraIman] = 4;
    x.pub("fundicion:humo", "el horno bajo funde la piedra roja");
    correr(x.sim, 1);
    expect(x.cartas.some((r) => r.id === "esponja_canto")).toBe(true);
    // El minero del agua verde: una mina abierta hace años y alguien perdido hace más de diez.
    const y = partida(4, "clasico");
    y.mod.siempre = true;
    const pe = y.sim.people as People;
    const muerto = y.sim.agents.nameId[1];
    const amigo = y.sim.agents.nameId[2];
    y.sim.agents.remove(1);
    pe.dead[muerto] = 1;
    pe.deathCause[muerto] = 3; // "un accidente"
    pe.deathTick[muerto] = 1;
    pe.setRelation(amigo, muerto, 2, 80);
    y.sim.tick = 11 * TICKS_PER_YEAR;
    publicarEdad(y.sim, { k: "veta_gris:abierta", tick: 2 * TICKS_PER_YEAR, persona: -1, casilla: y.sim.agents.pos[0], ciudad: 0, causa: "se abrió la galería de cobre" });
    y.pub("mina:acuifero", "la galería vieja cortó agua de cobre");
    correr(y.sim, 1);
    const r = y.cartas.find((c) => c.id === "minero_agua_verde");
    expect(r, y.cartas.map((c) => c.id).join(",")).toBeDefined();
    expect(r!.des).toBe("reconocido");
    expect(worldOf(y.sim)).toBeDefined();
  }, 240_000);

  it("las cartas con decisión: la rueda en tierra de otro clan cambia la relación", () => {
    const x = partida(8, "clasico");
    x.mod.siempre = true;
    const w = worldOf(x.sim)!;
    x.pub("rueda:crecida", "nadie sacó la rueda con el aviso");
    correr(x.sim, 1);
    const card = x.sim.cards.find((c) => c.source === "edad:rueda_rio");
    expect(card).toBeDefined();
    const c = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
    const antes = w.relation[c];
    x.sim.apply({ type: "choose", card: card!.id, option: 1 });
    expect(w.relation[c]).toBe(Math.min(100, antes + 8));
  }, 120_000);
});

describe("10h · guardar a mitad y seguir", () => {
  it("con hechos publicados, guardar y seguir es igual a no guardar", () => {
    const base = strategyCase(2026, 10 * DAY, [5 * DAY + 300]);
    const hechos: [number, HechoEdad, string][] = [
      [2, "carbonera:sin_cuidar", "el carbonero fue a la fiesta"],
      [3, "carbonera:ardio", "la carbonera llevaba 14 horas sin cuidar"],
      [4, "mina:cruje", "hay galerías sin postes"],
      [5, "colada:molde_mojado", "el molde estaba mojado"],
      [6, "prensa:apurada", "la prensa tiene 9 encargos"],
      [7, "molino:polvo", "la harina cuelga en el aire"],
    ];
    const r = checkSaveResume({
      ...base,
      every: 200,
      daily: (sim, s) => {
        base.daily?.(sim, s);
        const dia = Math.floor(sim.tick / DAY);
        for (const [d, k, causa] of hechos)
          if (d === dia) publicarEdad(sim, { k, tick: sim.tick, persona: sim.agents.nameId[0], casilla: sim.agents.pos[0], ciudad: 0, causa });
      },
    });
    expect(r.diverged).toBeNull();
    expect(r.reference.saveHooks.has(EDADES_RAREZAS_BLOB)).toBe(true);
    expect(rarezasEdadesOf(r.reference)!.estado!.vis.length).toBeGreaterThan(0);
  }, 400_000);
});

// ------------------------------------------------------------------ las 20 partidas armadas (motor solo, sin sistemas)

/** Guiones que publican lo que publicarían 10a a 10g en una partida con las eras puestas a mano. */
const GUIONES: [number, HechoEdad, string][][] = [
  [[0, "bosque:raleado", "se taló el bosque de la leña dormida"], [10, "carbonera:sin_cuidar", "el carbonero fue a la fiesta"], [11, "carbonera:ardio", "ardió la tanda sin cuidar"]],
  [[0, "estano:falta", "una guerra cortó la ruta del estaño"], [5, "veta_gris:abierta", "se abrió la veta gris"], [8, "fundicion:humo", "humo blanco sin chimenea"], [12, "fundicion:humo", "otra colada"], [14, "colada:molde_mojado", "el molde estaba mojado"]],
  [[0, "mina:cruje", "galerías sin postes"], [3, "mina:cruje", "la roca sigue crujiendo"]],
  [[0, "archivo:humo", "las brasas llegaron al archivo"]],
  [[0, "prensa:apurada", "la prensa tiene muchos encargos"], [4, "prensa:apurada", "otra tanda apurada"]],
  [[0, "hondo:abierto", "la escalera llegó al fondo"], [2, "via:cruce", "las vagonetas suenan junto a la boca"], [6, "via:cruce", "más vagonetas"]],
  [[0, "molino:polvo", "la harina cuelga en el aire"], [3, "molino:polvo", "otra vez el polvo"]],
  [[0, "carro:sin_cuna", "un carro quedó en la rampa sin cuña"], [2, "carro:sin_cuna", "otro carro sin cuña"]],
  [[0, "martinete:crecida", "el río crecido acelera el martinete"], [2, "molino:tormenta", "tormenta con las velas puestas"]],
];

function partidaArmada(seed: number, dif: "calmo" | "clasico" | "caotico", anios: number) {
  const sim = new Sim({ w: 24, h: 24, d: 2, seed, colonists: 6 });
  const mod = installRarezasEdades(sim, dif);
  const cartas: RegistroEdad[] = [];
  let falsas = 0;
  mod.onCarta = (r) => {
    for (const c of r.clausulas) if (!c.ok()) falsas++;
    cartas.push(r);
  };
  const r = new Rng(seed, "prueba-10h");
  const cola: [number, HechoEdad, string][] = [];
  const dias = anios * 60;
  // ~(1000/(1000+DAY)) en fase con el sistema del día (desfase 677).
  for (let d = 1; d <= dias; d++) {
    if (r.int(30) === 0) for (const [k, h, c] of GUIONES[r.int(GUIONES.length)]) cola.push([d + k, h, c]);
    for (let j = cola.length - 1; j >= 0; j--) {
      if (cola[j][0] !== d) continue;
      const a = r.int(sim.agents.count);
      publicarEdad(sim, { k: cola[j][1], tick: sim.tick, persona: sim.agents.nameId[a], casilla: sim.agents.pos[a], ciudad: 0, causa: cola[j][2] });
      cola.splice(j, 1);
    }
    const target = d * DAY - 677;
    sim.tick = target - 1;
    sim.step();
  }
  return { sim, mod, cartas, falsas };
}

describe("10h · 20 partidas de 30 años con las eras puestas a mano", () => {
  it("cada una ve al menos 3 sucesos raros de las eras y una cadena de dos; ningún «¿Por qué?» falso; calmo no mata", () => {
    for (let s = 0; s < 20; s++) {
      const x = partidaArmada(100 + s, "clasico", 30);
      const sucesos = x.cartas.filter((r) => !r.senal && !r.id.startsWith("cadena:"));
      const cadenas = x.mod.cadenas().cerradas.filter((c) => c.n >= 2);
      expect(sucesos.length, `semilla ${100 + s}`).toBeGreaterThanOrEqual(3);
      expect(cadenas.length, `semilla ${100 + s}`).toBeGreaterThanOrEqual(1);
      expect(x.falsas).toBe(0);
    }
    for (let s = 0; s < 4; s++) {
      const x = partidaArmada(300 + s, "calmo", 30);
      for (const r of x.cartas) expect(r.mato ?? false).toBe(false);
      for (const r of x.cartas) if (r.dano) expect(r.dano).toBe("leve");
      // En calmo todo peligro a la vista llegó después de su aviso.
      for (const r of x.cartas.filter((c) => !c.senal && c.dano)) expect(r.clausulas.some((c) => c.t.startsWith("Hubo aviso")), r.id).toBe(true);
    }
  }, 240_000);
});
