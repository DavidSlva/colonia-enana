/**
 * Fase 8e, tramos C5b, C5c y C5d (src/core/criaturas/piezas.ts; docs/diseno.md, "Criaturas fantásticas", ficha V8 de
 * las fichas de vista): el precio de lo raro en el trato, la piel blanca y la escama en las piezas, y las piezas con nombre de
 * criatura. Lo raro vale más con su línea del "¿Por qué este precio?" (recalculada aquí desde el estado) y cada clan
 * aprecia o le tiene tabú a lo de las bestias; el abrigo de piel blanca y la rodela y el casco de placas salen de la
 * materia de criatura con efecto medible (el abrigo dura más inviernos; la armadura sube en la fórmula del choque y baja
 * los graves y el aguante que se pierde); el cuerno espiral, la crin blanca y los restos de una Grande son trofeos con
 * nombre, en la crónica y en lo suyo de la sociedad; guardar y seguir es igual a no guardar; la misma semilla da lo
 * mismo; sin materia de criatura (o sin las criaturas) el hash es el de antes; y cuesta poco.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { Activity, Tier } from "../agents";
import { Rng } from "../rng";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { NUM_SKILLS, SKILL_ARTESANIA } from "../systems/worktypes";
import { realSite } from "../testing/lugares";
import { checkSaveResume } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { generateWorld, suggestSites, siteAt } from "../world";
import { elaboracionOf, EXPUESTA } from "../elaboracion";
import { armasOf, ARMERO } from "../elaboracion/armas";
import { comercioOf, AlmacenHoy } from "../comercio";
import { lineaMateria, rareza, gustoBestia } from "../comercio/valor";
import { sociedadOf } from "../sociedad";
import { aguante, lance, gradoDe } from "../guerra/formula";
import type { Luchador, Lugar } from "../guerra/api";
import {
  Forma, Arma, MATERIALES, MAT_PIEL, MAT_CUERO, MAT_PIEL_BLANCA, MAT_ESCAMA_PLACA, MAT_QUITINA, MAT_CUERNO_ESPIRAL,
  MAT_CRIN_BLANCA, MAT_RESTOS_GRANDE, FORMA_TROFEO, PIEZAS_CRIATURA, GRADOS,
} from "../../content/formas";
import { APRECIAN, TABUES, APRECIAN_VIEJOS, TABUES_VIEJOS, CATS, Cat, RAREZA, clausulaTexto } from "../../content/comercio";
import { SP_ALBADON } from "../systems/fauna";
import { crianzaOf } from "./crianza";
import { oficiosCriaturasOf } from "./oficios";
import { criaturasOf } from "./grandes";
import { piezasCriaturaFoto } from "./piezas";
import { PC_ABRIGO_BLANCO, PC_RODELA_SHIFT, PC_CASCO_SHIFT, PC_PLACA } from "../protocol";

const DAY = TICKS_PER_DAY;
const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * DAY; t++) sim.step();
};
const vivos = (sim: Sim) => {
  const out: number[] = [];
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead && sim.agents.tier[a] === Tier.Detailed) out.push(a);
  return out;
};

/** Partida chica sin mundo con todo sabido (como las de armas.test.ts y ropa.test.ts). */
function chica(seed = 5, colonists = 6): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists });
  registerSystems(sim, { events: false });
  sim.step();
  const sab = sim.saber as unknown as { unlocked: (k: string) => boolean } | null;
  if (sab) sab.unlocked = () => true;
  sim.stock.stone = 120;
  const sa = stoneAgeOf(sim)!;
  sa.fuel = 80;
  sa.hide = 14;
  sa.bone = 6;
  sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
  sim.step();
  return sim;
}
function materia(sim: Sim, id: string, n: number): void {
  const cr = crianzaOf(sim)!;
  cr.activar();
  cr.sumar(id, n);
}
/** Cose un abrigo por encargo (como ropa.test.ts) y devuelve la pieza. */
function coserAbrigo(sim: Sim): number {
  const e = elaboracionOf(sim)!;
  e.vaciar();
  e.encargar(Forma.Abrigo, -1, -1, false);
  e.completeCarve(0, sim.agents.pos[0]);
  for (let k = 0; k < e.n; k++) if (e.forma[k] === Forma.Abrigo) return k;
  return -1;
}
/** La guardia pide rodelas y cascos y se hacen en unos días (como armas.test.ts). */
function armarGuardia(sim: Sim, n = 2): number[] {
  const ar = armasOf(sim)!;
  const pp = sim.people as unknown as { skill: Uint8Array };
  for (const a of vivos(sim)) pp.skill[sim.agents.nameId[a] * NUM_SKILLS + SKILL_ARTESANIA] = 8;
  const guardia = vivos(sim).slice(0, n);
  ar.guardia = () => guardia;
  dias(sim, 8);
  return guardia;
}

describe("C5c · la piel blanca en el abrigo", () => {
  it("la piel blanca va primero al abrigo: un grado más, dura más inviernos y la tarjeta lo dice", () => {
    const comun = chica(7), blanco = chica(7);
    materia(blanco, "piel_blanca", 3);
    const kc = coserAbrigo(comun), kb = coserAbrigo(blanco);
    const ec = elaboracionOf(comun)!, eb = elaboracionOf(blanco)!;
    expect(ec.mat[kc]).toBe(MAT_PIEL);
    expect(eb.mat[kb]).toBe(MAT_PIEL_BLANCA);
    // Gastó dos de las tres pieles blancas (y no las del almacén).
    expect(crianzaOf(blanco)!.materia.get("piel_blanca")).toBe(1);
    // Más grado (la piel blanca suma puntos) y más días de frío hasta gastarse (1 punto por día de frío).
    expect(eb.grado[kb]).toBeGreaterThanOrEqual(ec.grado[kc]);
    expect(eb.max[kb]).toBeGreaterThan(ec.max[kc]);
    const inviernos = (e: typeof ec, k: number) => e.max[k] / 90;
    console.log(`[C5c] abrigo de piel: ${GRADOS[ec.grado[kc]].nombre}, ${ec.max[kc]} días de frío (${inviernos(ec, kc).toFixed(1)} inviernos); de piel blanca: ${GRADOS[eb.grado[kb]].nombre}, ${eb.max[kb]} días (${inviernos(eb, kb).toFixed(1)} inviernos)`);
    expect(eb.max[kb] * 100).toBeGreaterThanOrEqual(ec.max[kc] * 150);
    const pv = eb.piezaVista(kb)!;
    expect(pv.extra).toBe(PIEZAS_CRIATURA.abrigoBlanco);
    // Sin piel blanca (gastada), el siguiente es de piel de siempre.
    crianzaOf(blanco)!.tomar("piel_blanca", 9);
    const k2 = coserAbrigo(blanco);
    expect(eb.mat[k2]).toBe(MAT_PIEL);
  }, 60_000);
});

describe("C5c · la escama y la quitina en la rodela y el casco", () => {
  it("con escama en placa, la guardia lleva rodela y casco de placas: más armadura, con su causa y su color", () => {
    const comun = chica(11), placas = chica(11);
    materia(placas, "escama_placa", 8);
    const gc = armarGuardia(comun), gp = armarGuardia(placas);
    const ac = armasOf(comun)!, ap = armasOf(placas)!;
    const ep = elaboracionOf(placas)!;
    let deEscama = 0;
    for (let k = 0; k < ep.n; k++) if (!(ep.flags[k] & 128) && (ep.forma[k] === Arma.Escudo || ep.forma[k] === Arma.Casco) && ep.mat[k] === MAT_ESCAMA_PLACA) deEscama++;
    expect(deEscama).toBeGreaterThan(0);
    // La armadura de cada uno de la guardia es mayor o igual con placas, y la suma, mayor.
    let sc = 0, sp = 0;
    for (let i = 0; i < gc.length; i++) {
      const fc = ac.fuerza(gc[i]), fp = ap.fuerza(gp[i]);
      sc += fc.armadura;
      sp += fp.armadura;
      expect(fp.causa).not.toBe("sin armas");
    }
    console.log(`[C5c] armadura de la guardia: de cuero ${sc}, de escama ${sp}`);
    expect(sp).toBeGreaterThan(sc);
    // La foto 3D dice el color de la placa (bits PC_*) de quien la lleva.
    const foto = piezasCriaturaFoto(placas)!;
    expect(foto).not.toBeNull();
    let conPlaca = 0;
    for (let i = 0; i < foto.length; i += 2) {
      const b = foto[i + 1];
      if (((b >> PC_RODELA_SHIFT) & PC_PLACA) === 2 || ((b >> PC_CASCO_SHIFT) & PC_PLACA) === 2) conPlaca++;
    }
    expect(conPlaca).toBeGreaterThan(0);
    // Sin piezas de criatura, nada viaja.
    expect(piezasCriaturaFoto(comun)).toBeNull();
    // La tarjeta de la pieza dice de qué son las placas.
    let k = -1;
    for (let q = 0; q < ep.n; q++) if (!(ep.flags[q] & 128) && ep.mat[q] === MAT_ESCAMA_PLACA) k = q;
    expect(ep.piezaVista(k)!.extra).toBe(PIEZAS_CRIATURA.placas(MATERIALES[MAT_ESCAMA_PLACA].nombre));
  }, 120_000);

  it("en la fórmula del choque (sin tocarla): menos graves y menos aguante perdido con escama que con cuero", () => {
    // Los puntos de armadura de una rodela y un casco comunes de cada material, como armas.ts (`puntos`).
    const sim = chica(3);
    const e = elaboracionOf(sim)!;
    const ar = armasOf(sim)!;
    const arm = (mat: number) => {
      const r = e.nueva(Arma.Escudo, mat, 1, null, -1, 0, -1), c = e.nueva(Arma.Casco, mat, 1, null, -1, 0, -1);
      return ar.puntos(r) + ar.puntos(c);
    };
    const cuero = arm(MAT_CUERO), escama = arm(MAT_ESCAMA_PLACA), quitina = arm(MAT_QUITINA);
    expect(escama).toBeGreaterThan(quitina);
    expect(quitina).toBeGreaterThan(cuero);
    // Graves y muertes en 4000 golpes de un arma de 10.
    const grados = (armadura: number) => {
      const rng = new Rng(9, "choque");
      const n = { leve: 0, grave: 0, muerte: 0 };
      for (let i = 0; i < 4000; i++) n[gradoDe(rng, 10, armadura)]++;
      return n;
    };
    const gc = grados(cuero), ge = grados(escama);
    expect(ge.grave).toBeLessThan(gc.grave);
    expect(ge.muerte).toBeLessThanOrEqual(gc.muerte);
    // El aguante que le queda a 8 de la colonia tras un lance contra 10, en 40 semillas.
    const LLANO: Lugar = { muro: 0, puerta: 0, ancho: 0, altura: false, noche: false, trampas: [] };
    const grupo = (n: number, base: number, armadura: number): Luchador[] =>
      Array.from({ length: n }, (_, i) => ({ agente: base + i, persona: base + i, combate: 5, arma: 8, armadura, animo: 0, causa: "x" }));
    const queda = (armadura: number) => {
      let s = 0;
      for (let k = 0; k < 40; k++) {
        const r = lance(new Rng(k + 1, "choque"), grupo(8, 0, armadura), grupo(10, 100, 4), LLANO, [], { lance: 1, defiende: 1, dificultad: "clasico" });
        s += aguante(80, r.golpes, 0, 8);
      }
      return s / 40;
    };
    const qc = queda(cuero), qe = queda(escama);
    console.log(`[C5c] armadura: cuero ${cuero}, quitina ${quitina}, escama ${escama}; graves en 4000 golpes: ${gc.grave} → ${ge.grave}, muertes ${gc.muerte} → ${ge.muerte}; aguante tras un lance: ${qc.toFixed(1)} → ${qe.toFixed(1)}`);
    expect(qe).toBeGreaterThan(qc);
  });
});

/** Partida con el mundo y el comercio (como comercio.test.ts), con la lengua de todos sabida. */
function conComercio(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 7, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  const co = comercioOf(sim)!;
  co.mudos.fill(99);
  return { sim, co };
}

describe("C5b · el precio de lo raro", () => {
  it("la materia de criatura entra al trato con su línea de lo raro; el '¿Por qué?' dice cada número", () => {
    const { sim, co } = conComercio();
    expect(co.fuente).toBeInstanceOf(AlmacenHoy);
    // Sin materia de criatura no se da nada de eso.
    expect(co.fuente.materia!()).toEqual([]);
    materia(sim, "piel_blanca", 5);
    materia(sim, "cera_tambor", 4);
    materia(sim, "cuerno_espiral", 2); // lo que es siempre pieza con nombre no se da
    const hay = co.fuente.materia!();
    const mt = (id: string) => MATERIALES.findIndex((m) => m.id === id);
    expect(hay).toEqual([
      { mt: mt("cera_tambor"), n: 4 - RAREZA.cera_tambor.guarda },
      { mt: mt("piel_blanca"), n: 5 - RAREZA.piel_blanca.guarda },
    ].sort((a, b) => a.mt - b.mt));
    const c = co.world.world.clans.findIndex((cl) => !co.world.gone[cl.id]);
    const clan = co.world.world.clans[c];
    const ex = co.fuente.existencias();
    const { damos } = co.damosPara(c, 400, ex, () => false);
    const lm = damos.filter((l) => l.mt !== undefined);
    expect(lm.length).toBeGreaterThan(0);
    for (const l of lm) {
      // Recalculada desde el estado: lo común de su categoría × lo raro × lo que aprecian × gusto × hartazgo.
      const cat = RAREZA[MATERIALES[l.mt!].id].cat;
      expect(l.cat).toBe(cat);
      const b = co.bestia(c);
      const r = lineaMateria(l.mt!, cat, clan.values, co.hz[c * 8 + cat], 0, { aprecian: b.aprecia >= 0 ? [b.aprecia] : [], tabues: [] }, l.n);
      expect(l.cl[0]).toEqual({ k: "base", p: l.n * CATS[cat].valor });
      expect(l.cl.find((x) => x.k === "rareza")).toEqual(rareza(l.mt!));
      expect(l.v).toBeLessThanOrEqual(r.v); // (el hartazgo de lo que ya va en la misma propuesta solo baja)
      expect(l.cl.filter((x) => x.k !== "hartazgo")).toEqual(r.cl.filter((x) => x.k !== "hartazgo"));
      const txt = clausulaTexto(l.cl.find((x) => x.k === "rareza")!, cat, clan.name, { forma: -1, nombre: MATERIALES[l.mt!].nombre, autor: "" });
      expect(txt).toMatch(/ninguna tierra la da/);
      const pct = RAREZA[MATERIALES[l.mt!].id].pct;
      expect(txt).toContain(`×${(pct / 100).toLocaleString("es", { maximumFractionDigits: 2 })}`);
    }
    // La piel blanca vale más que el cuero de siempre por unidad.
    const pb = lineaMateria(mt("piel_blanca"), Cat.Cuero, clan.values, 0, 0);
    expect(pb.v).toBeGreaterThan(CATS[Cat.Cuero].valor);
    const ejemplo = lineaMateria(mt("piel_blanca"), Cat.Cuero, clan.values, 0, 0).cl.map((x) => clausulaTexto(x, Cat.Cuero, clan.name, { forma: -1, nombre: "piel blanca", autor: "" }));
    console.log(`[C5b] ¿Por qué este precio? (1 de piel blanca a ${clan.name}):\n  ${ejemplo.join("\n  ")}`);
    // Dar materia la saca de la crianza.
    const antes = crianzaOf(sim)!.materia.get("piel_blanca")!;
    expect(co.fuente.sacarMateria!(mt("piel_blanca"), 1)).toBe(true);
    expect(crianzaOf(sim)!.materia.get("piel_blanca")).toBe(antes - 1);
  }, 60_000);

  it("cada clan aprecia o le tiene tabú a lo de las bestias aparte de sus dos de siempre (sin cambiar los de siempre)", () => {
    const { sim, co } = conComercio();
    void sim;
    let aprecian = 0, tabu = 0;
    for (const cl of co.world.world.clans) {
      const cul = co.cultura(cl.id);
      for (const i of cul.aprecian) expect(i).toBeLessThan(APRECIAN_VIEJOS);
      for (const i of cul.tabues) expect(i).toBeLessThan(TABUES_VIEJOS);
      const b = co.bestia(cl.id);
      expect(b).toEqual(co.bestia(cl.id)); // fijo
      if (b.aprecia >= 0) (aprecian++, expect(b.aprecia).toBeGreaterThanOrEqual(APRECIAN_VIEJOS));
      if (b.tabu >= 0) (tabu++, expect(b.tabu).toBeGreaterThanOrEqual(TABUES_VIEJOS));
      if (b.tabu >= 0 && TABUES[b.tabu].id === "bestia") expect(b.aprecia).toBe(-1);
    }
    console.log(`[C5b] ${co.world.world.clans.length} clanes: ${aprecian} aprecian algo de las bestias, ${tabu} le tienen tabú`);
    expect(aprecian).toBeGreaterThan(0);
    // Lo que aprecian de las bestias sale en la ficha del clan solo con materia que dar.
    const c = co.world.world.clans.find((cl) => co.bestia(cl.id).aprecia >= 0 && !co.world.gone[cl.id])!.id;
    co.world.trades[c] = 1;
    const frase = APRECIAN[co.bestia(c).aprecia].frase;
    expect(co.fichaDe(c).aprecian).not.toContain(frase);
    materia(sim, "piel_blanca", 6);
    materia(sim, "seda_velo", 4);
    materia(sim, "cuerno_capas", 3);
    materia(sim, "cera_tambor", 5);
    expect(co.fichaDe(c).aprecian).toContain(frase);
    // gustoBestia es pura.
    expect(gustoBestia(co.world.world.clans[c].values, 12345)).toEqual(gustoBestia(co.world.world.clans[c].values, 12345));
  }, 60_000);
});

describe("C5d · piezas con nombre de criatura", () => {
  it("el cuerno espiral y la crin blanca del albadón son trofeos con nombre de quien lo cazó, en la crónica y en lo suyo", () => {
    const sim = new Sim({ w: 64, h: 64, d: 6, seed: 9, colonists: 8, site: realSite("bosque") });
    registerSystems(sim);
    dias(sim, 1);
    const a = vivos(sim)[0];
    const pid = sim.agents.nameId[a];
    stoneAgeSystemOf(sim)!.abatidaHook!(0, SP_ALBADON, a);
    const e = elaboracionOf(sim)!;
    const trofeos: number[] = [];
    for (let k = 0; k < e.n; k++) if (!(e.flags[k] & 128) && e.forma[k] === FORMA_TROFEO) trofeos.push(k);
    expect(trofeos.map((k) => e.mat[k]).sort()).toEqual([MAT_CUERNO_ESPIRAL, MAT_CRIN_BLANCA].sort());
    // No van a la materia (no se dan ni se gastan).
    expect(crianzaOf(sim)!.materia.get("cuerno_espiral") ?? 0).toBe(0);
    for (const k of trofeos) {
      expect(e.holder[k]).toBe(EXPUESTA);
      expect(e.autor[k]).toBe(pid);
      expect(e.nid[k]).toBeGreaterThan(0);
      expect(sociedadOf(sim)!.duenoDe(e.nid[k])).toBe(pid);
      expect(e.piezaVista(k)!.hecho).toContain("No se usa ni se da");
    }
    const h = sim.cronica!.facts({ prefijo: "pieza:trofeo:" });
    expect(h.length).toBe(2);
    expect(h.every((x) => x.importance === 3)).toBe(true);
    console.log(`[C5d] crónica: ${h.map((x) => x.text.text).join(" / ")}`);
    expect(h[0].text.text).toContain(PIEZAS_CRIATURA.deAlbadon);
    expect(h[0].text.text).toContain((sim.names[pid] ?? "").split(" ")[0]);
    expect(sim.people!.card(pid).reasons.some((r) => r.label === "Su trofeo cuelga en la repisa")).toBe(true);
    // Lo de siempre de la caza (la carne) sigue igual: solo el cuerno y la crin cambian de lugar.
    expect(oficiosCriaturasOf(sim)!.trofeoHook).not.toBeNull();
  }, 60_000);

  it("los restos de una Grande que la colonia guarda son un trofeo con su nombre, de quien la abatió", () => {
    const world = generateWorld(2026);
    const s = suggestSites(world)[0];
    const sim = new Sim({ w: 64, h: 64, d: 6, seed: 2026, colonists: 8, site: siteAt(world, s.x, s.y) });
    registerSystems(sim, { dificultad: "caotico" });
    const g = criaturasOf(sim)!;
    const ge = g.e.find((x) => x.vida === "ronda") ?? g.e[0];
    dias(sim, 1);
    ge.vida = "ronda";
    ge.heridas = 99;
    sim.apply({ type: "criatura", act: "caceria", id: ge.id, quienes: g.cazadores(), opcion: "boca" });
    expect(ge.vida).toBe("muerta");
    const mato = ge.mato;
    expect(mato).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "criatura", act: "restos", id: ge.id, opcion: "reliquia" });
    const e = elaboracionOf(sim)!;
    let k = -1;
    for (let q = 0; q < e.n; q++) if (!(e.flags[q] & 128) && e.forma[q] === FORMA_TROFEO && e.mat[q] === MAT_RESTOS_GRANDE) k = q;
    expect(k).toBeGreaterThanOrEqual(0);
    expect(e.autor[k]).toBe(mato);
    expect(sociedadOf(sim)!.duenoDe(e.nid[k])).toBe(mato);
    const h = sim.cronica!.facts({ prefijo: "pieza:trofeo:restos_grande" });
    expect(h.length).toBe(1);
    console.log(`[C5d] ${h[0].text.text}`);
    const pv = e.piezaVista(k)!;
    console.log(`[C5d] tarjeta: ${pv.l1} ${pv.nombre} — ${pv.hecho} ${pv.porque}`);
    expect(pv.hecho).toContain("la caída de");
    expect(pv.hecho).not.toContain("una Grande");
  }, 120_000);
});

describe("C5b–d · guardar y seguir, determinismo, sin criaturas y costo", () => {
  it("guardar y seguir es igual a no guardar, con abrigo blanco, placas, trofeos y materia en el trato", () => {
    const r = checkSaveResume({
      sim: { w: 64, h: 64, d: 6, seed: 13, colonists: 8, site: realSite("tundra") },
      ticks: 3 * DAY,
      saves: [DAY + 7, 2 * DAY + 600],
      setup: (sim) => {
        // Saberes de verdad (no la trampa de `unlocked`, que la partida cargada no tendría).
        const sb = saberOf(sim)!;
        for (const id of ["aguja_hueso", "mano_que_para", "punta_endurecida", "cesteria"]) {
          const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
          expect(d).toBeGreaterThanOrEqual(0);
          for (let a = 0; a < sim.agents.count; a++) sb.darSaber(sim.agents.nameId[a], d);
        }
        materia(sim, "piel_blanca", 6);
        materia(sim, "escama_placa", 6);
        materia(sim, "quitina", 4);
        materia(sim, "cera_tambor", 4);
        // "Armar a todos" (la orden se guarda; la guardia de mentira de las otras pruebas no viajaría al cargar).
        sim.apply({ type: "armar", on: true });
        const pp = sim.people as unknown as { skill: Uint8Array };
        for (const a of vivos(sim)) pp.skill[sim.agents.nameId[a] * NUM_SKILLS + SKILL_ARTESANIA] = 8;
        sim.step();
        const e = elaboracionOf(sim)!;
        e.encargar(Forma.Abrigo, -1, -1, false);
        e.completeCarve(0, sim.agents.pos[0]);
        // Una rodela de escama en el estante: la toma la guardia.
        e.holder[e.nueva(Arma.Escudo, MAT_ESCAMA_PLACA, 1, null, sim.agents.nameId[0], 0, -1)] = ARMERO;
        stoneAgeSystemOf(sim)!.abatidaHook!(0, SP_ALBADON, 0);
      },
    });
    expect(r.diverged).toBeNull();
    const e = elaboracionOf(r.reference)!;
    let trofeos = 0;
    for (let k = 0; k < e.n; k++) if (!(e.flags[k] & 128) && e.forma[k] === FORMA_TROFEO) trofeos++;
    expect(trofeos).toBe(2);
    let deBestia = 0;
    for (let k = 0; k < e.n; k++) if (!(e.flags[k] & 128) && e.forma[k] !== FORMA_TROFEO && e.mat[k] >= MAT_PIEL_BLANCA - 6) deBestia++;
    console.log(`[C5] guardar y seguir: ${trofeos} trofeos y ${deBestia} piezas de materia de criatura; ${r.saveBytes} bytes`);
    expect(deBestia).toBeGreaterThanOrEqual(2);
    expect(piezasCriaturaFoto(r.reference)).not.toBeNull();
  }, 300_000);

  it("la misma semilla da lo mismo; sin materia de criatura (o sin las criaturas) el hash no cambia", () => {
    const jugar = (quitar: boolean, mat: boolean, opts?: Parameters<typeof registerSystems>[1]) => {
      const sim = new Sim({ w: 64, h: 64, d: 6, seed: 5, colonists: 8, site: realSite("tundra") });
      registerSystems(sim, opts);
      if (quitar) {
        // Como si C5b–d no estuviera: sin las costuras.
        const e = elaboracionOf(sim)!;
        e.materiaCriatura = null;
        (comercioOf(sim)!.fuente as AlmacenHoy).materiaCriatura = null;
        oficiosCriaturasOf(sim)!.trofeoHook = null;
        const g = criaturasOf(sim);
        if (g) g.restosHook = null;
      }
      if (mat) materia(sim, "piel_blanca", 4);
      dias(sim, 6);
      return stateHash(sim);
    };
    expect(jugar(false, true)).toBe(jugar(false, true));
    expect(jugar(false, false)).toBe(jugar(true, false));
    // Sin las criaturas no se instala nada.
    const sin = new Sim({ w: 40, h: 40, d: 4, seed: 5, colonists: 4 });
    registerSystems(sin, { criaturas: false });
    expect(elaboracionOf(sin)!.materiaCriatura).toBeNull();
    expect((comercioOf(sin)?.fuente as AlmacenHoy | undefined)?.materiaCriatura ?? null).toBeNull();
  }, 300_000);

  it("cuesta poco: la foto 3D y la materia del trato", () => {
    const sim = chica(11);
    materia(sim, "escama_placa", 8);
    materia(sim, "piel_blanca", 6);
    coserAbrigo(sim);
    armarGuardia(sim, 4);
    const e = elaboracionOf(sim)!;
    const N = 2000;
    let t0 = performance.now();
    let n = 0;
    for (let i = 0; i < N; i++) n += piezasCriaturaFoto(sim)?.length ?? 0;
    const foto = (performance.now() - t0) / N;
    expect(n).toBeGreaterThan(0);
    const fu = new AlmacenHoy(sim, () => 0);
    fu.materiaCriatura = e.materiaCriatura;
    t0 = performance.now();
    for (let i = 0; i < N; i++) n += fu.materia().length;
    const mat = (performance.now() - t0) / N;
    console.log(`[C5] costo: foto 3D ${(foto * 1000).toFixed(1)} µs con ${e.n} piezas; materia del trato ${(mat * 1000).toFixed(1)} µs`);
    expect(foto).toBeLessThan(perfLimit(0.2, 0.05));
    expect(mat).toBeLessThan(perfLimit(0.2, 0.05));
    void PC_ABRIGO_BLANCO;
  });
});
