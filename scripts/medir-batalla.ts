/**
 * La guerra, parte 1 (medición, no prueba): choques forzados en el valle de las pruebas de la defensa (40 × 40, una
 * boca con su sala), por semilla, modo y postura ("salir" o "cerrar"), con 16 colonos armados contra una hueste de `n`.
 * Corre igual antes (lances) y después (la batalla de verdad): solo usa la API pública de la defensa (`llega`, la carta
 * de la postura, `alChoque`). Escribe una línea JSON por choque y un resumen al final.
 * Uso: npx vite-node scripts/medir-batalla.ts -- [semillas=12] [n=14] [dias=6] [obras=0] [jefes=0] [sabe=0] [fingeClasico=0] [org=0]
 * Con `org` = 1 (8.º argumento) ("Organizar en paz"): antes de que lleguen, la milicia organizada como lo haría un jugador (la primera
 * escuadra en fila cerrada practicando cerrarla, la segunda de golpe, relevándose y persiguiendo, la última de cuidadores
 * si hay tres o más, los niños al fondo) con 16 días de práctica dados (grado 2); `org` = 0, lo que ponen los cabos.
 * Con `obras` = 1 (la guerra, parte 4): otra boca al oeste con su pasillo, tapiada con cuatro muros de piedra, y un
 * huerto de 3 × 2 al norte; cuenta muros que cayeron, túneles y casillas de huerto perdidas (`muros`, `tuneles`, `huerto`).
 * La guerra, parte 7 (jefes con carácter): `[jefes=0] [sabe=0] [fingeClasico=0]` después de `obras`. Con `jefes` = 1 cada
 * semilla se corre con los tres caracteres forzados (arrojado, paciente, astuto; el rasgo que manda en 85) y el resumen va
 * por modo/postura/carácter; `sabe` = 1 les hace saber que salimos (`hab[1]` = 100: el astuto puede fingir); con
 * `fingeClasico` = 1, Clásico también finge (para decidir si va: hoy solo Desquiciado). Cuenta `fingio` (empezaron a
 * retroceder), `vuelta` (alguien salió tras ellos y se dieron vuelta) y `jefeCae`. La guerra, parte 6 (bajo tierra): `oyen`
 * (oímos el pico), `contra` (la contramina les hundió el túnel), `fuego` y `fuegoCae` (la puerta de madera que arde y la
 * que cedió por el fuego) y `relevo` (escuadras que se relevaron en el pasillo).
 * La guerra, parte 8 (la guerra de cada era): `[eras=]` (9.º argumento), pares `nuestra:suya` separados por comas
 * (p. ej. `3:3,3:4,4:3`): cada semilla se corre con esas eras forzadas (`Defensa.erasForzadas`, sin el tope del modo) y
 * el resumen va por modo/postura/eras. Vacío: sin eras, como antes.
 * Cabo suelto de la parte 7 (cabos que no siguen la huida fingida): `[vet=0]` (10.º argumento): 1 = veteranos que nunca
 * vieron el ardid (Combate 12 para todos), 2 = esos veteranos ya lo vieron (todos en la memoria de la colonia), 3 = sin
 * oficio pero ya lo vieron. Cuenta `frenan` (un cabo frenó a los suyos) y `cuidado` (lo siguieron sin romper la fila).
 */
import { Sim } from "../src/core/sim";
import { Tile } from "../src/core/map";
import { Activity } from "../src/core/agents";
import { registerSystems } from "../src/core/systems";
import { TICKS_PER_DAY } from "../src/core/calendar";
import { defensaOf, FaseHostil } from "../src/core/defensa";
import { construirOf } from "../src/core/systems/construir";
import type { DificultadId } from "../src/content/dificultad";
import { PENSAR_DIF, PlanE, Papel } from "../src/content/batalla";
import { CampoMil } from "../src/content/milicia";
import { SKILL_COMBATE } from "../src/core/systems/worktypes";
import { NUM_SKILLS } from "../src/core/people/people";

const args = process.argv.slice(2).filter((a) => a !== "--");
const semillas = Number(args[0] ?? 12), n = Number(args[1] ?? 14), dias = Number(args[2] ?? 6), obras = Number(args[3] ?? 0) === 1;
const jefes = Number(args[4] ?? 0) === 1, sabe = Number(args[5] ?? 0) === 1, fingeClasico = Number(args[6] ?? 0) === 1, org = Number(args[7] ?? 0) === 1;
if (fingeClasico) (PENSAR_DIF.clasico.planes as number[]).push(PlanE.Fingir);
const CARS = jefes ? [0, 1, 2] : [-1];
const vet = Number(args[9] ?? 0);
const ERAS: (number[] | null)[] = args[8] ? args[8].split(",").map((p) => p.split(":").map(Number)) : [null];
const MUROS = [[6, 19], [7, 20], [6, 21], [5, 20]] as const;
const DAY = TICKS_PER_DAY;

function valle(seed: number, dif: DificultadId): Sim {
  const w = 40;
  const sim = new Sim({ w, h: w, d: 3, seed, colonists: 16 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  const c = w >> 1;
  for (let y = c - 3; y <= c + 3; y++) for (let x = c - 4; x <= c + 4; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(c, c, 0)] = Tile.Stair;
  m.tiles[m.idx(c, c, 1)] = Tile.Stair;
  if (obras) {
    for (let x = 6; x < c - 4; x++) m.tiles[m.idx(x, c, 1)] = Tile.Open;
    m.tiles[m.idx(6, c, 0)] = Tile.Stair;
    m.tiles[m.idx(6, c, 1)] = Tile.Stair;
    for (const [x, y] of MUROS) m.tiles[m.idx(x, y, 0)] = Tile.Rock;
    for (let y = 12; y <= 13; y++) for (let x = c - 1; x <= c + 1; x++) m.tiles[m.idx(x, y, 0)] = Tile.Farm;
  }
  m.version++;
  registerSystems(sim, { events: { director: false, goals: false }, eras: false, dificultad: dif } as Parameters<typeof registerSystems>[1]);
  if (obras) for (const [x, y] of MUROS) construirOf(sim)!.muros.add(m.idx(x, y, 0));
  defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}

type Fila = { eras: string; org: number; escuadras: number; modo: DificultadId; seed: number; postura: string; car: number; fingio: number; vuelta: number; jefeCae: number; choques: number; ganamos: number; perdimos: number; parejos: number; leves: number; graves: number; muerte: number; enElActo: number; bajasEllos: number; muertos: number; lances: number; ms: number; muros: number; tuneles: number; huerto: number; oyen: number; contra: number; fuego: number; fuegoCae: number; relevo: number; frenan: number; cuidado: number };
const filas: Fila[] = [];
for (const modo of ["calmo", "clasico", "caotico"] as const)
  for (const postura of ["salir", "cerrar"] as const)
    for (const carF of CARS)
    for (const er of ERAS)
    for (let s = 0; s < semillas; s++) {
      const seed = 300 + s;
      const sim = valle(seed, modo);
      const d = defensaOf(sim)!;
      sim.apply({ type: "defensa", act: "armar", on: true });
      if (org) {
        const mil = (nq: number, p: number, pos: number) => sim.apply({ type: "defensa", act: "mil", n: nq, p, pos });
        mil(0, CampoMil.Practica, 0);
        mil(0, CampoMil.Forma, 1);
        const E = d.mil.esc.length;
        if (E >= 2) {
          mil(1, CampoMil.Papel, Papel.Golpe);
          mil(1, CampoMil.Practica, 2);
          mil(1, CampoMil.Sigue, 1);
        }
        if (E >= 3) mil(E - 1, CampoMil.Papel, Papel.Cuidadores);
        mil(0, CampoMil.Ninos, 1);
        for (const e of d.mil.esc) if (e.pr >= 0) e.d[e.pr] = 16;
      }
      const f: Fila = { eras: er ? er.join(":") : "", org: org ? 1 : 0, escuadras: d.mil.escuadras().length, modo, seed, postura, car: -1, fingio: 0, vuelta: 0, jefeCae: 0, choques: 0, ganamos: 0, perdimos: 0, parejos: 0, leves: 0, graves: 0, muerte: 0, enElActo: 0, bajasEllos: 0, muertos: 0, lances: 0, ms: 0, muros: 0, tuneles: 0, huerto: 0, oyen: 0, contra: 0, fuego: 0, fuegoCae: 0, relevo: 0, frenan: 0, cuidado: 0 };
      if (vet === 1 || vet === 2) {
        const pp = sim.people as unknown as { skill: Uint8Array; count: number };
        const NS = NUM_SKILLS;
        for (let p = 0; p < pp.count; p++) pp.skill[p * NS + SKILL_COMBATE] = 12;
      }
      if (vet >= 2) {
        d.fv = [];
        for (let a = 0; a < sim.agents.count; a++) if (sim.agents.nameId[a] >= 0) d.fv.push(sim.agents.nameId[a]);
        d.fc = 1;
      }
      const say = sim.say.bind(sim);
      sim.say = (t: string) => (
        /rompieron el muro/.test(t) ? f.muros++ : /abrieron un túnel/.test(t) ? f.tuneles++ : 0,
        /oyó picar/.test(t) && f.oyen++, /hundieron el techo/.test(t) && f.contra++, /prendieron fuego a la puerta/.test(t) && f.fuego++,
        /ardió y cedió/.test(t) && f.fuegoCae++, /se releva en el pasillo/.test(t) && f.relevo++,
        /«¡Atrás, atrás!»/.test(t) && f.fingio++, /se dan vuelta/.test(t) && f.vuelta++, /cayó en la batalla/.test(t) && f.jefeCae++,
        /^No los siguieron/.test(t) && f.frenan++, /sin romper la fila:/.test(t) && f.cuidado++,
        say(t)
      );
      d.alChoque.push((res) => {
        f.choques++;
        if (res.cede === "ellos") f.ganamos++;
        else if (res.cede === "nosotros") f.perdimos++;
        else f.parejos++;
        f.lances += res.lances;
        for (const g of res.golpes) {
          if (g.bando === 1) {
            if (g.grado !== "leve") f.bajasEllos++;
            continue;
          }
          if (g.grado === "leve") f.leves++;
          else if (g.grado === "grave") f.graves++;
          else f.muerte++;
          if (g.enElActo) f.enElActo++;
        }
      });
      d.erasForzadas = er;
      const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
      d.erasForzadas = null;
      const h = d.hostiles.find((x) => x.id === id)!;
      if (h.jf && carF >= 0) {
        h.jf.car = carF;
        h.jf.r = [40, 40, 40, 50, 50];
        h.jf.r[carF] = 85;
      }
      if (sabe && h.cr) h.cr.hab[1] = 100;
      f.car = h.jf?.car ?? -1;
      for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
      sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf(postura) });
      const t0 = performance.now();
      for (let k = 0; k < dias * DAY && h.fase !== FaseHostil.Fuera; k++) sim.step();
      f.ms = Math.round(performance.now() - t0);
      for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] === Activity.Dead) f.muertos++;
      if (obras) for (let y = 12; y <= 13; y++) for (let x = 19; x <= 21; x++) if (sim.map.tiles[sim.map.idx(x, y, 0)] !== Tile.Farm) f.huerto++;
      filas.push(f);
      console.log(JSON.stringify(f));
    }
const res: Record<string, Record<string, number>> = {};
for (const f of filas) {
  const k = `${f.modo}/${f.postura}${jefes ? `/${["arrojado", "paciente", "astuto"][f.car] ?? "sin"}` : ""}${f.eras ? `/${f.eras}` : ""}`;
  const r = (res[k] ??= { fingio: 0, vuelta: 0, jefeCae: 0, partidas: 0, choques: 0, ganamos: 0, perdimos: 0, parejos: 0, leves: 0, graves: 0, muerte: 0, enElActo: 0, bajasEllos: 0, muertos: 0, lances: 0, ms: 0, muros: 0, tuneles: 0, huerto: 0, oyen: 0, contra: 0, fuego: 0, fuegoCae: 0, relevo: 0, frenan: 0, cuidado: 0 });
  r.partidas++;
  for (const c of ["fingio", "vuelta", "jefeCae", "choques", "ganamos", "perdimos", "parejos", "leves", "graves", "muerte", "enElActo", "bajasEllos", "muertos", "lances", "ms", "muros", "tuneles", "huerto", "oyen", "contra", "fuego", "fuegoCae", "relevo", "frenan", "cuidado"] as const) r[c] += f[c];
}
console.log("RESUMEN " + JSON.stringify(res));
