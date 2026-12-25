/**
 * Fase 11, tramo 11j (Ficha 11j de docs/diseno.md): lo que la pantalla ve de las eras 7 a 9, armado en el worker.
 *  - `industriaFoto(sim)`: `Snapshot.industria` (`IndustriaFoto` del contrato e `IndustriaPantalla` de protocol.ts) con
 *    lo de cada tramo que ya está en el núcleo: calderas, obras en obra y la línea de vapor (11a), humo por barrio con su
 *    rectángulo, chimeneas, filtros, jaulas y cuencas turbias (11b, `vista()`), la luz de cada barrio con red y la barra
 *    del rayo (11c, `foto()`), los barrios y sus obras (11d, `vista()`; las obras 105 a 107 no son objetos de vista.ts),
 *    la estación, el telégrafo y la boca del túnel (11e, junto al fuego más viejo), el aire de cada cuarto sellado y sus
 *    obras en obra (11g) y quién palea, mira el manómetro, golpea la llave o cierra la puerta. Devuelve null si nada
 *    cambió desde la última foto (viaja solo cuando cambia) y `{}` una vez cuando todo desaparece.
 *  - `industriaTarjeta(sim, i)`: lo de la tarjeta de la casilla (`TileMsg.industria`).
 * Solo lee (ningún tramo se activa por mirarlo): no cambia la partida ni su `stateHash` (lo prueba industria-vista.test.ts).
 * De la conquista (11f) solo lista las tomadas en la lente: su mojón vive en la ciudad tomada, que no está en el mapa
 * local (deuda de la ficha).
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { Activity, Tier } from "../core/agents";
import type { IndustriaFoto } from "../core/industria/api";
import { BARRIO_LADO, OBJ_INDUSTRIA, SERVICIOS, ganchosIndustria } from "../core/industria/api";
import type { IndustriaPantalla, IndustriaTarjeta } from "../core/protocol";
import { POSE_INDUSTRIA, USOS_BARRIO } from "../core/protocol";
import { vaporOf, EstV } from "../core/vapor/index";
import { sucioOf } from "../core/sucio/index";
import { rayoOf } from "../core/rayo/index";
import { barriosOf } from "../core/barrios/index";
import { trenOf } from "../core/tren/index";
import { selladoOf } from "../core/sellado/index";
import { vistaOf } from "../core/systems/vista";
import { OBRA_BARRIO, OBRAS_BARRIO, SERVICIO_NOMBRE, USO_DEF } from "../content/barrios";
import { BARRIO_64 } from "../content/rayo";
import { mercadoPuestos } from "./edades-vista";
import { conquistaOf } from "../core/conquista/index";
import { ciudadesOf } from "../core/ciudades/index";

export type IndustriaVista = IndustriaFoto & IndustriaPantalla;

/** El objeto de cada obra del sellado (`OBRAS_SELLADO`: sello, planta_aire, tanque_agua, tanque_cultivo, pozo_calor, sol_de_abajo). */
export const OBJ_SELLADO: readonly number[] = [OBJ_INDUSTRIA.puertaSello, OBJ_INDUSTRIA.plantaAire, OBJ_INDUSTRIA.tanqueAgua, OBJ_INDUSTRIA.tanqueCultivo, OBJ_INDUSTRIA.pozoCalor, OBJ_INDUSTRIA.solDeAbajo];
/** El objeto de cada obra de barrio (`OBRAS_BARRIO`: fuente, escuela, fábrica). */
const OBJ_BARRIO: Readonly<Record<string, number>> = { fuente: OBJ_INDUSTRIA.fuentePublica, escuela: OBJ_INDUSTRIA.escuela, fabrica: OBJ_INDUSTRIA.fabrica };
const NOMBRE_SUCIO = { chimenea: "Chimenea alta", filtro: "Filtro de arena", jaula: "La jaula del pájaro" } as const;

// ------------------------------------------------------------------ barrios: el rectángulo de cada id

/** Rectángulo [x0, y0, x1, y1] del barrio `b` (los de 11d si están; si no, el cuadro de 64 × 64 de `barrioDe`). */
function rectDe(sim: Sim, b: number, de11d: boolean): [number, number, number, number] | null {
  const m = sim.map;
  if (de11d) {
    const x = barriosOf(sim)?.barrio(b);
    return x ? [x.x0, x.y0, x.x1, x.y1] : null;
  }
  if (b < 0) return null;
  const porFila = Math.max(1, Math.ceil(m.w / BARRIO_LADO));
  const x0 = (b % porFila) * BARRIO_LADO, y0 = Math.floor(b / porFila) * BARRIO_LADO;
  if (y0 >= m.h) return null;
  return [x0, y0, Math.min(m.w - 1, x0 + BARRIO_LADO - 1), Math.min(m.h - 1, y0 + BARRIO_LADO - 1)];
}

// ------------------------------------------------------------------ 11e: estación, telégrafo y boca del túnel

/**
 * Dónde van la estación, la boca del túnel y el telégrafo: solo con un túnel hecho (o un hilo), en el suelo libre más
 * cercano al fuego más viejo (a 3 o más casillas), sin pisar el puesto del mercado ni pegarse a otro objeto. Puro.
 */
export function trenPuestos(sim: Sim): [number, number][] {
  const tr = trenOf(sim);
  const vi = vistaOf(sim);
  if (!tr || !vi || !tr.lineas.length) return [];
  const quiere: number[] = [];
  if (tr.lineas.some((l) => l.hecho)) quiere.push(OBJ_INDUSTRIA.estacion, OBJ_INDUSTRIA.bocaTunel);
  if (tr.lineas.some((l) => l.hilo)) quiere.push(OBJ_INDUSTRIA.telegrafo);
  if (!quiere.length) return [];
  const c = vi.hogueraVieja();
  if (c < 0) return [];
  const m = sim.map;
  const cx = m.xOf(c), cy = m.yOf(c), cz = m.zOf(c);
  const evitar = new Set(mercadoPuestos(sim).map(([p]) => p));
  const usadas: number[] = [];
  const out: [number, number][] = [];
  const libre = (x: number, y: number) => {
    if (x < 1 || y < 1 || x >= m.w - 1 || y >= m.h - 1) return false;
    for (let ey = -1; ey <= 1; ey++)
      for (let ex = -1; ex <= 1; ex++) {
        const j = m.idx(x + ex, y + ey, cz);
        if (m.tiles[j] !== Tile.Open || vi.ocupa(j) || evitar.has(j)) return false;
      }
    return true;
  };
  for (let r = 3; r <= 12 && out.length < quiere.length; r++)
    for (let dy = -r; dy <= r && out.length < quiere.length; dy++)
      for (let dx = -r; dx <= r && out.length < quiere.length; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (!libre(x, y)) continue;
        if (usadas.some((u) => Math.max(Math.abs(m.xOf(u) - x), Math.abs(m.yOf(u) - y)) < 3)) continue;
        const i = m.idx(x, y, cz);
        usadas.push(i);
        out.push([i, quiere[out.length]]);
      }
  return out;
}

// ------------------------------------------------------------------ las manos

function agentesPorPersona(sim: Sim): Map<number, number> {
  const ag = sim.agents, out = new Map<number, number>();
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) out.set(ag.nameId[a], a);
  return out;
}
function cerca(sim: Sim, a: number, i: number, r: number): boolean {
  const m = sim.map, p = sim.agents.pos[a];
  return i >= 0 && m.zOf(p) === m.zOf(i) && Math.max(Math.abs(m.xOf(p) - m.xOf(i)), Math.abs(m.yOf(p) - m.yOf(i))) <= r;
}

/** El fogonero junto a su caldera (palea, mira el manómetro o golpea la llave) y quien abrió la puerta sellada, junto a ella. */
function poses(sim: Sim): number[] {
  const out: number[] = [];
  const va = vaporOf(sim), se = selladoOf(sim);
  const calderas = va?.activo ? va.obras.filter((o) => o.k === 0 && o.est === EstV.Hecha && o.fogonero >= 0) : [];
  const puertas = se?.activo ? se.obras.filter((o) => o.k === 0 && o.hecha && o.abierta && o.quien >= 0) : [];
  if (!calderas.length && !puertas.length) return out;
  const pa = agentesPorPersona(sim);
  for (const o of calderas) {
    const a = pa.get(o.fogonero);
    if (a === undefined || !cerca(sim, a, o.pos, 1)) continue;
    const p = o.silbaH > 0 ? POSE_INDUSTRIA.llave : o.p >= 70 ? POSE_INDUSTRIA.manometro : o.fuego > 0 ? POSE_INDUSTRIA.palear : 0;
    if (p) out.push(a, p);
  }
  for (const o of puertas) {
    const a = pa.get(o.quien);
    if (a !== undefined && cerca(sim, a, o.pos, 1)) out.push(a, POSE_INDUSTRIA.puerta);
  }
  return out;
}

// ------------------------------------------------------------------ la foto

let ultima: string | null = null;

/** Olvida la última foto (partida nueva o cargada): la próxima viaja entera. */
export function industriaOlvidar(): void {
  ultima = null;
}

/** Arma la foto de las eras 7 a 9 (vacía, `{}`, sin ningún tramo activo). */
export function industriaArmar(sim: Sim): IndustriaVista {
  const out: IndustriaVista = {};
  const enObra: number[] = [];
  const de11d = !!ganchosIndustria(sim).barrios;
  // 11a
  const va = vaporOf(sim);
  if (va?.activo) {
    const c = va.foto().calderas;
    if (c?.length) out.calderas = c;
    for (const o of va.obras) if (o.est === EstV.EnObra) enObra.push(o.pos, 90 + o.k);
    const li: number[] = [];
    for (const l of va.lineas) for (let k = 0; k < l.tiles.length; k++) li.push(l.tiles[k], l.built[k] ? 1 : 0);
    if (li.length) out.lineaVapor = Int32Array.from(li);
  }
  // 11b
  const su = sucioOf(sim);
  if (su?.activo) {
    const v = su.vista();
    if (v.humo.length) {
      out.humo = v.humo;
      const ve: number[] = [];
      for (let k = 0; k + 1 < v.humo.length; k += 2) {
        const r = rectDe(sim, v.humo[k], de11d);
        if (r) ve.push(...r, v.humo[k + 1]);
      }
      if (ve.length) out.velos = Int32Array.from(ve);
    }
    if (v.chimeneas.length) out.chimeneas = v.chimeneas;
    if (v.filtros.length) out.filtros = v.filtros;
    if (v.jaulas.length) out.jaulas = v.jaulas;
    if (v.cuencas.length) out.cuencas = v.cuencas;
  }
  // 11c
  const ra = rayoOf(sim);
  if (ra?.activo && ra.cosas.length) {
    const f = ra.foto();
    if (f.luz?.length) {
      out.luz = f.luz;
      const os: number[] = [];
      for (let k = 0; k + 2 < f.luz.length; k += 3) {
        const b = f.luz[k];
        const r = b >= BARRIO_64 ? rectDe(sim, b - BARRIO_64, false) : rectDe(sim, b, true);
        if (r) os.push(...r, f.luz[k + 1], f.luz[k + 2]);
      }
      if (os.length) out.oscuros = Int32Array.from(os);
    }
    if (f.redRayo && (f.redRayo.da > 0 || f.redRayo.pide > 0 || f.redRayo.guardado > 0)) out.redRayo = f.redRayo;
  }
  // 11d
  const ba = barriosOf(sim);
  if (ba?.activo && (ba.barrios.length || ba.obras.length)) {
    const v = ba.vista();
    if (v.barrios.length) {
      out.barrios = ba.foto();
      const rs: number[] = [];
      for (const b of v.barrios) {
        let falta = 0;
        for (const s of b.falta) falta |= 1 << SERVICIOS.indexOf(s);
        rs.push(...b.rect, USOS_BARRIO.indexOf(b.uso), falta);
      }
      out.rects = Int32Array.from(rs);
    }
    if (v.barrios.length) (out.ciudad ??= { barrios: [], tren: [], tomadas: [] }).barrios = v.barrios.map((b) => ({
      id: b.id, nombre: b.nombre, es: b.es, uso: USOS_BARRIO.indexOf(b.uso), prioridad: b.prioridad, gente: b.gente, falta: b.falta.map((s) => SERVICIO_NOMBRE[s]),
    }));
    if (v.obras.length) out.obrasBarrio = Int32Array.from(v.obras.flatMap((o) => [o.pos, OBJ_BARRIO[o.k] ?? OBJ_INDUSTRIA.fabrica, o.fantasma ? 1 : 0]));
  }
  // 11e: las líneas del tren para la lente (nombres de las ciudades de la red)
  const trm = trenOf(sim);
  if (trm?.lineas.length) {
    const cm = ciudadesOf(sim);
    const nom = (id: number) => cm?.entry(id)?.nombre ?? "otra ciudad";
    (out.ciudad ??= { barrios: [], tren: [], tomadas: [] }).tren = trm.lineas.map((l) =>
      `${nom(l.a)} ↔ ${nom(l.b)}: ${l.hecho ? "el tren ya corre" : "cavando el túnel"}${l.hilo ? ", con hilo" : l.hiloFin >= 0 ? ", tendiendo el hilo" : ""}`);
  }
  // 11f: las tomadas (solo la lista: no están en el mapa local)
  const cq = conquistaOf(sim);
  if (cq && cq.tomadas.length) {
    (out.ciudad ??= { barrios: [], tren: [], tomadas: [] }).tomadas = cq.vista().ciudades.map((c) => ({
      nombre: c.nombre, estatuto: c.estatuto, ganas: c.ganas, murmura: c.murmuraDias, guardias: c.guardias,
    }));
  }
  // 11e
  const tr = trenPuestos(sim);
  if (tr.length) out.tren = Int32Array.from(tr.flat());
  // 11g
  const se = selladoOf(sim);
  if (se?.activo) {
    const a = se.foto().aire;
    if (a?.length) out.aire = a;
    for (const o of se.obras) if (!o.hecha) enObra.push(o.pos, OBJ_SELLADO[o.k] ?? OBJ_INDUSTRIA.puertaSello);
  }
  if (enObra.length) out.enObra = Int32Array.from(enObra);
  const po = poses(sim);
  if (po.length) out.poses = Int32Array.from(po);
  return out;
}

const CLAVES = ["calderas", "humo", "luz", "aire", "enObra", "lineaVapor", "velos", "chimeneas", "filtros", "jaulas", "cuencas", "oscuros", "obrasBarrio", "rects", "tren", "poses"] as const;

/** Clave barata de la foto (para mandarla solo cuando cambia). */
function clave(v: IndustriaVista): string {
  let s = "";
  for (const k of CLAVES) {
    const a = v[k];
    s += `${k}:${a ? a.join(",") : ""};`;
  }
  if (v.redRayo) s += `r:${v.redRayo.da}/${v.redRayo.pide}/${v.redRayo.guardado}/${v.redRayo.causa};`;
  if (v.ciudad) s += JSON.stringify(v.ciudad);
  if (v.barrios) s += v.barrios.map((b) => `${b.id}/${b.nombre}/${b.uso}/${b.servicios}`).join("|");
  return s;
}

/** `Snapshot.industria` solo cuando cambia (null si no cambió). */
export function industriaFoto(sim: Sim): IndustriaVista | null {
  const v = industriaArmar(sim);
  const k = clave(v);
  if (k === ultima) return null;
  ultima = k;
  return v;
}

// ------------------------------------------------------------------ la tarjeta

/** Lo de las eras 7 a 9 en la casilla `i` (null si no hay nada). */
export function industriaTarjeta(sim: Sim, i: number): IndustriaTarjeta | null {
  const out: IndustriaTarjeta = {};
  const va = vaporOf(sim);
  const tv = va?.activo ? va.tarjeta(i) : null;
  if (tv) out.obra = { de: "vapor", ...tv, pos: i };
  const ra = rayoOf(sim);
  if (!out.obra && ra?.activo) {
    const t = ra.tarjeta(i);
    if (t) {
      const c = ra.cosas.find((x) => x.pos === i)!;
      const barra = ra.barraTexto();
      const botones: { act: string; label: string }[] = [];
      if (c && c.k === 1) for (let p = 0; p <= 3; p++) if (p !== c.prio) botones.push({ act: `prio:${p}:${c.b}`, label: `Prioridad ${p}` });
      botones.push({ act: "quitar", label: "✕ Quitar" });
      out.obra = { de: "rayo", titulo: t.titulo, lineas: t.lineas.filter((l) => l !== barra), botones, pos: i };
      const r = ra.foto().redRayo;
      if (r) out.red = { texto: barra, pct: r.pide > 0 ? Math.min(100, Math.floor((r.da * 100) / r.pide)) : 100 };
    }
  }
  const se = selladoOf(sim);
  if (!out.obra && se?.activo) {
    const t = se.tarjeta(i);
    if (t) {
      const botones = t.botones.map((b) => (b.act === "sol" ? { act: b.label.includes("Apagar") ? "sol:0" : "sol:1", label: b.label } : b));
      out.obra = { de: "sellado", titulo: t.titulo, lineas: t.lineas, botones, pos: i };
    }
  }
  const su = sucioOf(sim);
  if (su?.activo) {
    if (!out.obra) {
      const v = su.vista();
      const en = (a: Int32Array, paso: number) => { for (let k = 0; k < a.length; k += paso) if (a[k] === i) return k; return -1; };
      const ch = en(v.chimeneas, 2), fi = en(v.filtros, 1), ja = en(v.jaulas, 2);
      const k = ch >= 0 ? "chimenea" : fi >= 0 ? "filtro" : ja >= 0 ? "jaula" : null;
      if (k) {
        const lineas = k === "chimenea" ? [v.chimeneas[ch + 1] ? "Hecha: el humo sale alto y el barrio respira." : "En obra: la levantan de a poco."]
          : k === "jaula" ? [v.jaulas[ja + 1] ? "El pájaro calló: hay gas en la galería. Salgan." : "El pájaro canta: el aire de la galería está bien."]
          : ["El agua que pasa por la arena enferma menos."];
        out.obra = { de: "sucio", titulo: NOMBRE_SUCIO[k], lineas, botones: [{ act: "quitar", label: "✕ Quitar" }], pos: i };
      }
    }
    const l = su.tarjeta(i);
    if (l.length) out.sucio = l;
  }
  const ba = barriosOf(sim);
  if (ba?.activo) {
    const o = ba.obraEn(i);
    if (!out.obra && o) {
      const k = OBRAS_BARRIO[o.k] ?? "fuente";
      out.obra = { de: "barrios", titulo: OBRA_BARRIO[k].nombre, lineas: [o.est ? "Hecha." : "En obra: la levantan los del barrio."], botones: [{ act: "quitar_obra", label: "✕ Quitar" }], pos: i };
    }
    const b = ba.barrioEn(i);
    if (b) {
      const vb = ba.vista().barrios.find((x) => x.id === b.id);
      if (vb) out.barrio = { id: vb.id, nombre: vb.nombre, es: vb.es, uso: USO_DEF[vb.uso].nombre, prioridad: vb.prioridad, falta: vb.falta.map((s) => SERVICIO_NOMBRE[s]), gente: vb.gente };
    }
  }
  return out.obra || out.sucio || out.barrio ? out : null;
}
