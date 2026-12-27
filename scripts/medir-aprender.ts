/**
 * Medición (no prueba) de las ciudades vecinas, parte 4: cuánto adelanta APRENDER MIRANDO y cuánto COPIAN ELLOS. Solo
 * el mundo de fuera, estación por estación, 30 años (como medir-vecinos y medir-huellas), con la colonia pasando de
 * era en los años 2, 10 y 20. Lo que la colonia sabe es un modelo: todo lo mirable de las eras anteriores a la suya;
 * lo de su era se va sabiendo a lo largo de la era (en orden fijo), y lo que se miró cuenta como adelanto.
 *  - Una caravana por año a la ciudad viva más cercana a 12 celdas o menos (la regla real `elegirMirar`, con sus topes)
 *    que vuelve con vida; cada saber adelantado ahorra `pct × costo / 100` días de indagación.
 *  - Un trato por estación con esa misma ciudad (más la caravana del año, que solo mira): lo copiado por la regla real
 *    (`Vecinos.estacion`); contra la misma semilla sin tratos ni caravanas (pasos de era de más).
 * Uso: npx vite-node scripts/medir-aprender.ts -- <calmo|clasico|caotico> <semilla>
 * Escribe una línea JSON.
 */
import { Sim } from "../src/core/sim";
import { registerSystems } from "../src/core/systems";
import { newWorldChoice, siteAt, worldOf } from "../src/core/world";
import { historiaDe, conRuinas } from "../src/core/historia";
import { REAL_SITE } from "../src/core/testing/estrategia";
import { TICKS_PER_SEASON } from "../src/core/calendar";
import type { DificultadId } from "../src/content/dificultad";
import { vecinosOf } from "../src/core/vecinos";
import { exteriorOf } from "../src/core/exterior";
import { erasOf } from "../src/core/eras";
import { elegirMirar, eraDeSaber, COPIA_MIRAR } from "../src/core/vecinos/aprender";
import { DESCUBRIMIENTOS } from "../src/content/saber";

const args = process.argv.slice(2).filter((a) => a !== "--");
const modo = args[0] as DificultadId;
const seed = Number(args[1]);
const COL = [0, 2, 10, 20];
const ANIOS = 30;

const def = new Map(DESCUBRIMIENTOS.map((d) => [d.id, d]));
const porEra = (e: number) => DESCUBRIMIENTOS.filter((d) => !d.rare && d.domain !== "arcano" && eraDeSaber(d.era) === e).map((d) => d.id);

function correr(conNosotros: boolean) {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, { dificultad: modo });
  const v = vecinosOf(sim)!;
  const w = worldOf(sim)!;
  const ex = exteriorOf(sim)!;
  const adelanto = new Map<string, number>(); // saber → % adelantado por mirar
  let visitas = 0, conAlgo = 0, ahorrado = 0, costoAprendido = 0, pasos = 0;
  for (let q = 1; q <= ANIOS * 4; q++) {
    sim.tick = q * TICKS_PER_SEASON;
    const anio = Math.floor((q - 1) / 4);
    const col = COL.filter((a) => a <= anio).length - 1;
    erasOf(sim)!.st.era = col;
    // Lo que sabemos: lo de las eras anteriores; de la nuestra, una parte que crece con los años que llevamos en ella.
    const ini = COL[col] ?? 0;
    const fin = COL[col + 1] ?? ini + 12;
    const suya = porEra(col);
    const nSuya = Math.floor((suya.length * (anio - ini + 1)) / Math.max(1, fin - ini));
    const sabe = new Set<string>([...Array.from({ length: col }, (_x, e) => porEra(e)).flat(), ...suya.slice(0, nSuya)]);
    const entiende = (id: string) => (def.get(id)?.requires ?? []).every((g) => g.length === 0 || g.some((r) => sabe.has(r)));
    const cerca = w.world.clans.filter((c) => !w.gone[c.id] && w.distance(c) <= 12).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0];
    if (conNosotros && cerca) {
      w.trades[cerca.id]++; // un trato por estación
      if (q % 4 === 0) {
        visitas++;
        const f = v.fichas[cerca.id];
        if (col > f.e) {
          f.a = Math.min(100, f.a + COPIA_MIRAR);
          f.cn = (f.cn ?? 0) + COPIA_MIRAR;
        }
        const ver = elegirMirar(w.world.seed, cerca.id, v.saberesDe(cerca.id), v.fichas.map((x) => x.ap), sim.tick, (id) => sabe.has(id), entiende);
        if (ver.length) conAlgo++;
        for (const x of ver) {
          (f.ap ??= []).push([x.id, sim.tick]);
          adelanto.set(x.id, Math.min(99, (adelanto.get(x.id) ?? 0) + x.pct));
        }
      }
    }
    const antesE = v.fichas.map((f) => f.e);
    w.runSeason();
    ex.estacion();
    v.estacion();
    sim.cards = [];
    v.fichas.forEach((f, k) => {
      if ((antesE[k] ?? f.e) < f.e) pasos++;
    });
    // Lo que se aprendió esta estación (el modelo): su costo y lo que ya se había adelantado mirando.
    const nSig = Math.floor((suya.length * (anio - ini + 1 + (q % 4 === 0 ? 1 : 0))) / Math.max(1, fin - ini));
    if (q % 4 === 0)
      for (const id of suya.slice(nSuya, nSig)) {
        const cost = def.get(id)?.cost ?? 0;
        costoAprendido += cost;
        ahorrado += Math.floor((cost * (adelanto.get(id) ?? 0)) / 100);
      }
  }
  const tratos = w.trades.reduce((s, t) => s + t, 0);
  const cn = sim.cronica?.facts({ prefijo: "vecinos:copian" }).length ?? 0;
  return { visitas, conAlgo, saberes: adelanto.size, ahorrado, costoAprendido, pasos, tratos, copianCronica: cn, eraMedia: v.fichas.filter((_f, k) => !w.gone[k]).reduce((s, f) => s + f.e, 0) };
}

const con = correr(true);
const sin = correr(false);
console.log(JSON.stringify({ modo, seed, con, sin, pasosDeMas: con.pasos - sin.pasos }));
