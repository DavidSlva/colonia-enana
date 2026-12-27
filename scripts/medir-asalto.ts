/**
 * La guerra, parte 5 (medición, no prueba): la marcha que asalta la ciudad del clan más cercano en su tierra
 * (`batalla/afuera.ts`), por semilla, modo y muralla (sin muralla con la era del clan, o con muralla del Bronce y las
 * puertas trancadas). Cuenta cómo terminó (tomada, rinden, perdimos, parejo), cuánto duró, lo roto, los muertos y
 * heridos graves de ellos, nuestros muertos (al volver: en Clásico con 24 h de aviso) y el costo: el paso entero de la
 * `Sim` (las dos tierras a la vez) durante el asalto contra el mismo paso el día antes de llegar.
 * Uso: npx vite-node scripts/medir-asalto.ts -- [semillas=12]
 */
import { Sim } from "../src/core/sim";
import { registerSystems } from "../src/core/systems";
import { TICKS_PER_DAY } from "../src/core/calendar";
import { generateWorld, suggestSites, siteAt, worldOf } from "../src/core/world";
import { erasOf } from "../src/core/eras";
import { campanaOf, type MarchaP } from "../src/core/campana";
import { vecinosOf } from "../src/core/vecinos";
import { guerraOf } from "../src/core/guerra";
import type { People } from "../src/core/people";
import type { BandoId } from "../src/core/guerra/api";
import type { DificultadId } from "../src/content/dificultad";

const args = process.argv.slice(2).filter((a) => a !== "--");
const semillas = Number(args[0] ?? 12);
const MODOS: DificultadId[] = ["calmo", "clasico", "caotico"];

interface Fila { seed: number; modo: DificultadId; muralla: boolean; fin: string; ticks: number; botin: number; cautivos: number; quedan: number; nos: number; ellos: number; rot: number; muertosEllos: number; gravesEllos: number; muertosNos: number; tRot: number; msAntes: number; msAsalto: number; msMax: number }
const filas: Fila[] = [];

for (const muralla of [false, true])
  for (const modo of MODOS)
    for (let seed = 1; seed <= semillas; seed++) {
      const world = generateWorld(seed);
      const s = suggestSites(world)[0];
      const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 75, site: siteAt(world, s.x, s.y) });
      registerSystems(sim, { dificultad: modo });
      erasOf(sim)!.st.era = 1;
      sim.stock.food = 4000;
      const w = worldOf(sim)!;
      const c = w.world.clans.filter((k) => !w.gone[k.id] && w.distance(k) >= 1).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
      const ca = campanaOf(sim)!;
      ca.enlace = { guerraCon: (b: BandoId) => (b.k === "clan" && b.clan === c ? 7 : -1) };
      if (muralla) {
        const f = vecinosOf(sim)!.ficha(c)!;
        f.m = [0, 14];
        f.e = 2;
      }
      sim.apply({ type: "campana", act: "marchar", clan: c, objetivo: "cobrar" });
      const card = sim.cards.find((k) => k.source === "campana:marchar");
      if (!card) continue;
      sim.apply({ type: "choose", card: card.id, option: 1 });
      const m: MarchaP | undefined = ca.marchas[0];
      if (!m) continue;
      const gente = m.gente.slice();
      let fin = "sin asalto", rot = 0, muertosEllos = 0, gravesEllos = 0, ellos = 0, botin = 0, cautivos = 0, quedan = 0;
      const anyCa = ca as unknown as { terminarAsalto: (m: MarchaP, f: string) => void };
      const orig = anyCa.terminarAsalto.bind(ca);
      anyCa.terminarAsalto = (mm, f) => {
        const a = mm.as!;
        fin = f;
        rot = a.rot.length;
        muertosEllos = a.golpes.filter((g) => g.bando === 1 && g.grado === "muerte").length;
        gravesEllos = a.golpes.filter((g) => g.bando === 1 && g.grado === "grave").length;
        const antes = guerraOf(sim)?.prendas.filter((p) => p.k).length ?? 0;
        orig(mm, f);
        // Asalto a cabos: lo que se trae, los cautivos de ellos y los nuestros que quedan atrás.
        botin = mm.botin.piedra + mm.botin.mineral + (mm.botin.comida ?? 0);
        cautivos = mm.cv ?? 0;
        quedan = (guerraOf(sim)?.prendas.filter((p) => p.k).length ?? 0) - antes;
      };
      // El día antes de llegar: el paso de la colonia sola.
      const llegaT = sim.tick + Math.max(0, m.dias - 1) * TICKS_PER_DAY;
      while (sim.tick < llegaT) sim.step();
      let t0 = performance.now();
      for (let i = 0; i < 200; i++) sim.step();
      const msAntes = (performance.now() - t0) / 200;
      for (let i = 0; i < 3 * TICKS_PER_DAY && !m.as; i++) sim.step();
      let n = 0, total = 0, max = 0, ticks = 0, tRot = -1;
      const inicio = sim.tick;
      if (m.as) ellos = m.as.b.lado.filter((l) => l === 1).length;
      while (m.as && sim.tick - inicio < 2 * TICKS_PER_DAY) {
        t0 = performance.now();
        sim.step();
        const d = performance.now() - t0;
        if (tRot < 0 && m.as?.rot.length) tRot = sim.tick - inicio;
        total += d;
        max = Math.max(max, d);
        n++;
      }
      ticks = sim.tick - inicio;
      // La vuelta y los días de la herida de muerte (24 h en Clásico).
      for (let i = 0; i < (m.dias + 3) * TICKS_PER_DAY && ca.marchas.includes(m); i++) sim.step();
      for (let i = 0; i < 2 * TICKS_PER_DAY; i++) sim.step();
      const pe = sim.people as People;
      const muertosNos = gente.filter((q) => pe.dead[q]).length;
      const f: Fila = { seed, modo, muralla, fin, ticks, botin, cautivos, quedan, nos: gente.length, ellos, rot, muertosEllos, gravesEllos, muertosNos, tRot, msAntes: +msAntes.toFixed(3), msAsalto: +(n ? total / n : 0).toFixed(3), msMax: +max.toFixed(2) };
      filas.push(f);
      console.log(JSON.stringify(f));
    }

console.log("\nresumen (muralla · modo: fines | ticks medios | roto | muertos ellos | muertos nuestros | botín | cautivos | quedan atrás | ms/tick antes → asalto, máx)");
for (const muralla of [false, true])
  for (const modo of MODOS) {
    const fs = filas.filter((f) => f.muralla === muralla && f.modo === modo);
    if (!fs.length) continue;
    const cuenta: Record<string, number> = {};
    for (const f of fs) cuenta[f.fin] = (cuenta[f.fin] ?? 0) + 1;
    const media = (k: keyof Fila) => (fs.reduce((s, f) => s + (f[k] as number), 0) / fs.length).toFixed(2);
    console.log(`${muralla ? "muralla" : "abierta"} · ${modo}: ${JSON.stringify(cuenta)} | ${media("ticks")} | ${media("rot")} | ${media("muertosEllos")} | ${media("muertosNos")} | ${media("botin")} | ${media("cautivos")} | ${media("quedan")} | ${media("msAntes")} → ${media("msAsalto")}, máx ${Math.max(...fs.map((f) => f.msMax)).toFixed(1)}`);
  }
