/**
 * Fase 10, tramo 10i (Ficha 10i de docs/diseno.md): lo que la pantalla ve de las eras 3 a 6, armado en el worker.
 *  - `edadesFoto(sim)`: `Snapshot.edades` (EdadesFoto del contrato y EdadesPantalla de protocol.ts) con lo de cada tramo
 *    que ya está en el núcleo: vehículos y caminos (10b, `carrosFoto`), máquinas, redes y trazos (10d,
 *    `fuerzaOf(sim).foto()`), el puesto del mercado (10e, `mercadoOf(sim).vista()`), el archivo por dentro (10c) y quién
 *    sopla, palea, martilla o empuja (10a y 10b). Devuelve null si nada cambió desde la última foto (viaja solo cuando
 *    cambia) y `{}` una vez cuando todo desaparece.
 *  - `edadesTarjeta(sim, i)`: lo de la tarjeta de la casilla (`TileMsg.edades`): la obra de fuerza con su barra, el
 *    piso de carro, los vehículos y el mercado si se tocó la balanza, el puesto, el peaje o la ceca.
 * Solo lee: no cambia la partida ni su `stateHash` (lo prueba edades-vista.test.ts).
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { Activity, Tier } from "../core/agents";
import type { EdadesFoto } from "../core/edades/api";
import { OBJ_EDADES, VEHICULOS } from "../core/edades/api";
import type { EdadesPantalla, EdadesTarjeta } from "../core/protocol";
import { POSE_EDAD } from "../core/protocol";
import { carrosOf, carrosFoto } from "../core/carros";
import { fuerzaOf } from "../core/fuerza";
import { mercadoOf } from "../core/mercado";
import { metalOf } from "../core/metal";
import { escritoOf } from "../core/escrito";
import { vistaOf } from "../core/systems/vista";
import { NOMBRE_VEHICULO } from "../content/carros";

export type EdadesVista = EdadesFoto & EdadesPantalla;

/** Nombre de cada piso de carro (`CaminoTipo` de src/core/carros/caminos.ts). */
const PISO: Readonly<Record<number, string>> = {
  1: "Camino allanado: todos pasan más rápido y el carro va al doble.",
  2: "Tablones sobre el barro: el carro no se hunde.",
  3: "Rampa de carro: el carro y la carretilla suben y bajan por aquí.",
  4: "Vía: la vagoneta va y viene sola entre sus dos puntas.",
  8: "Montón de la cantera: piedra suelta que solo trae un vehículo.",
  9: "Camino propuesto por la carta de los atascos (todavía no se allana).",
};

// ------------------------------------------------------------------ el puesto del mercado

/**
 * Dónde van la balanza, el puesto, el peaje y la ceca: solo lo que la colonia ya usa, en el suelo libre más cercano al
 * fuego más viejo (a 2 o más casillas, sin pisar ni tocar otro objeto). Puro y determinista: lo mismo para la foto y la tarjeta.
 */
export function mercadoPuestos(sim: Sim): [number, number][] {
  const me = mercadoOf(sim);
  const vi = vistaOf(sim);
  if (!me || !vi || !me.activo()) return [];
  const quiere: number[] = [];
  if (me.abre("balanza")) quiere.push(OBJ_EDADES.balanza);
  if (me.abre("patio") || me.mercaderes.length) quiere.push(OBJ_EDADES.puesto);
  if (me.peaje) quiere.push(OBJ_EDADES.peaje);
  if (me.mon) quiere.push(OBJ_EDADES.ceca);
  if (!quiere.length) return [];
  const c = vi.hogueraVieja();
  if (c < 0) return [];
  const m = sim.map;
  const cx = m.xOf(c), cy = m.yOf(c), cz = m.zOf(c);
  const out: [number, number][] = [];
  const usadas = new Set<number>();
  for (let r = 2; r <= 8 && out.length < quiere.length; r++)
    for (let dy = -r; dy <= r && out.length < quiere.length; dy++)
      for (let dx = -r; dx <= r && out.length < quiere.length; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
        const i = m.idx(x, y, cz);
        if (m.tiles[i] !== Tile.Open || vi.ocupa(i) || usadas.has(i)) continue;
        // Ni pegado a otro objeto (la repisa, el banco, la hoguera): su tarjeta y su silueta quedan solas.
        let pegado = false;
        for (let ey = -1; ey <= 1 && !pegado; ey++)
          for (let ex = -1; ex <= 1 && !pegado; ex++) {
            const nx = x + ex, ny = y + ey;
            if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
            const j = m.idx(nx, ny, cz);
            if (j !== i && (vi.ocupa(j) || m.tiles[j] === Tile.Hearth)) pegado = true;
          }
        if (pegado) continue;
        // Que no quede pegado a otro puesto: se lee mejor de a uno.
        if ([...usadas].some((u) => Math.abs(m.xOf(u) - x) + Math.abs(m.yOf(u) - y) < 2)) continue;
        usadas.add(i);
        out.push([i, quiere[out.length]]);
      }
  return out;
}

// ------------------------------------------------------------------ las manos

/** Agente vivo y detallado de cada persona (las tandas y las carboneras guardan personas). */
function agentesPorPersona(sim: Sim): Map<number, number> {
  const ag = sim.agents, out = new Map<number, number>();
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) out.set(ag.nameId[a], a);
  return out;
}

/** ¿Está el agente a `r` casillas (o menos) de la casilla `i`, en su nivel? */
function cerca(sim: Sim, a: number, i: number, r: number): boolean {
  const m = sim.map, p = sim.agents.pos[a];
  return i >= 0 && m.zOf(p) === m.zOf(i) && Math.max(Math.abs(m.xOf(p) - m.xOf(i)), Math.abs(m.yOf(p) - m.yOf(i))) <= r;
}

/** Quién sopla el fuelle, palea la carbonera, martilla junto al horno o empuja la carretilla, a la vista. */
function poses(sim: Sim): number[] {
  const out: number[] = [];
  const mo = metalOf(sim);
  const car = carrosOf(sim);
  if (!mo && !car) return out;
  const pa = agentesPorPersona(sim);
  const vi = vistaOf(sim);
  if (mo) {
    const t = mo.tanda;
    if (t && t.inicio >= 0) {
      const fu = vi?.objeto(OBJ_EDADES.fuelle);
      const so = pa.get(t.sopla);
      if (so !== undefined && fu && cerca(sim, so, fu.pos, 1)) out.push(so, POSE_EDAD.soplar);
      const fd = pa.get(t.quien);
      if (fd !== undefined && fd !== so && cerca(sim, fd, mo.horno, 2)) out.push(fd, POSE_EDAD.martillar);
    }
    for (const c of mo.carb) {
      const a = pa.get(c.carbonero);
      if (a !== undefined && cerca(sim, a, c.i, 1)) out.push(a, POSE_EDAD.palear);
    }
  }
  if (car) for (const v of car.vehs) if (v.quien >= 0 && v.k === "carretilla") out.push(v.quien, POSE_EDAD.empujar);
  return out;
}

// ------------------------------------------------------------------ la foto

let ultima: string | null = null;

/** Olvida la última foto (partida nueva o cargada): la próxima viaja entera (`{}` si no hay nada: borra lo de antes). */
export function edadesOlvidar(): void {
  ultima = null;
}

/** Arma la foto de las eras (vacía, `{}`, sin ningún tramo activo). */
export function edadesArmar(sim: Sim): EdadesVista {
  const out: EdadesVista = {};
  const cf = carrosFoto(sim);
  if (cf?.vehiculos?.length) out.vehiculos = cf.vehiculos;
  if (cf?.caminos?.length) out.caminos = cf.caminos;
  const fu = fuerzaOf(sim);
  if (fu?.activo && (fu.obras.length || fu.trazos.length)) {
    const f = fu.foto();
    if (f.maquinas?.length) out.maquinas = f.maquinas;
    if (f.trazos?.length) out.trazos = f.trazos;
    if (f.redes?.length) out.redes = f.redes;
  }
  const me = mercadoPuestos(sim);
  if (me.length) out.mercado = Int32Array.from(me.flat());
  const es = escritoOf(sim);
  const ar = vistaOf(sim)?.objeto(OBJ_EDADES.archivo);
  if (es && ar) {
    const cocidas = es.tab.filter((t) => t.c).length;
    out.archivo = Int32Array.from([ar.pos, es.tab.length - cocidas, cocidas, es.libros.length]);
  }
  const po = poses(sim);
  if (po.length) out.poses = Int32Array.from(po);
  return out;
}

/** Clave barata de la foto (para mandarla solo cuando cambia). */
function clave(v: EdadesVista): string {
  let s = "";
  for (const k of ["vehiculos", "caminos", "maquinas", "trazos", "mercado", "archivo", "poses"] as const) {
    const a = v[k];
    s += `${k}:${a ? a.join(",") : ""};`;
  }
  if (v.redes) s += v.redes.map((r) => `${r.id}/${r.da}/${r.pide}/${r.causa}`).join("|");
  return s;
}

/** `Snapshot.edades` solo cuando cambia (null si no cambió). */
export function edadesFoto(sim: Sim): EdadesVista | null {
  const v = edadesArmar(sim);
  const k = clave(v);
  if (k === ultima) return null;
  ultima = k;
  return v;
}

// ------------------------------------------------------------------ la tarjeta

/** Lo de las eras en la casilla `i` (null si no hay nada). */
export function edadesTarjeta(sim: Sim, i: number): EdadesTarjeta | null {
  const out: EdadesTarjeta = {};
  const fu = fuerzaOf(sim);
  const t = fu?.activo ? fu.tarjeta(i) : null;
  if (fu && t) {
    const red = fu.redes().find((r) => r.fuentes.includes(i) || r.maquinas.includes(i));
    const barra = fu.barraDe(i);
    const lineas = t.lineas.filter((l) => l !== barra && !l.startsWith("Fuerza "));
    const sinRed = t.lineas.find((l) => l.startsWith("Fuerza ") && l !== barra);
    const botones = t.botones.map((b) => (b.act === "velas" ? { act: b.label.includes("Soltar") ? "velas:0" : "velas:1", label: b.label } : b));
    out.obra = {
      titulo: t.titulo, lineas, botones, pos: i,
      red: red ? { texto: barra ?? `Fuerza ${red.da}/${red.pide}`, pct: Math.max(0, Math.min(100, red.pct)) } : sinRed ? { texto: sinRed, pct: 0 } : null,
    };
  }
  const car = carrosOf(sim);
  if (car?.activo) {
    const piso = car.caminos.get(i) ?? (car.montones.some((o) => o.i === i && o.n > 0) ? 8 : car.propuestas.some((p) => p.celdas.includes(i)) ? 9 : 0);
    if (piso) out.camino = PISO[piso];
    const vs = car.vehs.filter((v) => v.i === i).map((v) => `${cap(NOMBRE_VEHICULO[v.k])}: ${v.carga > 0 ? `lleva ${v.carga} de piedra` : "vacío"}${v.rota ? " (rueda rota)" : ""}.`);
    if (vs.length) out.vehiculos = vs;
  }
  if (mercadoPuestos(sim).some(([p]) => p === i)) {
    const me = mercadoOf(sim)!;
    out.mercado = { ...me.vista(), umbral: me.umbral };
  }
  return out.obra || out.camino || out.vehiculos || out.mercado ? out : null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Los tipos de vehículo en el orden de `EdadesFoto.vehiculos` (para quien lea la foto sin el núcleo). */
export const TIPOS_VEHICULO = VEHICULOS;
