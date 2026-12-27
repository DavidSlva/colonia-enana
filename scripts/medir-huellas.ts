/**
 * Medición (no prueba) de las ciudades vecinas, parte 3: lo roto y su reparación. Solo el mundo de fuera, estación por
 * estación (como el prototipo del anexo y la medición de 30 años de la parte 1), con la colonia pasando de era en los
 * años 2, 10 y 20. Para cada semilla y modo cuenta, a los 8 y a los 30 años: ciudades vivas con algo roto (sin contar
 * la ceniza), ruinas con algo roto, cuántas veces se rompió una ciudad (por crisis o por guerra de fuera) y cuánto tardó
 * en quedar sana (en estaciones, desde que algo se rompió hasta que no quedó nada visible).
 * Uso: npx vite-node scripts/medir-huellas.ts -- <calmo|clasico|caotico> <semilla>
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
import { cuentaRoto } from "../src/core/vecinos/roto";
import { exteriorOf } from "../src/core/exterior";
import { erasOf } from "../src/core/eras";

const args = process.argv.slice(2).filter((a) => a !== "--");
const modo = args[0] as DificultadId;
const seed = Number(args[1]);

const ch = newWorldChoice(seed);
const sg = ch.suggestions[seed % ch.suggestions.length];
const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
registerSystems(sim, { dificultad: modo });
const v = vecinosOf(sim)!;
const w = worldOf(sim)!;
const ex = exteriorOf(sim)!;
const COL = [0, 2, 10, 20];
const desde = new Map<number, number>();
const tardo: number[] = [];
let roturas = 0;
const foto: Record<string, unknown> = {};
const ver = (k: number) => (v.fichas[k]?.r ? cuentaRoto(v.fichas[k].r) : { casillas: 0, casas: 0 });
for (let q = 1; q <= 30 * 4; q++) {
  sim.tick = q * TICKS_PER_SEASON;
  const anio = Math.floor((q - 1) / 4);
  erasOf(sim)!.st.era = COL.filter((a) => a <= anio).length - 1;
  const antes = v.fichas.map((f) => f.r?.length ?? 0);
  w.runSeason();
  ex.estacion();
  v.estacion();
  sim.cards = [];
  v.fichas.forEach((f, k) => {
    const r = ver(k);
    const hay = r.casillas + r.casas > 0;
    if ((f.r?.length ?? 0) > (antes[k] ?? 0)) roturas++;
    if (hay && !desde.has(k) && !w.gone[k]) desde.set(k, q);
    if (!hay && desde.has(k)) {
      tardo.push(q - desde.get(k)!);
      desde.delete(k);
    }
  });
  if (q === 8 * 4 || q === 30 * 4) {
    const vivas = w.world.clans.filter((c) => !w.gone[c.id]);
    foto[`a${q / 4}`] = {
      vivas: vivas.length,
      rotas: vivas.filter((c) => { const r = ver(c.id); return r.casillas + r.casas > 0; }).length,
      ruinasRotas: w.world.clans.filter((c) => w.gone[c.id] && ver(c.id).casillas + ver(c.id).casas > 0).length,
      roturas,
      reparadas: tardo.length,
      sinReparar: desde.size,
      tardo: tardo.slice().sort((a, b) => a - b),
    };
  }
}
console.log(JSON.stringify({ modo, seed, ...foto }));
