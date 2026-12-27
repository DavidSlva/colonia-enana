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
import { trisEspecie } from "./fauna";
import { armarGrande, GRANDE_TRIS, criaturas } from "./criaturas";
import { RASTROS, CUERPOS, PIELES, ARMAS, TAMANOS, RASTROS_MAX, VELOS_MAX } from "../../core/criaturas/api";
import { FA_DANGEROUS } from "../../core/protocol";
import { perfLimit, mejorDe } from "../../core/testing/perf";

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
    // 8e (C6): las 14 criaturas tienen modelo propio y muestra; cada rastro, los nidos, los velos y las Grandes también.
    expect(ESPECIES_3D.length).toBe(NUM_SPECIES);
    for (let sp = 0; sp < NUM_SPECIES; sp++) expect(fuentes).toMatch(sp < NUM_SPECIES_BASE ? /fauna/ : new RegExp(`fauna sp ${sp}\\b`));
    for (let i = 0; i < RASTROS.length; i++) expect(fuentes).toContain(`criaturas.rastros ${i}`);
    for (let t = 0; t < 3; t++) expect(fuentes).toContain(`criaturas.nidos tamaño ${t}`);
    expect(fuentes).toContain("criaturas.velos roto");
    for (const c of CUERPOS) expect(fuentes).toContain(`criaturas.grandes ${c}`);
    expect(fuentes).toContain("mat 49");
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

  it("8e (C6): topes de triángulos de las criaturas y las Grandes", () => {
    for (const [d, tope] of [["alto", 400], ["bajo", 160]] as const) {
      const ps = partes("fauna", d);
      const fila: string[] = [];
      for (let sp = NUM_SPECIES_BASE; sp < NUM_SPECIES; sp++) {
        const t = trisEspecie(sp, ps, (p) => trisDe(p.geometria));
        fila.push(`${ESPECIES_3D[sp].nombre} ${t}`);
        expect(t, `${ESPECIES_3D[sp].nombre} en ${d}`).toBeLessThanOrEqual(tope);
      }
      console.log(`[3D] criaturas (${d}): ${fila.join(", ")}`);
    }
    // Todas las combinaciones de cuerpo × piel × arma × tamaño, con y sin herida: dentro del tope y con geometría válida.
    for (const d of ["alto", "bajo"] as const) {
      let max = 0, maxK = "";
      for (const cuerpo of CUERPOS) for (const piel of [undefined, ...PIELES]) for (const arma of [undefined, ...ARMAS]) for (const tamano of piel === undefined || arma === undefined ? TAMANOS : (["colosal"] as const))
        for (const lado of [null, "izquierda"] as const) {
          const g = armarGrande({ cuerpo, piel, arma, tamano, herida: lado ? { lado } : null }, d);
          if (g.tris > max) { max = g.tris; maxK = `${cuerpo} ${piel} ${arma} ${tamano}`; }
          expect(g.opaca.pos.length / 9 + g.brillo.pos.length / 9).toBe(g.tris);
          for (const v of g.opaca.pos) if (!Number.isFinite(v)) throw new Error(`${cuerpo}: posición no finita`);
          expect(g.brillo.pos.length / 9).toBeLessThanOrEqual(Math.ceil(GRANDE_TRIS[d] / 4));
        }
      console.log(`[3D] Grande más cara (${d}): ${max} triángulos (${maxK})`);
      expect(max).toBeLessThanOrEqual(GRANDE_TRIS[d]);
    }
  });

  it("8e (C6): peor caso en el celular: 16 criaturas, una Grande, rastros, velos y nidos llenos", () => {
    for (const d of ["bajo", "alto"] as const) {
      const pf = partes("fauna", d), pc = partes("criaturas", d);
      const e = new Escena(64, 64);
      // Las 16 ranuras de criaturas: la manada a la vista (6) y una de cada otra especie hasta 16.
      for (let i = 0; i < 16; i++) {
        const sp = i < 6 ? 8 : 9 + (i - 6);
        e.animales.push({ id: i, sp, x: 2 + (i % 8) * 3, y: 2 + Math.floor(i / 8) * 3, z: 0, yaw: i, flags: FA_DANGEROUS });
      }
      const cr = e.criar();
      for (let i = 0; i < RASTROS_MAX; i++) cr.rastros.push(i % 60, 20 + (i % 5), i % RASTROS.length, 10, 0);
      for (let i = 0; i < VELOS_MAX; i++) cr.velos.push(i, 40, i + 2, 40, i & 1);
      for (let i = 0; i < 3; i++) cr.nidos.push(10 + i * 4, 50, 17, i, 0);
      cr.grandes.push({ id: 0, nombre: "", glosa: "", epiteto: "", otros: [], cuerpo: "coraza", tamano: "colosal", texto: "", escalon: "llegada", vida: "ronda", sabe: "vista", dicen: false, apetito: null, aleja: null, leyenda: [], piel: "muchos_ojos", arma: "cola", local: { x: 30, y: 30, z: 0, yaw: 0 } });
      const f = e.foto(1000, d);
      let tris = 0;
      const llamadas = new Set<string>();
      const em = (clave: string, ps: ParteModelo[]): Emitir => (p) => {
        const g = ps[p].geometria;
        tris += g.drawRange.count !== Infinity ? g.drawRange.count / 3 : trisDe(g);
        llamadas.add(`${clave}${p}`);
      };
      MODELOS.find((m) => m.clave === "fauna")!.instancias(f, em("f", pf));
      criaturas.instancias(f, em("c", pc));
      console.log(`[3D] peor caso de criaturas (${d}): ${tris} triángulos, ${llamadas.size} llamadas de dibujo`);
      if (d === "bajo") {
        expect(llamadas.size).toBeLessThanOrEqual(40);
        expect(tris).toBeLessThan(12000);
      }
    }
  });

  it("E5: la enfermería tras una batalla (30 heridos, 30 que atienden o llevan, 8 camas, el rincón) en el celular", async () => {
    const P = await import("../../core/protocol");
    for (const d of ["bajo", "alto"] as const) {
      const pcol = partes("colono", d), pen = partes("enfermeria", d);
      const contar = (con: boolean) => {
        const e = new Escena(64, 64);
        const cu: number[] = [];
        for (let i = 0; i < 60; i++) e.colono(2 + (i % 12) * 4, 2 + Math.floor(i / 12) * 4, { act: i < 30 ? 0 : 2 });
        for (let i = 0; i < 30; i++) cu.push(i, (i % 3 === 0 ? P.CUI_ACOSTADO : 0) | P.CUI_VENDA_PIERNA | P.CUI_TABLILLA_BRAZO | P.CUI_CABESTRILLO | P.CUI_FIEBRE, -1);
        for (let i = 30; i < 60; i++) cu.push(i, P.CUI_ARRODILLA | ((1 + (i % 3)) << P.CUI_MANO_SHIFT), -1);
        const camas: number[] = [];
        for (let i = 0; i < 8; i++) camas.push(50, 2 + i * 2, 0, i % 4, i & 1, i === 3 ? 1 : 0);
        if (con) e.enf3 = { camas, cuidado: cu, musgo: 1 };
        if (con) e.push("vista", 21, 52, 20, 0);
        const f = e.foto(1000, d);
        let tris = 0;
        const llamadas = new Set<string>();
        const em = (clave: string, ps: ParteModelo[]): Emitir => (p) => {
          tris += trisDe(ps[p].geometria);
          llamadas.add(`${clave}${p}`);
        };
        MODELOS.find((m) => m.clave === "colono")!.instancias(f, em("c", pcol));
        MODELOS.find((m) => m.clave === "enfermeria")!.instancias(f, em("e", pen));
        return { tris, llamadas: llamadas.size };
      };
      const sin = contar(false), con = contar(true);
      console.log(`[3D] E5 tras una batalla (${d}): ${con.llamadas} llamadas y ${con.tris} triángulos, contra ${sin.llamadas} y ${sin.tris} sin enfermería (+${con.llamadas - sin.llamadas}, +${con.tris - sin.tris})`);
      if (d === "bajo") {
        expect(con.llamadas - sin.llamadas).toBeLessThanOrEqual(16);
        expect(con.tris - sin.tris).toBeLessThan(12000);
      }
    }
  });

  it("8e (C2, vista de la crianza): peor caso: dos corrales, el velario con seis madejas, cinco criados y una doma", () => {
    for (const d of ["bajo", "alto"] as const) {
      const pc = partes("crianza", d);
      const e = new Escena(40, 40);
      const v = (e.crianza = { corrales: [10, 10, 0, 28, 28, 0], velario: [20, 30, 0, 6], criados: [], domas: [], velarioAqui: [] });
      for (let i = 0; i < 5; i++) {
        e.animales.push({ id: i, sp: i === 0 ? 15 : 9, x: 9 + i, y: 10, z: 0, yaw: i, flags: 256 });
        (v.criados as { ranura: number; sp: number; persona: number; arisco: boolean; hambre: number }[]).push({ ranura: i, sp: i === 0 ? 15 : 9, persona: i * 7, arisco: false, hambre: i === 4 ? 2 : 0 });
      }
      e.animales.push({ id: 9, sp: 14, x: 28, y: 28, z: 0, yaw: 0, flags: 0 });
      (v.domas as { ranura: number; sp: number; dias: number; de: number }[]).push({ ranura: 9, sp: 14, dias: 1, de: 3 });
      const f = e.foto(1000, d);
      let tris = 0;
      const llamadas = new Set<number>();
      MODELOS.find((m) => m.clave === "crianza")!.instancias(f, (p) => {
        tris += trisDe(pc[p].geometria);
        llamadas.add(p);
      });
      console.log(`[3D] peor caso de la crianza (${d}): ${tris} triángulos, ${llamadas.size} llamadas de dibujo`);
      expect(llamadas.size).toBeLessThanOrEqual(16);
      if (d === "bajo") expect(tris).toBeLessThan(6000);
    }
  });

  it("MD5: dioses y lo arcano: topes de triángulos y peor caso en el celular (antes y después)", async () => {
    const { PARTES_DIOSES, AVATAR_ESCALA } = await import("./dioses");
    const { Tile } = await import("../../core/map");
    void AVATAR_ESCALA;
    for (const [d, topeAltar, topeSant, topeAv, topeLugar] of [["alto", 300, 900, 2500, 200], ["bajo", 160, 500, 1200, 100]] as const) {
      const ps = partes("dioses", d);
      const t = (n: string) => trisDe(ps[PARTES_DIOSES.indexOf(n)].geometria);
      const altar = t("monolito") + t("franja") + t("aroAltar");
      expect(altar, `altar ${d}`).toBeLessThanOrEqual(topeAltar);
      expect(t("santuario") + altar, `santuario ${d}`).toBeLessThanOrEqual(topeSant);
      for (let f = 0; f < 10; f++) expect(t(`avatar${f}`) + t("ojos"), `avatar ${f} ${d}`).toBeLessThanOrEqual(topeAv);
      for (const [a, b] of [["veta", "vetaLuz"], ["pozo", "pozoLuz"], ["rayo", "rayoLuz"], ["grieta", "vaho"]]) expect(t(a) + t(b), `${a} ${d}`).toBeLessThanOrEqual(topeLugar);
    }
    for (const d of ["bajo", "alto"] as const) {
      const pcol = partes("colono", d), pd = partes("dioses", d), ps = partes("senales", d);
      const contar = (con: boolean) => {
        const e = new Escena(64, 64);
        for (let k = 0; k < 40; k++) e.colono(2 + (k % 10) * 5, 2 + Math.floor(k / 10) * 5, {});
        for (let k = 0; k < 8; k++) e.push("sociedad", 2, 4 + k * 7, 40, k === 0 ? 2 : 0);
        if (con) {
          const a = e.arcanos();
          for (let k = 0; k < 8; k++) a.altares.push(40 * 64 + 4 + k * 7, k, k === 0 ? 1 : k % 4);
          for (let k = 0; k < 12; k++) a.luces.push(50 * 64 + 2 + k * 5, k % 10, k % 10);
          a.avatar.push(30 * 64 + 30, 3, 8);
          for (let k = 0; k < 64; k++) {
            const x = 1 + (k % 32) * 2, y = 56 + Math.floor(k / 32) * 4;
            e.casilla(x, y - 1, Tile.Rock);
            a.marcas.push(y * 64 + x, k % 5, 1 + (k % 5), k % 9 === 0 ? 1 : 0);
          }
          for (let k = 0; k < 3; k++) a.lugares.push(20 * 64 + 10 + k * 10, k, 0);
          for (let k = 0; k < 20; k++) a.lanzadores.push(k, 40 + k * 3, 1 + (k % 3));
          a.desbordes.push(25 * 64 + 25, 2, 600);
        }
        const f = e.foto(1000, d);
        let tris = 0;
        const llamadas = new Set<string>();
        const em = (clave: string, lista: ParteModelo[]): Emitir => (p) => {
          tris += trisDe(lista[p].geometria);
          llamadas.add(`${clave}${p}`);
        };
        MODELOS.find((m) => m.clave === "colono")!.instancias(f, em("c", pcol));
        MODELOS.find((m) => m.clave === "senales")!.instancias(f, em("s", ps));
        MODELOS.find((m) => m.clave === "dioses")!.instancias(f, em("d", pd));
        return { tris, llamadas: llamadas.size };
      };
      const sin = contar(false), con = contar(true);
      console.log(`[3D] MD5 peor caso (${d}): ${con.llamadas} llamadas y ${con.tris} triángulos, contra ${sin.llamadas} y ${sin.tris} sin dioses ni magia (+${con.llamadas - sin.llamadas}, +${con.tris - sin.tris})`);
      if (d === "bajo") {
        expect(con.llamadas - sin.llamadas).toBeLessThanOrEqual(26);
        expect(con.tris - sin.tris).toBeLessThan(12000);
      }
    }
  });

  it("MD5b: las costuras con MD3 y MD4 (reliquias, malditos, la olla, ojos claros, quien cuece y la Callada) en el celular", async () => {
    const { PARTES_DIOSES } = await import("./dioses");
    const { Tile } = await import("../../core/map");
    for (const [d, topeOlla, topeCallado, topeRel] of [["alto", 700, 300, 420], ["bajo", 400, 200, 150]] as const) {
      const ps = partes("dioses", d);
      const t = (n: string) => trisDe(ps[PARTES_DIOSES.indexOf(n)].geometria);
      expect(t("olla") + t("tapa") + 8 * t("vapor") + t("silbido"), `olla ${d}`).toBeLessThanOrEqual(topeOlla);
      expect(t("callado") + t("calladoLuz"), `callado ${d}`).toBeLessThanOrEqual(topeCallado);
      expect(t("ara") + 3 * (t("reliquiaPano") + (d === "alto" ? t("halo") : 0)), `reliquias ${d}`).toBeLessThanOrEqual(topeRel);
    }
    for (const d of ["bajo", "alto"] as const) {
      const pcol = partes("colono", d), pd = partes("dioses", d), pf = partes("fauna", d);
      const contar = (con: boolean) => {
        const e = new Escena(64, 64);
        for (let k = 0; k < 40; k++) e.colono(2 + (k % 10) * 5, 2 + Math.floor(k / 10) * 5, { act: k % 7 === 0 ? 4 : 0 });
        for (let k = 0; k < 3; k++) e.push("sociedad", 2, 4 + k * 7, 40, k === 0 ? 2 : 0);
        const a = e.arcanos();
        // Lo de MD5 igual en los dos casos: tres altares despiertos y quienes ruegan, velan o graban.
        for (let k = 0; k < 3; k++) a.altares.push(40 * 64 + 4 + k * 7, k, 1);
        for (let k = 0; k < 6; k++) a.lanzadores.push(20 + k, 40, 1 + (k % 3));
        if (con) {
          for (let k = 0; k < 3; k++) a.reliquias.push(40 * 64 + 4 + k * 7, k, 3);
          // Doce malditos: cuatro de cada maldición, dos Mudados en su noche.
          for (let k = 0; k < 12; k++) a.malditos.push(k, k % 3, k % 3 === 2 && k < 6 ? 9 + k : -1);
          e.casilla(30, 30, Tile.Hearth);
          e.hogueras.push(30, 30, 0x01);
          a.ollas.push(30 * 64 + 30, 1, 1);
          for (let k = 0; k < 4; k++) a.lanzadores.push(12 + k, 30, 4);
          for (let k = 0; k < 20; k++) a.ojos.push(k + 16);
          for (let k = 0; k < 2; k++) a.lanzadores.push(36 + k, 45, 5);
          a.callados.push(45 * 64 + 10, 36, 900, 45 * 64 + 20, 37, 901, 45 * 64 + 30, -1, 902);
        }
        const f = e.foto(1000, d);
        let tris = 0;
        const llamadas = new Set<string>();
        const em = (clave: string, lista: ParteModelo[]): Emitir => (p) => {
          tris += trisDe(lista[p].geometria);
          llamadas.add(`${clave}${p}`);
        };
        MODELOS.find((m) => m.clave === "colono")!.instancias(f, em("c", pcol));
        MODELOS.find((m) => m.clave === "dioses")!.instancias(f, em("d", pd));
        MODELOS.find((m) => m.clave === "fauna")!.instancias(f, em("f", pf));
        return { tris, llamadas: llamadas.size };
      };
      const sin = contar(false), con = contar(true);
      console.log(`[3D] MD5b peor caso (${d}): ${con.llamadas} llamadas y ${con.tris} triángulos, contra ${sin.llamadas} y ${sin.tris} solo con lo de MD5 (+${con.llamadas - sin.llamadas}, +${con.tris - sin.tris})`);
      if (d === "bajo") {
        expect(con.llamadas - sin.llamadas).toBeLessThanOrEqual(16);
        expect(con.tris - sin.tris).toBeLessThan(8000);
      }
    }
  });
});

// Fase 8e, tramo C5c: el abrigo blanco y las placas de escama o quitina cambian solo el color: ni una instancia ni un
// triángulo más por colono, y el color de la placa es el suyo (ficha V8 de "Criaturas fantásticas" en docs/diseno.md).
describe("8e (C5c): piezas de criatura sobre el colono", () => {
  it("el abrigo blanco y las placas no suman instancias ni triángulos; cambian el color", async () => {
    const { emitirColonoCriatura, PLACA_COL } = await import("./colono");
    const { gearArma, MANO_ARMA, FLAG_ABRIGO, FLAG_DRAFTED } = await import("../../core/protocol");
    for (const d of ["alto", "bajo"] as const) {
      const lista = partes("colono", d);
      const medir = (bits: number) => {
        let tris = 0, inst = 0;
        const cols: number[] = [];
        const emitir: Emitir = (p, _x, _y, _z, _g, _e, col) => { tris += trisDe(lista[p].geometria); inst++; if (col !== undefined) cols.push(col); };
        const t0 = performance.now();
        for (let i = 0; i < 500; i++)
          emitirColonoCriatura({ id: i, person: i * 7, x: i % 25, y: (i / 25) | 0, z: 0, yaw: i, act: i % 4, flags: FLAG_ABRIGO | FLAG_DRAFTED, gear: gearArma(MANO_ARMA.lanzaGuerra, 3, 2, 2, false), mood: 0, hunger: 0 }, bits, 1.5, d, emitir);
        return { tris, inst, cols, ms: performance.now() - t0 };
      };
      const sin = medir(0), con = medir(1 | (2 << 1) | (2 << 3));
      console.log(`[3D] C5c 500 colonos (${d}): ${con.tris} triángulos, ${con.inst} instancias (sin piezas: ${sin.tris}, ${sin.inst}), ${con.ms.toFixed(2)} ms`);
      expect(con.inst).toBe(sin.inst);
      expect(con.tris).toBe(sin.tris);
      expect(con.cols).toContain(PLACA_COL[2]);
      expect(con.cols).toContain(0xeeeadf);
      expect(sin.cols).not.toContain(PLACA_COL[2]);
    }
  });
});

// Fase 8e, tramo C5e: los trofeos en la pared sobre la repisa (ficha V9 de "Criaturas fantásticas" en docs/diseno.md):
// pocos triángulos por trofeo, una llamada por parte que se usa, y los de más de seis no se cuelgan.
describe("8e (C5e): los trofeos colgados sobre la repisa", () => {
  it("cada trofeo cuesta poco y seis en la pared suman pocas llamadas", async () => {
    const { PARTES_TROFEOS, TROFEOS_MAX } = await import("./trofeos");
    const { TRO_CUERNO, TRO_CRIN, TRO_GRANDE, TRO_CUERPO_SHIFT, TRO_PIEL_SHIFT, TRO_ARMA_SHIFT, TRO_TAMANO_SHIFT, TRO_HERIDA_SHIFT } = await import("../../core/protocol");
    const { Tile } = await import("../../core/map");
    const modelo = MODELOS.find((m) => m.clave === "trofeos")!;
    for (const [d, tope] of [["alto", 400], ["bajo", 280]] as const) {
      const ps = partes("trofeos", d);
      const t = (n: string) => trisDe(ps[PARTES_TROFEOS.indexOf(n)].geometria);
      // El más caro de los restos: el cráneo más caro, el arma más cara, la tira, la herida y tres raspaduras.
      const craneo = Math.max(...CUERPOS.map((c) => t(`craneo_${c}`)));
      const arma = Math.max(...ARMAS.map((a) => t(`arma_${a}`)));
      const grande = t("tabla") + craneo + arma + t("pielTira") + t("herida") + 3 * t("raspa");
      const cuerno = t("tabla") + t("cuerno") + 3 * t("raspa");
      const crin = t("tabla") + t("crin") + 3 * t("raspa");
      console.log(`[3D] C5e trofeo (${d}): restos ≤ ${grande}, cuerno ${cuerno}, crin ${crin} triángulos`);
      expect(Math.max(grande, cuerno, crin), `trofeo ${d}`).toBeLessThanOrEqual(tope);
      // Ocho trofeos en la pared: se cuelgan seis (la casilla de la repisa y la vecina), con su costo.
      const e = new Escena(16, 16);
      for (let x = 4; x <= 6; x++) e.casilla(x, 4, Tile.Rock);
      e.push("vista", 9, 5, 5, 2);
      const g = (c: number) => TRO_GRANDE | (c << TRO_CUERPO_SHIFT) | (1 << TRO_PIEL_SHIFT) | ((c + 1) << TRO_ARMA_SHIFT) | (2 << TRO_TAMANO_SHIFT) | (1 << TRO_HERIDA_SHIFT);
      for (let j = 0; j < 8; j++) e.tro3.push(5, 5, j < 4 ? g(j) : j % 2 ? TRO_CRIN : TRO_CUERNO, j % 4);
      const f = e.foto(1000, d);
      let tris = 0, tablas = 0;
      const llamadas = new Set<number>();
      modelo.instancias(f, (p) => {
        tris += trisDe(ps[p].geometria);
        llamadas.add(p);
        if (p === PARTES_TROFEOS.indexOf("tabla")) tablas++;
      });
      console.log(`[3D] C5e ocho trofeos (${d}): ${tablas} colgados, ${llamadas.size} llamadas, ${tris} triángulos`);
      expect(tablas).toBe(TROFEOS_MAX);
      expect(llamadas.size).toBeLessThanOrEqual(16);
      expect(tris).toBeLessThan(6 * tope);
      // Sin trofeos en la foto, nada.
      let nada = 0;
      modelo.instancias(new Escena(8, 8).foto(1000, d), () => nada++);
      expect(nada).toBe(0);
    }
  });
});

// Fase 10, tramo 10i: lo de las eras 3 a 6 (ficha 10i de docs/diseno.md): cada cosa con su tope de triángulos en alto
// y en bajo, todo lo del núcleo con su muestra, y el costo de dibujo de una colonia de las eras en el celular.
describe("10i: las eras en 3D", () => {
  const TOPE = { alto: 700, bajo: 400 } as const;
  const deEras = () => MUESTRAS.filter((m) => m.grupo.startsWith("Eras:"));
  it("cada cosa de las eras cabe en su tope de triángulos (alto y bajo) y el bajo pone menos", () => {
    const medir = (mu: (typeof MUESTRAS)[number], d: Detalle) => {
      const e = new Escena(8, 8);
      e.push("vista"); // la capa vacía: si no, vale la de la escena anterior (las capas viajan solo cuando cambian)
      mu.poner(e, 3, 3);
      const ps = partes(mu.modelo, d);
      let tris = 0;
      MODELOS.find((x) => x.clave === mu.modelo)!.instancias(e.foto(1234, d), (p) => (tris += trisDe(ps[p].geometria)));
      return tris;
    };
    const filas: string[] = [];
    for (const mu of deEras()) {
      if (mu.modelo !== "edades") continue;
      const a = medir(mu, "alto"), b = medir(mu, "bajo");
      filas.push(`${mu.nombre} (${mu.estado}): ${a}/${b}`);
      expect(a, `${mu.nombre} ${mu.estado} alto`).toBeLessThanOrEqual(TOPE.alto);
      expect(b, `${mu.nombre} ${mu.estado} bajo`).toBeLessThanOrEqual(TOPE.bajo);
      expect(b, `${mu.nombre} ${mu.estado}`).toBeLessThanOrEqual(a);
    }
    console.log(`[3D] 10i triángulos alto/bajo:\n  ${filas.join("\n  ")}`);
  });

  it("todo lo de las eras que pone el núcleo tiene su muestra", async () => {
    const { OBJ_EDADES, VEHICULOS } = await import("../../core/edades/api");
    const fuentes = deEras().map((m) => m.fuente).join(" | ");
    for (const t of [OBJ_EDADES.torno, OBJ_EDADES.hornoFundir, OBJ_EDADES.molde, OBJ_EDADES.ruedaRota]) expect(fuentes).toContain(`vista tipo ${t} `);
    for (let n = 0; n <= 4; n++) expect(fuentes).toContain(`vista tipo ${OBJ_EDADES.carbonera} n ${n}`);
    for (const t of [OBJ_EDADES.fuelle, OBJ_EDADES.piedraRunica, OBJ_EDADES.archivo, OBJ_EDADES.escorial]) expect(fuentes).toContain(`vista tipo ${t} `);
    for (const o of [67, 70, 71, 72, 73, 74, 75, 76, 64, 78]) expect(fuentes).toContain(`edades.maquinas ${o} `);
    for (let k = 0; k < 3; k++) expect(fuentes).toContain(`edades.trazos ${k} `);
    for (let k = 0; k < VEHICULOS.length; k++) expect(fuentes).toContain(`edades.vehiculos ${k} `);
    for (const t of [1, 2, 3, 4, 8, 9]) expect(fuentes).toContain(`edades.caminos ${t}`);
    for (const o of [81, 82, 83, 84]) expect(fuentes).toContain(`edades.mercado ${o}`);
    for (let p = 1; p <= 4; p++) expect(fuentes).toContain(`edades.poses ${p}`);
    for (const t of [10, 12, 13, 14]) expect(fuentes).toContain(`A_GEAR tinte ${t}`);
  });

  it("las poses y los tintes de metal: la pala y el martillo en la mano, el tinte del metal en la herramienta", async () => {
    const { emitirColonoEdad, TINTE, PARTES_COLONO } = await import("./colono");
    expect(TINTE[12]).toBeDefined();
    expect(TINTE[14]).toBeDefined();
    const pala = PARTES_COLONO.indexOf("palaHoja"), martillo = PARTES_COLONO.indexOf("martilloCab");
    const usa = (p: number, gear = 0) => {
      const vistas = new Set<number>(), cols: number[] = [];
      emitirColonoEdad({ id: 1, person: 7, x: 2, y: 2, z: 0, yaw: 0, act: 2, flags: 0, gear, mood: 0, hunger: 0 }, p, 1.3, "bajo", (q, _x, _y, _z, _g, _e, c) => { vistas.add(q); if (c !== undefined) cols.push(c); });
      return { vistas, cols };
    };
    expect(usa(2).vistas.has(pala)).toBe(true);
    const mart = usa(3, 13 | (12 << 6));
    expect(mart.vistas.has(martillo)).toBe(true);
    expect(mart.cols).toContain(TINTE[12]);
    expect(usa(1).vistas.has(pala)).toBe(false);
  });

  it("una colonia de las eras en el celular: todo junto cuesta menos de 0,1 ms por cuadro", () => {
    const modelo = MODELOS.find((m) => m.clave === "edades")!;
    const e = new Escena(48, 48);
    let x = 1, y = 1;
    for (const mu of deEras()) {
      if (mu.modelo !== "edades") continue;
      mu.poner(e, x, y);
      x += 3;
      if (x > 44) { x = 1; y += 3; }
    }
    // Una colonia de las eras bien armada: además, 40 casillas de camino, 12 vehículos y 20 tramos de eje.
    const ed = e.eds();
    for (let j = 0; j < 40; j++) ed.caminos.push(46 * 48 + j, j % 4 + 1);
    for (let j = 0; j < 12; j++) ed.vehiculos.push(5000 + j, j % 6, 44 * 48 + j * 3, j % 2);
    for (let j = 0; j < 20; j++) ed.trazos.push(42 * 48 + j, 0, 1, 0);
    for (const d of ["alto", "bajo"] as const) {
      const ps = partes("edades", d);
      const f = e.foto(1000, d);
      let tris = 0, inst = 0;
      const usadas = new Set<number>();
      const emitir: Emitir = (p) => { tris += trisDe(ps[p].geometria); inst++; usadas.add(p); };
      for (let k = 0; k < 30; k++) modelo.instancias({ ...f, ahora: 1000 + k * 16 }, () => {});
      // Si la máquina cargada frena la tanda, hasta tres tandas iguales y cuenta la mejor media (COSTO-01).
      const N = 300, tope = perfLimit(0.1);
      const { ms } = mejorDe({ ms: tope }, (c) => {
        const t0 = performance.now();
        for (let k = 0; k < N; k++) modelo.instancias({ ...f, ahora: 1000 + k * 16 }, k === 0 && c === 0 ? emitir : () => {});
        return { ms: (performance.now() - t0) / N };
      });
      console.log(`[3D] 10i colonia de las eras (${d}): ${inst} instancias, ${usadas.size} llamadas, ${tris} triángulos, ${ms.toFixed(4)} ms por cuadro`);
      // Cada parte cabe en sus instancias (el motor no dibuja más de `max`).
      const cuenta = new Map<number, number>();
      modelo.instancias(f, (p) => cuenta.set(p, (cuenta.get(p) ?? 0) + 1));
      for (const [p, n] of cuenta) expect(n, `parte ${p}`).toBeLessThanOrEqual(ps[p].max);
      expect(ms, d).toBeLessThan(tope); // 0,1 ms con PERF=1 (holgado con la máquina cargada)
      expect(tris, d).toBeLessThan(d === "bajo" ? 20000 : 30000);
    }
  });
});

// Fase 11, tramo 11j: lo de las eras 7 a 9 (ficha 11j de docs/diseno.md): cada cosa con su tope de triángulos, todo lo
// que pone el núcleo con su muestra, las poses de las manos y el costo de una ciudad industrial entera en el celular.
describe("11j: las eras 7 a 9 en 3D", () => {
  const TOPE = { alto: 900, bajo: 500 } as const;
  const deIndustria = () => MUESTRAS.filter((m) => m.grupo.startsWith("Industria:"));
  it("cada cosa de las eras 7 a 9 cabe en su tope de triángulos (alto y bajo) y el bajo pone menos", () => {
    const medir = (mu: (typeof MUESTRAS)[number], d: Detalle) => {
      const e = new Escena(8, 8);
      e.push("vista");
      mu.poner(e, 3, 3);
      const ps = partes(mu.modelo, d);
      let tris = 0;
      MODELOS.find((x) => x.clave === mu.modelo)!.instancias(e.foto(1234, d), (p) => (tris += trisDe(ps[p].geometria)));
      return tris;
    };
    const filas: string[] = [];
    for (const mu of deIndustria()) {
      if (mu.modelo !== "industria") continue;
      const a = medir(mu, "alto"), b = medir(mu, "bajo");
      filas.push(`${mu.nombre} (${mu.estado}): ${a}/${b}`);
      expect(a, `${mu.nombre} ${mu.estado} alto`).toBeGreaterThan(0);
      expect(a, `${mu.nombre} ${mu.estado} alto`).toBeLessThanOrEqual(TOPE.alto);
      expect(b, `${mu.nombre} ${mu.estado} bajo`).toBeLessThanOrEqual(TOPE.bajo);
      expect(b, `${mu.nombre} ${mu.estado}`).toBeLessThanOrEqual(a);
    }
    console.log(`[3D] 11j triángulos alto/bajo:\n  ${filas.join("\n  ")}`);
  });

  it("todo lo de las eras 7 a 9 que pone el núcleo tiene su muestra (90 a 117, del 105 al 111 por la foto)", async () => {
    const { OBJ_INDUSTRIA: O } = await import("../../core/industria/api");
    const fuentes = deIndustria().map((m) => m.fuente).join(" | ");
    for (let n = 0; n <= 3; n++) expect(fuentes).toContain(`vista tipo ${O.caldera} n ${n}`);
    for (let t = O.balancin; t <= O.maquinaVapor; t++) for (const n of [0, 1]) expect(fuentes).toContain(`vista tipo ${t} n ${n}`);
    for (let t = O.dinamo; t <= O.ventilador; t++) for (const n of [0, 1]) expect(fuentes).toContain(`vista tipo ${t} n ${n}`);
    for (const o of [O.fabrica, O.fuentePublica, O.escuela]) expect(fuentes).toContain(`industria.obrasBarrio ${o}`);
    for (const o of [O.estacion, O.telegrafo, O.bocaTunel, O.mojonTomado]) expect(fuentes).toContain(`industria.tren ${o}`);
    for (let t = O.tanqueAgua; t <= O.solDeAbajo; t++) expect(fuentes).toContain(`vista tipo ${t} `);
    for (const k of ["enObra", "lineaVapor", "chimeneas", "filtros", "jaulas", "velos", "cuencas", "oscuros", "rects + lente"]) expect(fuentes).toContain(`industria.${k}`);
    for (const p of [2, 5, 6, 7]) expect(fuentes).toContain(`industria.poses ${p}`);
  });

  it("las poses: la llave de hierro en la mano al golpear la válvula; mirar el manómetro y cerrar la puerta sin herramienta", async () => {
    const { emitirColonoEdad, TINTE, PARTES_COLONO } = await import("./colono");
    const martillo = PARTES_COLONO.indexOf("martilloCab");
    const usa = (p: number) => {
      const vistas = new Set<number>(), cols: number[] = [];
      emitirColonoEdad({ id: 1, person: 7, x: 2, y: 2, z: 0, yaw: 0, act: 2, flags: 0, gear: 0, mood: 0, hunger: 0 }, p, 1.3, "bajo", (q, _x, _y, _z, _g, _e, c) => { vistas.add(q); if (c !== undefined) cols.push(c); });
      return { vistas, cols };
    };
    const llave = usa(6);
    expect(llave.vistas.has(martillo)).toBe(true);
    expect(llave.cols).toContain(TINTE[13]);
    expect(usa(5).vistas.has(martillo)).toBe(false);
    expect(usa(7).vistas.has(martillo)).toBe(false);
  });

  it("sin `Snapshot.industria` ni objetos 90 a 119 no dibuja nada", () => {
    const modelo = MODELOS.find((m) => m.clave === "industria")!;
    const e = new Escena(8, 8);
    e.push("vista", 61, 2, 2, 0); // una carbonera de la 10i: no es suya
    let n = 0;
    modelo.instancias(e.foto(1000, "alto"), () => n++);
    expect(n).toBe(0);
  });

  it("una ciudad industrial en el celular: todo junto cuesta menos de 0,1 ms por cuadro", () => {
    const modelo = MODELOS.find((m) => m.clave === "industria")!;
    const e = new Escena(48, 48);
    let x = 1, y = 1;
    for (const mu of deIndustria()) {
      if (mu.modelo !== "industria") continue;
      mu.poner(e, x, y);
      x += 3;
      if (x > 44) { x = 1; y += 3; }
    }
    // Además: 40 casillas de línea de vapor, cuatro barrios grandes con humo y dos oscuros, con la lente abierta.
    for (let j = 0; j < 40; j++) e.inds("lineaVapor").push(46 * 48 + j, j % 3 ? 1 : 0);
    for (let b = 0; b < 4; b++) {
      e.inds("velos").push(b * 12, 30, b * 12 + 11, 45, 20 + b * 20);
      e.inds("rects").push(b * 12, 30, b * 12 + 11, 45, b, b & 1);
    }
    e.inds("oscuros").push(0, 30, 11, 45, 0, 0, 24, 30, 35, 45, 0, 1);
    e.lente = 1;
    for (const d of ["alto", "bajo"] as const) {
      const ps = partes("industria", d);
      const f = e.foto(1000, d);
      let tris = 0, inst = 0;
      const usadas = new Set<number>();
      const emitir: Emitir = (p) => { tris += trisDe(ps[p].geometria); inst++; usadas.add(p); };
      // Calentar más que la 10i: lo que se mide es el cuadro de régimen, no la compilación (la máquina compartida mete ruido).
      for (let k = 0; k < 200; k++) modelo.instancias({ ...f, ahora: 1000 + k * 16 }, () => {});
      // Si la máquina cargada frena la tanda, hasta tres tandas iguales y cuenta la mejor media (COSTO-01).
      const N = 600, tope = perfLimit(0.1);
      const { ms } = mejorDe({ ms: tope }, (c) => {
        const t0 = performance.now();
        for (let k = 0; k < N; k++) modelo.instancias({ ...f, ahora: 1000 + k * 16 }, k === 0 && c === 0 ? emitir : () => {});
        return { ms: (performance.now() - t0) / N };
      });
      console.log(`[3D] 11j ciudad industrial (${d}): ${inst} instancias, ${usadas.size} llamadas, ${tris} triángulos, ${ms.toFixed(4)} ms por cuadro`);
      const cuenta = new Map<number, number>();
      modelo.instancias(f, (p) => cuenta.set(p, (cuenta.get(p) ?? 0) + 1));
      for (const [p, n] of cuenta) expect(n, `parte ${p}`).toBeLessThanOrEqual(ps[p].max);
      expect(ms, d).toBeLessThan(tope);
      expect(tris, d).toBeLessThan(d === "bajo" ? 20000 : 30000);
    }
  });
});

// Salas, parte 5 ("Del Bronce en adelante", 2026-12-26): cada pieza de sala (y la cama torneada) cabe en el tope de
// triángulos por cosa de las eras (10i: 700 en alto, 400 en bajo) y en bajo pone menos.
describe("salas, parte 5: las piezas de sala en 3D", () => {
  it("cada pieza de sala cabe en su tope de triángulos (alto y bajo) y el bajo pone menos", () => {
    const TOPE = { alto: 700, bajo: 400 } as const;
    const salas = MUESTRAS.filter((m) => m.nombre.startsWith("Sala:") || m.nombre.includes("cama torneada"));
    expect(salas.length).toBeGreaterThanOrEqual(9);
    const medir = (mu: (typeof MUESTRAS)[number], d: Detalle) => {
      const e = new Escena(8, 8);
      e.push("vista");
      e.push("obras");
      mu.poner(e, 3, 3);
      const ps = partes(mu.modelo, d);
      let tris = 0;
      MODELOS.find((x) => x.clave === mu.modelo)!.instancias(e.foto(1234, d), (p) => (tris += trisDe(ps[p].geometria)));
      return tris;
    };
    for (const mu of salas) {
      const a = medir(mu, "alto"), b = medir(mu, "bajo");
      expect(a, `${mu.nombre} alto`).toBeLessThanOrEqual(TOPE.alto);
      expect(b, `${mu.nombre} bajo`).toBeLessThanOrEqual(TOPE.bajo);
      expect(b, mu.nombre).toBeLessThanOrEqual(a);
      expect(a, `${mu.nombre} dibuja algo`).toBeGreaterThan(0);
    }
  });
});

describe("guerra, parte 8 (vista): lo de cada era en la batalla", () => {
  /** Una batalla de 16 nuestros (escudos, lanzas, tiro y el cabo) contra 14 de ellos (figuras, un tercio tira). */
  function batalla(er: [number, number] | null): Escena {
    const e = new Escena(40, 40);
    const kit: number[] = [];
    for (let i = 0; i < 16; i++) {
      e.colono(4 + (i % 4), 4 + (i >> 2), { flags: 0x4000, gear: (35 | (2 << 10) | (2 << 12)), act: i % 2 });
      const papel = i < 6 ? 0 : i < 11 ? 1 : 2;
      kit.push(i, 0, papel + (i % 6 === 0 ? 8 : 0), papel === 1 ? 1 : papel === 2 ? 2 : 0);
    }
    for (let n = 0; n < 14; n++) {
      e.push("defensa", 11, 20 + (n % 4), 4 + (n >> 2), 2, n === 0 ? 1 : 0, (n << 5) | (3 << 1));
      kit.push(-1 - n, 1, 0, n % 3 === 2 ? 2 : 0);
    }
    if (er) e.bat = { er, kit };
    return e;
  }
  function costo(er: [number, number] | null, d: Detalle): { llamadas: number; tris: number } {
    const f = batalla(er).foto(1500, d);
    let tris = 0;
    const llamadas = new Set<string>();
    for (const clave of ["colono", "defensa"]) {
      const ps = partes(clave, d);
      MODELOS.find((m) => m.clave === clave)!.instancias(f, (p) => {
        tris += trisDe(ps[p].geometria);
        llamadas.add(clave + p);
      });
    }
    return { llamadas: llamadas.size, tris };
  }

  it("cada pieza de la era cabe en su tope de triángulos (alto y bajo) y el bajo pone menos", async () => {
    const { PARTES_COLONO } = await import("./colono");
    const { PARTES_DEFENSA } = await import("./defensa");
    const nuevas: [string, string[]][] = [
      ["colono", ["pica", "ballesta", "arcabuz", "fusil", "escudoGrande", "escudoLargo", "yelmoCresta", "celada", "morrion", "cascoPlato", "cascoAcero", "cascoCerrado", "peto", "radio"]],
      ["defensa", ["fLanza", "fPica", "fHacha", "fEspada", "fBallesta", "fFuego", "escudoF", "escudoFL", "cascoF", "petoF"]],
    ];
    for (const [clave, nombres] of nuevas) {
      const lista = clave === "colono" ? PARTES_COLONO : PARTES_DEFENSA;
      let alto = 0, bajo = 0;
      for (const n of nombres) {
        const i = lista.indexOf(n);
        expect(i, n).toBeGreaterThanOrEqual(0);
        const a = trisDe(partes(clave, "alto")[i].geometria), b = trisDe(partes(clave, "bajo")[i].geometria);
        expect(a, `${n} alto`).toBeLessThanOrEqual(clave === "colono" ? 120 : 60);
        expect(b, `${n} bajo`).toBeLessThanOrEqual(clave === "colono" ? 80 : 40);
        alto += a;
        bajo += b;
      }
      console.log(`[3D] guerra-8 piezas de ${clave}: ${alto} triángulos en alto, ${bajo} en bajo`);
      expect(bajo).toBeLessThan(alto);
    }
  });

  it("cada lado se ve con su era: el Hierro con escudo largo y el de la Pólvora con arcabuz, pica, peto y morrión", async () => {
    const { PARTES_COLONO } = await import("./colono");
    const { PARTES_DEFENSA } = await import("./defensa");
    const usadas = (er: [number, number], clave: string, lado: number) => {
      const e = batalla(er);
      // Solo un lado con era: el otro sin kit.
      e.bat!.kit = e.bat!.kit.filter((_, i, a) => a[i - (i % 4) + 1] === lado);
      const set = new Set<string>();
      const lista = clave === "colono" ? PARTES_COLONO : PARTES_DEFENSA;
      MODELOS.find((m) => m.clave === clave)!.instancias(e.foto(1500, "alto"), (p) => set.add(lista[p]));
      return set;
    };
    const nos = usadas([3, 5], "colono", 0);
    expect(nos.has("escudoLargo")).toBe(true);
    expect(nos.has("pica")).toBe(false);
    const nos5 = usadas([5, 3], "colono", 0);
    for (const p of ["arcabuz", "pica", "peto", "morrion"]) expect(nos5.has(p), p).toBe(true);
    const ellos = usadas([3, 5], "defensa", 1);
    for (const p of ["fFuego", "petoF", "cascoF", "enemigoSin"]) expect(ellos.has(p), p).toBe(true);
    expect(ellos.has("enemigo")).toBe(false);
    // Sin era: la figura de siempre, con su lanza.
    const antes = new Set<string>();
    MODELOS.find((m) => m.clave === "defensa")!.instancias(batalla(null).foto(1500, "alto"), (p) => antes.add(PARTES_DEFENSA[p]));
    expect(antes.has("enemigo")).toBe(true);
  });

  it("peor caso en el celular: una batalla de 2 eras distintas suma pocas llamadas y triángulos", () => {
    for (const d of ["bajo", "alto"] as const) {
      const sin = costo(null, d);
      let peor = { llamadas: 0, tris: 0, er: [0, 0] as [number, number] };
      for (let a = 1; a <= 8; a++)
        for (let b = 1; b <= 8; b++) {
          if (a === b) continue;
          const c = costo([a, b], d);
          if (c.llamadas - sin.llamadas > peor.llamadas || (c.llamadas - sin.llamadas === peor.llamadas && c.tris - sin.tris > peor.tris))
            peor = { llamadas: c.llamadas - sin.llamadas, tris: c.tris - sin.tris, er: [a, b] };
        }
      const ej = costo([3, 5], d);
      console.log(`[3D] guerra-8 batalla 16 contra 14 (${d}): sin eras ${sin.llamadas} llamadas y ${sin.tris} triángulos; Hierro contra Pólvora ${ej.llamadas} y ${ej.tris}; peor par ${peor.er.join("/")}: +${peor.llamadas} llamadas, +${peor.tris} triángulos`);
      if (d === "bajo") {
        expect(peor.llamadas).toBeLessThanOrEqual(10);
        expect(peor.tris).toBeLessThan(5000);
      }
    }
  });
});
