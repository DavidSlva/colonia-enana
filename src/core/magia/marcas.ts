/**
 * MD2 · las Marcas (ficha M2 de docs/diseno.md). Lo que se graba y sostiene: firmeza (el techo no cae a 5 casillas),
 * frescor (lo crudo se pudre a la mitad), guarda (una fiera no cruza el umbral), calma (sin pesadillas) y hallazgo (la
 * veta a 8 casillas se ve). La colonia las PROPONE con carta (lo intermedio, cimiento 13: Grabarla, Aquí no, Ahora no),
 * las repasa sola y avisa cuando una se gasta sin quien la repase. Se gastan en cuatro tramos (cimiento 21); muertas,
 * queda el surco oscuro. Una marca puede darse vuelta (desborde): primero LATE AL REVÉS (señal, con su carta y la
 * opción de borrarla desde la tarjeta) y a los `VUELTA_DIAS` obra su vuelta; nadie muere por ella.
 *
 * Lista con tope `MARCAS_TOPE` (64): las consultas de `st.arcano` la recorren entera (64 comparaciones, sin índice).
 */
import type { Magia } from "./index";
import { MARCAS_TOPE, MARCA_TRAMOS, type MarcaK } from "./api";
import type { MarcaG, PropuestaG } from "./estado";
import { MARCAS_DEF, MAGIA_MD2 } from "../../content/magia";
import { Tile } from "../map";
import { Activity, Tier } from "../agents";
import { HechoTipo } from "../cronica/api";
import { dateOf, TICKS_PER_DAY } from "../calendar";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf, OBJ_ESTANTES, OBJ_VASIJAS } from "../systems/vista";
import { obrasOf } from "../systems/obras";
import { eventsOf } from "../events";

const T = MAGIA_MD2.marca;
const D = MAGIA_MD2.desborde;
/** Días de señal antes de que obre la vuelta de una marca. */
export const VUELTA_DIAS = 2;
/** Desgaste por día (100 = muerta: unos cien días) y desde cuándo se repasa (Lo de siempre / Cuando aprieta). */
const GASTO_DIA = 1;
const REPASA_DESDE = 50;
const REPASA_APRIETA = 75;
const AVISO_DESDE = 75;
/** Días entre propuestas, alcance de cada marca y lo que la vuelta de frescor se lleva como mucho (raciones por colono). */
const PROPONE_CADA = 10;
const RADIO_FIRMEZA = 5;
const RADIO_GUARDA = 1;
const RADIO_HALLAZGO = 8;
const HIELO_TOPE_POR_COLONO = 2;
/** Saber de cada marca (las dos primeras, la marca tallada; las tres de la era del Bronce, las runas). */
export const SABER_MARCA: Readonly<Record<MarcaK, string>> = {
  firmeza: "marca_tallada",
  frescor: "marca_tallada",
  guarda: "runas_sostienen",
  calma: "runas_sostienen",
  hallazgo: "runas_sostienen",
};
/** Lo que abre cada una en el saber (las claves de `unlocks`). */
export const LLAVE_MARCA: Readonly<Record<MarcaK, string>> = {
  firmeza: "marca_firmeza",
  frescor: "marca_frescor",
  guarda: "marca_guarda",
  calma: "marca_calma",
  hallazgo: "marca_hallazgo",
};

const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{([a-z.]+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const nom = (k: MarcaK) => MARCAS_DEF[k].nombre.toLowerCase();

export const tramoDe = (m: { desgaste: number }): number => Math.min(MARCA_TRAMOS, 1 + Math.floor(m.desgaste / 25));
export const viva = (m: MarcaG): boolean => m.desgaste < MARCA_TRAMOS * 25 && !m.invertida;

/** Distancia en el mismo nivel (Chebyshev), o infinito. */
function cerca(mg: Magia, a: number, b: number, r: number): boolean {
  const m = mg.sim.map;
  return m.zOf(a) === m.zOf(b) && Math.abs(m.xOf(a) - m.xOf(b)) <= r && Math.abs(m.yOf(a) - m.yOf(b)) <= r;
}

// ---------------------------------------------------------------- lo que consultan los demás (puro)

/** La marca de firmeza viva que sostiene la casilla `i`, o null. */
export function firmezaEn(mg: Magia, i: number): MarcaG | null {
  for (const m of mg.st.marcas) if (m.k === "firmeza" && viva(m) && cerca(mg, m.i, i, RADIO_FIRMEZA)) return m;
  return null;
}
export function hayFrescor(mg: Magia): boolean {
  return mg.st.marcas.some((m) => m.k === "frescor" && viva(m));
}
export function guardaEn(mg: Magia, i: number): boolean {
  return mg.st.marcas.some((m) => m.k === "guarda" && viva(m) && cerca(mg, m.i, i, RADIO_GUARDA));
}

// ---------------------------------------------------------------- el día

/** Desgaste, repaso solo, aviso de la que se gasta, vueltas que obran y propuestas. */
export function diaMarcas(mg: Magia): void {
  const st = mg.st;
  const dia = mg.dia;
  for (const m of st.marcas.slice()) {
    if (m.vuelta >= 0) {
      if (dia >= m.vuelta) obrarVuelta(mg, m);
      continue;
    }
    if (m.desgaste >= MARCA_TRAMOS * 25) continue;
    m.desgaste = Math.min(MARCA_TRAMOS * 25, m.desgaste + GASTO_DIA);
    const desde = st.ajuste === "aprieta" ? REPASA_APRIETA : REPASA_DESDE;
    if (st.ajuste !== "nada" && m.desgaste >= desde) {
      const p = mg.elegir(SABER_MARCA[m.k], 5, -1);
      if (p >= 0) {
        m.desgaste = 0;
        mg.usar(p, 5, "marca", nom(m.k));
        st.stats.repasos++;
        mg.sim.say(fill(T.repaso, { "a.nombre": mg.nombre(p), marca: nom(m.k) }).slice(0, 120));
        continue;
      }
    }
    if (m.desgaste === AVISO_DESDE && mg.elegir(SABER_MARCA[m.k], 0, -1) < 0)
      mg.sim.addCard({ title: T.gastandoTitulo, text: fill(T.gastando, { marca: nom(m.k), d: MARCA_TRAMOS * 25 - m.desgaste }).slice(0, 230), options: [], gravity: "mala", lugar: m.i, source: "magia:marca:gasta" });
    if (m.desgaste >= MARCA_TRAMOS * 25) {
      mg.sim.say(fill(T.muerta, { marca: nom(m.k) }).slice(0, 120));
      mg.version++;
    }
  }
  st.noAqui = st.noAqui.filter((x) => x[1] > dia);
  if (st.ajuste !== "nada" && (st.propDia < 0 || dia - st.propDia >= PROPONE_CADA) && !st.props.length) proponer(mg);
}

/** El sitio de cada marca, o -1. */
function sitioDe(mg: Magia, k: MarcaK): number {
  const sim = mg.sim;
  const m = sim.map;
  switch (k) {
    case "firmeza": {
      const ev = eventsOf(sim);
      if (!ev) return -1;
      // La firmeza va donde caería el techo: el mayor vano sin apoyo (columnas.ts) o, si no hay, la sala mayor.
      const mt = ev.ctx.metrics;
      const vano = mt.vanoTiles();
      const room = vano.length ? vano : mt.roomTiles(mt.bigRoomSeed);
      return room.length ? room[room.length >> 1] : -1;
    }
    case "frescor": {
      const v = vistaOf(sim);
      return v?.objeto(OBJ_ESTANTES)?.pos ?? v?.objeto(OBJ_VASIJAS)?.pos ?? -1;
    }
    case "guarda": {
      for (let i = 0; i < m.w * m.h; i++) if (m.tiles[i] === Tile.Stair) return i;
      return -1;
    }
    case "calma": {
      const ob = obrasOf(sim);
      const ag = sim.agents;
      for (let a = 0; a < ag.count && ob; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) {
        const p = ob.lugarAsignado(a);
        if (p >= 0) return p;
      }
      return -1;
    }
    case "hallazgo": {
      const ag = sim.agents;
      let best = -1;
      for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && (best < 0 || m.zOf(ag.pos[a]) > m.zOf(best))) best = ag.pos[a];
      return best >= 0 && m.zOf(best) > 0 ? best : -1;
    }
  }
}

const DONDE: Record<MarcaK, [string, string]> = {
  firmeza: [T.dondeFirmeza, T.porqueFirmeza],
  frescor: [T.dondeFrescor, T.porqueFrescor],
  guarda: [T.dondeGuarda, T.porqueGuarda],
  calma: [T.dondeCalma, T.porqueCalma],
  hallazgo: [T.dondeHallazgo, T.porqueHallazgo],
};

/** La colonia propone la marca que más falta (una carta a la vez, cada `PROPONE_CADA` días). */
function proponer(mg: Magia): void {
  const st = mg.st;
  const sim = mg.sim;
  const orden: MarcaK[] = ["firmeza", "frescor", "guarda", "calma", "hallazgo"];
  for (const k of orden) {
    if (!mg.sabido(SABER_MARCA[k])) continue;
    if (st.marcas.some((m) => m.k === k && (viva(m) || m.vuelta >= 0))) continue;
    if (st.ajuste === "aprieta" && !(k === "frescor" ? mg.pudreHoy() >= 5 : mg.crisis())) continue;
    const i = sitioDe(mg, k);
    if (i < 0 || st.noAqui.some((x) => x[0] === i)) continue;
    const p = mg.elegir(SABER_MARCA[k], 10, -1);
    if (p < 0) return;
    const [donde, porque] = DONDE[k];
    const card = sim.addCard({
      title: T.proponeTitulo,
      text: fill(T.propone, { "a.nombre": mg.nombre(p), marca: nom(k), donde, porque, cuesta: MARCAS_DEF[k].cuesta }).slice(0, 230),
      options: [T.si, T.noAqui, T.no],
      auto: 0,
      gravity: "neutra",
      lugar: i,
      personId: p,
      source: `magia:propone:${k}`,
    });
    st.props.push({ card, k, i, autor: p });
    st.propDia = mg.dia;
    mg.version++;
    return;
  }
}

/** Respuesta a una propuesta (0 Grabarla, 1 Aquí no, 2 Ahora no). */
export function responder(mg: Magia, pr: PropuestaG, op: number): void {
  if (op === 0) grabar(mg, pr.k, pr.i, pr.autor);
  else if (op === 1) mg.st.noAqui.push([pr.i, mg.dia + 60]);
}

/** Lo que cuesta cada marca, en lo que hay: ocre (mineral), ceniza de hueso (hueso); la de guarda, dos de mineral. */
function pagar(mg: Magia, k: MarcaK): boolean {
  const sim = mg.sim;
  const sa = stoneAgeOf(sim);
  if (k === "frescor" || k === "calma") {
    if (!sa || sa.bone < 1) return false;
    sa.bone -= 1;
    return true;
  }
  const n = k === "guarda" ? 2 : 1;
  if (sim.stock.ore < n) return false;
  sim.stock.ore -= n;
  return true;
}

/** Graba la marca (con el desborde que la puede dar vuelta). */
export function grabar(mg: Magia, k: MarcaK, i: number, autor0: number): boolean {
  const sim = mg.sim;
  const st = mg.st;
  const autor = mg.puede(autor0, SABER_MARCA[k], 10) ? autor0 : mg.elegir(SABER_MARCA[k], 10, -1);
  if (autor < 0) return false;
  if (!pagar(mg, k)) {
    sim.say(fill(T.falta, { cuesta: MARCAS_DEF[k].cuesta }).slice(0, 120));
    return false;
  }
  if (st.marcas.length >= MARCAS_TOPE) {
    const muerta = st.marcas.findIndex((m) => m.desgaste >= MARCA_TRAMOS * 25 && m.vuelta < 0);
    st.marcas.splice(muerta >= 0 ? muerta : 0, 1);
  }
  const m: MarcaG = { k, i, c: 0, desgaste: 0, autor, dia: mg.dia, id: st.nextId++, vuelta: -1 };
  st.marcas.push(m);
  st.stats.marcas++;
  mg.usar(autor, 10, "marca", nom(k));
  const N = mg.nombre(autor);
  sim.say(fill(T.grabada, { "a.nombre": N, marca: nom(k) }).slice(0, 120));
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: autor, s: `magia:marca:${k}`, x: fill(T.cronica, { "a.nombre": N, marca: nom(k) }).slice(0, 100) });
  mg.primera("magia:marca", T.primera, fill(T.primeraTexto, { "a.nombre": N, marca: nom(k) }), autor, i);
  if (k === "hallazgo") {
    const v = vetaCerca(mg, i, RADIO_HALLAZGO);
    if (v >= 0) sim.say(fill(T.hallazgo, { d: Math.max(Math.abs(sim.map.xOf(v) - sim.map.xOf(i)), Math.abs(sim.map.yOf(v) - sim.map.yOf(i))) }).slice(0, 120));
  }
  const des = mg.desborde("marca", autor, 4, false);
  if (des) {
    m.invertida = true;
    m.vuelta = mg.dia + VUELTA_DIAS;
    const t = k === "firmeza" ? D.senalFirmeza : k === "frescor" ? D.senalFrescor : D.senalOtra;
    const texto = fill(t, { marca: nom(k), "a.nombre": N, d: VUELTA_DIAS });
    mg.contarDesborde("marca", "invertida", autor, i, texto, des, D.senalTitulo, "mala");
  }
  mg.version++;
  return true;
}

/** Una veta de mineral a `r` casillas de `i` en su nivel, o -1. */
export function vetaCerca(mg: Magia, i: number, r: number): number {
  const m = mg.sim.map;
  const x0 = m.xOf(i);
  const y0 = m.yOf(i);
  const z = m.zOf(i);
  let best = -1;
  let bd = 1 << 30;
  for (let y = Math.max(0, y0 - r); y <= Math.min(m.h - 1, y0 + r); y++)
    for (let x = Math.max(0, x0 - r); x <= Math.min(m.w - 1, x0 + r); x++) {
      const j = m.idx(x, y, z);
      if (m.tiles[j] !== Tile.Ore) continue;
      const d = (x - x0) ** 2 + (y - y0) ** 2;
      if (d < bd) (bd = d), (best = j);
    }
  return best;
}

/** La vuelta de una marca, pasados los días de su señal (si nadie la borró). Nadie muere por ella. */
function obrarVuelta(mg: Magia, m: MarcaG): void {
  const sim = mg.sim;
  m.vuelta = -1;
  let texto = "";
  const N = mg.nombre(m.autor);
  switch (m.k) {
    case "firmeza": {
      const i = casillaParaPegar(mg, m.i);
      if (i >= 0) {
        sim.map.setTile(i, Tile.Rock);
        sim.map.clearMark(i);
        eventsOf(sim)?.ctx.metrics.markDirty(sim.map.zOf(i));
      }
      texto = fill(D.pego, { marca: nom(m.k) });
      m.desgaste = MARCA_TRAMOS * 25; // queda el surco oscuro
      m.invertida = false;
      break;
    }
    case "frescor": {
      const pob = Math.max(1, sim.agents.alive);
      const n = Math.max(0, Math.min(Math.floor(sim.stock.food / 3), pob * HIELO_TOPE_POR_COLONO));
      sim.stock.food -= n;
      texto = fill(D.helo, { marca: nom(m.k), n });
      m.invertida = false; // "pero dura": desde ahora conserva
      break;
    }
    case "guarda":
      mg.animoTodos(D.encerrados, -2, 1);
      texto = fill(D.encerro, { marca: nom(m.k) });
      m.invertida = false;
      break;
    case "calma":
      mg.animoTodos(MAGIA_MD2.desborde.mirando.replace("{dios}", N), -2, 1);
      texto = fill(D.nadie, { marca: nom(m.k) });
      m.invertida = false;
      break;
    case "hallazgo":
      mg.animoTodos(D.sinVeta, -1, 2);
      texto = fill(D.vetaFalsa, { marca: nom(m.k) });
      m.desgaste = MARCA_TRAMOS * 25;
      m.invertida = false;
      break;
  }
  sim.addCard({ title: D.titulo, text: texto.slice(0, 230), options: [], gravity: "mala", lugar: m.i, personId: m.autor >= 0 ? m.autor : undefined, cause: MARCAS_DEF[m.k].invertida, porque: [MARCAS_DEF[m.k].invertida, texto.slice(0, 120)], source: `magia:vuelta:${m.k}` });
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: m.autor >= 0 ? m.autor : undefined, s: `magia:vuelta:${m.k}`, x: texto.slice(0, 100) });
  mg.version++;
}

/** Una casilla abierta junto a la marca sin nadie encima ni nada hecho (ni escalera, ni hoguera, ni huerto). */
function casillaParaPegar(mg: Magia, c: number): number {
  const sim = mg.sim;
  const m = sim.map;
  const ocupada = new Set<number>();
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.activity[a] !== Activity.Dead) ocupada.add(ag.pos[a]);
  const x0 = m.xOf(c);
  const y0 = m.yOf(c);
  const z = m.zOf(c);
  if (z === 0) return -1; // en la superficie no hay techo que pegue
  for (let r = 1; r <= 2; r++)
    for (let y = y0 - r; y <= y0 + r; y++)
      for (let x = x0 - r; x <= x0 + r; x++) {
        if (!m.inBounds(x, y, z)) continue;
        const i = m.idx(x, y, z);
        if (m.tiles[i] === Tile.Open && !ocupada.has(i) && m.marks[i] === 0) return i;
      }
  return -1;
}

/** Borrar una marca (orden del jugador desde la tarjeta): se apaga y deja de latir. */
export function borrar(mg: Magia, pos: number): boolean {
  const k = mg.st.marcas.findIndex((m) => m.i === pos);
  if (k < 0) return false;
  mg.st.marcas.splice(k, 1);
  mg.sim.say(T.borrada);
  mg.version++;
  return true;
}

/** Las líneas de la tarjeta de la casilla `i`. */
export function tarjetaMarcas(mg: Magia, i: number): string[] {
  const out: string[] = [];
  for (const m of mg.st.marcas) {
    if (m.i !== i) continue;
    const anio = dateOf((m.dia - 1) * TICKS_PER_DAY).year;
    let l = `${MARCAS_DEF[m.k].nombre} · ${fill(T.firma, { "a.nombre": mg.nombre(m.autor), anio })} · ${fill(T.tramo, { n: tramoDe(m) })}`;
    if (m.desgaste >= MARCA_TRAMOS * 25) l = `${MARCAS_DEF[m.k].nombre} · ${fill(T.muerta, { marca: nom(m.k) })}`;
    out.push(l);
    if (m.invertida) out.push(fill(T.tarjetaInvertida, { que: MARCAS_DEF[m.k].invertida }));
  }
  return out;
}

export { nom as nombreMarca, fill };
