import { describe, expect, it } from "vitest";
import type { Armador, CasillaMalla, Detalle, Emitir, ParteModelo } from "./api";
import { MODELOS, PIEZAS } from "./modelos";
import { Escena, MUESTRAS } from "./inventario";
import { trisDe } from "./geo";
import { emitirColono } from "./colono";
import { OBJ_TABLA, OBJ_NICHO, OBJ_LENA, OBJ_TUMBA } from "../../core/systems/vista";
import { MK_HABLA, MK_LEYES } from "../../core/sociedad/marcas";
import { NUM_SPECIES, NUM_SPECIES_BASE } from "../../core/systems/fauna";
import { ESPECIES_3D } from "./fauna";
import { HAND_COUNT } from "../../art/dwarf";

const DETALLES: Detalle[] = ["alto", "bajo", "minimo"];
const partesDe = new Map<string, ParteModelo[]>();
function partes(clave: string, d: Detalle): ParteModelo[] {
  const k = clave + d;
  let p = partesDe.get(k);
  if (!p) partesDe.set(k, (p = MODELOS.find((m) => m.clave === clave)!.partes(d)));
  return p;
}

/** Cuenta los cuadriláteros que pone una pieza en una casilla. */
function mallarMuestra(clave: string, e: Escena, x: number, y: number, d: Detalle): number {
  let quads = 0;
  const a: Armador = {
    caja: (_x0, _y0, _z0, _x1, _y1, _z1, _c, caras = 31) => { for (let b = 1; b < 32; b <<= 1) if (caras & b) quads++; },
    quad: (...v) => { for (const n of v.slice(0, 12) as number[]) expect(Number.isFinite(n)).toBe(true); quads++; },
  };
  const i = y * e.w + x;
  const c: CasillaMalla = { m: e.mapa, x, y, z: 0, i, tile: e.mapa.tiles[i], mat: e.mapa.mats[i], mark: 0, piso: 0, ruido: (k) => ((k * 7919 + x * 31 + y * 17) % 97) / 97, detalle: d };
  const p = PIEZAS.find((q) => q.clave === clave)!;
  expect(p, clave).toBeTruthy();
  expect(p.tiles).toContain(c.tile);
  p.mallar(c, a);
  return quads;
}

describe("vista 3D: modelos", () => {
  it("cada cosa del inventario tiene modelo y emite instancias válidas", () => {
    for (const d of DETALLES)
      for (const mu of MUESTRAS) {
        const e = new Escena(8, 8);
        mu.poner(e, 3, 3);
        if (mu.modelo.startsWith("pieza:")) {
          const q = mallarMuestra(mu.modelo.slice(6), e, 3, 3, d);
          expect(q, `${mu.nombre} ${mu.estado}`).toBeGreaterThan(0);
          continue;
        }
        const m = MODELOS.find((x) => x.clave === mu.modelo);
        expect(m, mu.modelo).toBeTruthy();
        const ps = partes(mu.modelo, d);
        let n = 0;
        const emitir: Emitir = (p, X, Y, Z, giro = 0, esc = 1) => {
          expect(p, `${mu.nombre}: parte`).toBeGreaterThanOrEqual(0);
          expect(p, `${mu.nombre}: parte ${p} de ${ps.length}`).toBeLessThan(ps.length);
          for (const v of [X, Y, Z, giro, ...(typeof esc === "number" ? [esc] : esc)]) expect(Number.isFinite(v), mu.nombre).toBe(true);
          n++;
        };
        m!.instancias(e.foto(1234, d), emitir);
        // El humo no existe en el celular (sin partículas).
        if (mu.modelo === "humo" && d !== "alto") expect(n).toBe(0);
        else expect(n, `${mu.grupo} · ${mu.nombre} (${mu.estado}) en ${d}`).toBeGreaterThan(0);
      }
  });

  it("el inventario cubre todos los tipos de cada capa", () => {
    const fuentes = MUESTRAS.map((m) => m.fuente).join(" | ");
    for (let t = OBJ_TABLA; t <= OBJ_NICHO; t++) expect(fuentes).toContain(`vista tipo ${t}`);
    for (const t of [OBJ_LENA, OBJ_TUMBA]) expect(fuentes).toContain(`vista tipo ${t}`);
    for (const t of [17, 18]) expect(fuentes).toContain(`oficios ${t}`);
    for (let t = 1; t <= 14; t++) expect(fuentes).toContain(`aguaObj tipo ${t}`);
    for (let t = MK_HABLA; t <= MK_LEYES; t++) expect(fuentes).toContain(`sociedad ${t}`);
    for (let mk = 1; mk <= 7; mk++) expect(fuentes).toContain(`marks ${mk}`);
    for (let r = 1; r <= 5; r++) expect(fuentes).toContain(`rarezas ${r}`);
    for (let h = 1; h < HAND_COUNT; h++) expect(fuentes).toContain(`A_GEAR mano ${h}`);
    for (let m = 41; m <= 48; m++) expect(fuentes).toContain(`mat ${m}`);
    // 8e: las 14 criaturas (NUM_SPECIES_BASE en adelante) suman su modelo y su muestra en el tramo C6.
    expect(ESPECIES_3D.length).toBeGreaterThanOrEqual(NUM_SPECIES_BASE);
    expect(MUESTRAS.filter((m) => m.modelo === "fauna").length).toBeGreaterThanOrEqual(Math.min(NUM_SPECIES, ESPECIES_3D.length));
    for (const f of [0, 1, 2, 3, 5, 8, 9]) expect(fuentes).toContain(`obras forma ${f}`);
  });

  it("la geometría es válida y el detalle bajo tiene menos triángulos", () => {
    for (const m of MODELOS) {
      let alto = 0, bajo = 0;
      const pa = partes(m.clave, "alto"), pb = partes(m.clave, "bajo");
      for (const [ps, d] of [[pa, "alto"], [pb, "bajo"]] as const)
        for (const p of ps) {
          const g = p.geometria;
          const pos = g.getAttribute("position"), nor = g.getAttribute("normal"), col = g.getAttribute("color");
          expect(pos.count % 3, m.clave).toBe(0);
          expect(pos.count, `${m.clave}: parte vacía`).toBeGreaterThan(0);
          expect(nor.count).toBe(pos.count);
          expect(col.count).toBe(pos.count);
          let malos = 0;
          for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i]) || !Number.isFinite(nor.array[i])) malos++;
          for (let i = 0; i < col.array.length; i++) if (!(col.array[i] >= 0 && col.array[i] <= 1)) malos++;
          expect(malos, m.clave).toBe(0);
          expect(p.max).toBeGreaterThan(0);
          if (d === "alto") alto += trisDe(g);
          else bajo += trisDe(g);
        }
      if (m.clave !== "humo") {
        expect(pb.length, m.clave).toBe(pa.length);
        for (let i = 0; i < pa.length; i++) expect(trisDe(pb[i].geometria), `${m.clave} parte ${i}`).toBeLessThanOrEqual(trisDe(pa[i].geometria));
        expect(bajo, m.clave).toBeLessThan(alto);
      } else expect(pb.length).toBe(0);
    }
  });

  it("las piezas del terreno ponen menos caras en bajo", () => {
    let alto = 0, bajo = 0;
    for (const mu of MUESTRAS.filter((x) => x.modelo.startsWith("pieza:"))) {
      const e = new Escena(8, 8);
      mu.poner(e, 3, 3);
      const a = mallarMuestra(mu.modelo.slice(6), e, 3, 3, "alto"), b = mallarMuestra(mu.modelo.slice(6), e, 3, 3, "bajo");
      expect(b, mu.nombre).toBeLessThanOrEqual(a);
      alto += a;
      bajo += b;
    }
    expect(bajo).toBeLessThan(alto);
  });

  it("500 colonos: triángulos e instancias por cuadro", () => {
    const ps = partes("colono", "alto"), pb = partes("colono", "bajo");
    for (const [d, lista] of [["alto", ps], ["bajo", pb]] as const) {
      let tris = 0, inst = 0;
      const llamadas = new Set<number>();
      const emitir: Emitir = (p) => { tris += trisDe(lista[p].geometria); inst++; llamadas.add(p); };
      const t0 = performance.now();
      for (let i = 0; i < 500; i++)
        emitirColono({ id: i, person: i * 7, x: i % 25, y: (i / 25) | 0, z: 0, yaw: i, act: i % 4, flags: i % 9 === 0 ? 0x4000 : 0, gear: (i % 3) + 1, mood: 0, hunger: 0 }, 1.5, d, 1, emitir);
      const ms = performance.now() - t0;
      console.log(`[3D] 500 colonos (${d}): ${tris} triángulos, ${inst} instancias, ${llamadas.size} partes usadas, ${ms.toFixed(2)} ms de emitir`);
      expect(tris / 500).toBeLessThan(d === "alto" ? 900 : 450);
    }
  });
});
