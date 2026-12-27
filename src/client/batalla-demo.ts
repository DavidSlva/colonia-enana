/**
 * La guerra, parte 1 ("Batalla en casa"), solo con `?demo=batalla&caso=campo|boca|puerta|escuadras` (sin consola, por enlace):
 * una partida de demo nueva (no se autoguarda: al recargar sin `?demo` vuelve la tuya) y una hueste de catorce que ya
 * acampó. `campo`: salimos al paso y la batalla es en el pasto, frente a la boca; `boca`: entran por la escalera abierta
 * y se pelea en el pie de la boca; `puerta`: la boca cerrada con su barricada, la golpean y, si cede, bajan. Todo pasa
 * de verdad (el motor de `core/batalla`): la cámara no se mueve sola; «Seguir la pelea» la lleva. La guerra, parte 2:
 * `escuadras` es el campo con cuatro de honda de verdad (hondas de fibra en la mano): los cabos arman una escuadra de
 * honderos que tira desde atrás, y los estandartes se arrastran para mandarlas. La guerra, parte 3 (el enemigo piensa):
 * `piensa` cierra dos bocas (la segunda al otro lado) y los deja acampados: sus exploradores dan la vuelta, ven lo que
 * ven, y su jefe grita lo que decide (romper la más floja, cercar o irse); al irse, la barra dice por qué. `rodean` es
 * el campo con una hueste que sabe que solemos salir: una escuadra nos sujeta y las demás rodean (sus estandartes rojos
 * se ven cuando los nuestros los ven). La guerra, parte 4: `muro` tapia la boca con cuatro muros de piedra (en Calmo la
 * demo pasa a Clásico: en Calmo no rompen nada tuyo) y la cierra: golpean el muro que más los acerca hasta que cae, y
 * la barra dice cuál y por qué; `tunel` (en Desquiciado) cierra la boca y su jefe manda cavar al lado: se oye el pico y a
 * las seis horas sale la escalera nueva por donde bajan (parte 6: cavaban desde hacía horas y se oyó tarde: la contramina
 * no llega). La guerra, parte 6 (bajo tierra): `mina` (en Desquiciado) es el mismo túnel oído a tiempo: se oye el pico
 * abajo, los nuestros salen a cavar la contramina y le hunden el techo antes de que abran. La guerra, parte 7 (jefes con carácter): `jefe` (en Desquiciado)
 * trae a un jefe astuto con nombre que ya vino una vez y perdió, y que sabe que salimos: en el campo finge que huye
 * («¡Atrás, atrás!»), y si los nuestros salen tras ellos se da vuelta con la escuadra escondida; al irse, la barra dice
 * por qué lo hizo y en qué se equivocó. `jefe-arrojado` y `jefe-paciente` traen a los otros dos caracteres (sin fingir).
 * Cabo suelto de la parte 7: `jefe-veteranos` es el mismo jefe astuto, pero los nuestros ya vieron ese ardid una vez (la
 * colonia los recuerda): cuando retroceden, los cabos que lo reconocen frenan a los suyos y lo dicen en la barra.
 * "Organizar en paz": `paz` organiza la milicia antes de que
 * lleguen (todos armados en tres escuadras: escudos en fila cerrada que practicaron cerrarla, una de golpe que se releva
 * y persigue, y cuidadores atrás; los niños al fondo; la práctica dada para la demo) y salen al campo: el panel 🛡 muestra
 * las escuadras con lo que les pusiste. La guerra, parte 8: `era` (`&era=N&ellos=M`) es el campo con las eras forzadas y
 * tres escuadras (escudos, lanzas y tiro): en 3D cada lado lleva lo de su era (el arma por papel, escudo, casco, peto,
 * la radio del cabo) y su estandarte tiene el estilo de la era.
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { construirOf } from "../core/systems/construir";
import { Caracter, PlanE } from "../content/batalla";
import { claveBando } from "../core/defensa";
import { nombreRespaldo, semillaNombre } from "../core/batalla/jefes";
import { Activity, Tier } from "../core/agents";
import { defensaOf, FaseHostil } from "../core/defensa";
import { TICKS_POR_HORA } from "../core/guerra/api";
import { elaboracionOf } from "../core/elaboracion";
import { armasOf, ARMERO } from "../core/elaboracion/armas";
import { Arma, Grado, MAT_FIBRA } from "../content/formas";
import { Papel } from "../content/batalla";
import { CampoMil } from "../content/milicia";
import { GUERRA_ERAS, GUERRA_ERAS_TX } from "../content/guerra-eras";

/** La guerra, parte 8: la línea de la demo de las eras. */
function demoEraTx([a, b]: [number, number]): string {
  return `Demo: nosotros con lo de ${GUERRA_ERAS_TX.era[a]} (${GUERRA_ERAS_TX.lleva[a]}); ellos con lo de ${GUERRA_ERAS_TX.era[b]}.`;
}

export function demoBatalla(sim: Sim, caso0: string): string {
  const d = defensaOf(sim);
  if (!d) return "Sin la defensa no hay batalla.";
  // La guerra, parte 8: "era:N:M" (campo) o "era-puerta:N:M" (la boca cerrada): las eras de la batalla, solo en la demo.
  let caso = caso0;
  let eras: [number, number] | null = null;
  if (/^era(-puerta)?:/.test(caso0)) {
    const [k, a, b] = caso0.split(":");
    const top = GUERRA_ERAS.length - 1;
    eras = [Math.max(0, Math.min(top, Number(a) | 0)), Math.max(0, Math.min(top, Number(b) | 0))];
    caso = k === "era-puerta" ? "puerta" : "escuadras";
    d.erasForzadas = eras;
    if (d.dif === "calmo" && k === "era-puerta") d.dif = "clasico"; // en Calmo no rompen nada tuyo
  }
  const m = sim.map;
  const ag = sim.agents;
  let a0 = -1;
  for (let a = 0; a < ag.count && a0 < 0; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.pos[a] < m.w * m.h) a0 = a;
  if (a0 < 0) return "No hay nadie arriba para la demo.";
  const x = m.xOf(ag.pos[a0]), y = m.yOf(ag.pos[a0]);
  if (caso !== "campo" && caso !== "rodean" && !caso.startsWith("jefe") && m.d > 1) {
    // Una boca con su sala al pie (la de una colonia que ya bajó).
    const bx = Math.min(m.w - 6, x + 5);
    for (let yy = y - 3; yy <= y + 3; yy++) for (let xx = bx - 4; xx <= bx + 4; xx++) if (m.inBounds(xx, yy, 1)) m.setTile(m.idx(xx, yy, 1), Tile.Open);
    m.setTile(m.idx(bx, y, 0), Tile.Stair);
    m.setTile(m.idx(bx, y, 1), Tile.Stair);
    if (caso === "piensa") {
      // La segunda boca, al otro lado, con su pasillo abajo hasta la sala.
      const cx = Math.max(5, x - 9);
      for (let xx = cx; xx <= bx - 4; xx++) if (m.inBounds(xx, y, 1)) m.setTile(m.idx(xx, y, 1), Tile.Open);
      m.setTile(m.idx(cx, y, 0), Tile.Stair);
      m.setTile(m.idx(cx, y, 1), Tile.Stair);
    }
  }
  let boca = -1;
  if ((caso === "muro" || caso === "tunel" || caso === "mina") && m.d > 1) {
    boca = m.idx(Math.min(m.w - 6, x + 5), y, 0);
    d.dif = caso === "tunel" || caso === "mina" ? "caotico" : d.dif === "calmo" ? "clasico" : d.dif;
  }
  if (caso === "muro" && boca >= 0) {
    const co = construirOf(sim);
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const i = m.idx(m.xOf(boca) + dx, m.yOf(boca) + dy, 0);
      m.setTile(i, Tile.Rock);
      co?.muros.add(i);
    }
  }
  sim.stock.food = Math.max(sim.stock.food, 500);
  sim.apply({ type: "defensa", act: "armar", on: true });
  if (caso === "escuadras") darHondas(sim, 4);
  if (caso === "paz") organizar(sim);
  // Parte 8, la vista: en la demo de las eras, tres escuadras (escudos, lanzas y tiro) para que se vea lo de cada papel.
  if (eras && caso === "escuadras") organizar(sim, [Papel.Escudos, Papel.Lanzas, Papel.Honderos]);
  // Parte 7: el jefe de la demo, como si su pueblo ya lo recordara (vino una vez y perdió).
  const jefeCaso = caso === "jefe" || caso === "jefe-veteranos" ? Caracter.Astuto : caso === "jefe-arrojado" ? Caracter.Arrojado : caso === "jefe-paciente" ? Caracter.Paciente : -1;
  if (jefeCaso >= 0) {
    d.dif = "caotico";
    const clave = claveBando({ k: "clan", clan: 1 });
    const n = sim.lengua ? sim.lengua.name(2, "persona", semillaNombre(sim.seed, clave, 0)).word : nombreRespaldo(sim.seed, clave, 0);
    const r = [40, 40, 40, 50, 50];
    r[jefeCaso] = 90;
    d.mem.j[clave] = { n, car: jefeCaso, r, g: 0, ve: 1, de: 1, t: sim.tick };
  }
  if (caso === "jefe-veteranos") {
    // Todos los de arriba estuvieron la vez que fingieron huir (la colonia los recuerda).
    d.fv = [];
    for (let a = 0; a < ag.count; a++) if (ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) d.fv.push(ag.nameId[a]);
    d.fc = 1;
  }
  const id = d.llega({ k: "clan", clan: 1 }, -1, 14, { nombre: "los de la demo", razon: "La demo de la batalla", piedra: 10, mineral: 0 });
  const h = d.hostiles.find((q) => q.id === id);
  if (!h) return "No llegó nadie.";
  // Ya acamparon: sin la marcha ni la carta de la postura.
  h.tCamp = sim.tick;
  h.tFase = sim.tick - 100 * TICKS_POR_HORA;
  const priv = d as unknown as { empezar(h: unknown, donde: string, c?: unknown): void; cerrarBocas(): void; cavar(h: unknown, pl: unknown): void };
  if (boca >= 0) {
    h.postura = "cerrar";
    priv.cerrarBocas();
    h.fase = FaseHostil.Asedian;
    h.tx = sim.tick;
    if (caso === "muro") {
      priv.empezar(h, "puerta", d.cerradas.find((c) => c.pos === boca));
      return "Demo: la boca está tapiada con muros; no tienen otro camino que romper uno.";
    }
    h.pl = { plan: PlanE.Cavar, obj: boca, t: sim.tick, g: 0 };
    priv.cavar(h, h.pl);
    if (!h.cv) return "Demo: no hay dónde cavar junto a la boca (agua, roca labrada o niños abajo).";
    if (caso === "mina") return "Demo: se oye el pico abajo, junto a la boca; los nuestros salen a cortarles el túnel antes de que abran.";
    // Parte 4 tal cual: cavaban desde hacía horas cuando se oyó (la contramina llega tarde).
    h.cv.h = 1;
    return "Demo: la puerta no cede; su jefe mandó cavar al lado hace horas y se oyó tarde.";
  }
  if (caso === "piensa" && d.bocas().length) {
    // Acampados frente a la boca que buscaban; cerramos todo y que miren.
    h.postura = "cerrar";
    priv.cerrarBocas();
    h.fase = FaseHostil.Asedian;
    h.tx = sim.tick;
    return "Demo: cerramos las dos bocas; ellos salen a mirar y su jefe decide con lo que ve.";
  }
  if ((caso === "rodean" || jefeCaso === Caracter.Astuto) && h.cr) {
    // Su pueblo recuerda que salimos al paso: vienen a rodear.
    h.cr.hab = [0, 100];
    h.cr.nos = 16;
  }
  if (caso === "campo" || caso === "escuadras" || caso === "rodean" || caso === "paz" || jefeCaso >= 0 || !d.bocas().length) {
    h.fase = FaseHostil.Acampan;
    h.postura = "salir";
    priv.empezar(h, "campo");
    if (eras) return demoEraTx(eras);
    if (caso === "paz") return "Demo: la milicia que organizaste en paz sale al campo: escudos en fila cerrada, los de golpe que persiguen y los cuidadores atrás.";
    if (caso === "jefe-veteranos") return `Demo: los guía ${h.jf?.n ?? "su jefe"}, el astuto; los nuestros ya le vieron fingir que huía. Miren si lo siguen.`;
    if (jefeCaso >= 0) return `Demo: los guía ${h.jf?.n ?? "su jefe"}; salimos al paso. Escuchen lo que grita.`;
    return caso === "rodean" ? "Demo: salimos al paso y ellos saben que salimos: miren los costados." : "Demo: salimos al paso; la batalla es en el campo.";
  }
  h.postura = "cerrar";
  h.fase = FaseHostil.Asedian;
  if (caso === "puerta") {
    priv.cerrarBocas();
    priv.empezar(h, "puerta");
    if (eras) return demoEraTx(eras);
    return "Demo: golpean la barricada de la boca.";
  }
  priv.empezar(h, "boca");
  return "Demo: bajan por la boca abierta; se pelea al pie de la escalera.";
}

/**
 * "Organizar en paz", solo la demo: las órdenes de milicia que daría un jugador (por `sim.apply`, como desde el panel),
 * en tres escuadras, y la práctica dada (lo que tardaría semanas).
 */
function organizar(sim: Sim, papeles?: readonly Papel[]): void {
  const d = defensaOf(sim)!;
  const mil = (n: number, p: number, pos: number) => sim.apply({ type: "defensa", act: "mil", n, p, pos });
  mil(0, CampoMil.Ninos, 1); // la primera orden congela lo de los cabos
  const todos = d.mil.esc.flatMap((e) => e.g);
  todos.forEach((p, k) => {
    const n = k % 3;
    if (n < d.mil.esc.length && d.mil.esc[n].g.includes(p)) return;
    mil(Math.min(n, d.mil.esc.length), CampoMil.Pasa, p);
  });
  const E = d.mil.esc.length;
  if (papeles) {
    // Parte 8 (vista): solo los papeles, con la práctica dada (lo demás, lo del cabo).
    papeles.forEach((p, n) => n < E && mil(n, CampoMil.Papel, p));
    for (const e of d.mil.esc) if (e.pr >= 0) e.d[e.pr] = 32;
    return;
  }
  mil(0, CampoMil.Papel, Papel.Escudos);
  mil(0, CampoMil.Forma, 1);
  mil(0, CampoMil.Practica, 0);
  if (E >= 2) {
    mil(1, CampoMil.Papel, Papel.Golpe);
    mil(1, CampoMil.Practica, 2);
    mil(1, CampoMil.Sigue, 1);
  }
  if (E >= 3) mil(2, CampoMil.Papel, Papel.Cuidadores);
  for (const e of d.mil.esc) if (e.pr >= 0) e.d[e.pr] = 32;
}

/** Parte 2, solo la demo: `n` de los de arriba con una honda de fibra en la mano (lo que llevaban vuelve al estante). */
function darHondas(sim: Sim, n: number): void {
  const el = elaboracionOf(sim);
  const ar = armasOf(sim);
  if (!el || !ar) return;
  const ag = sim.agents;
  let dados = 0;
  for (let a = ag.count - 1; a >= 0 && dados < n; a--) {
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
    const l = ar.llevaDe(a);
    if (l && l.arma >= 0) el.holder[l.arma] = ARMERO;
    const k = el.ponerAjena(Arma.Honda, MAT_FIBRA, Grado.Comun);
    el.holder[k] = a;
    el.version++;
    dados++;
  }
}
