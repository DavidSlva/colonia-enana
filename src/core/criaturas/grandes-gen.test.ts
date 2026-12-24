/**
 * Fase 8e, tramo C3: las Grandes en la historia (docs/diseno.md, "Criaturas fantásticas", pruebas 1 y la parte v1/v2
 * de la 2). La historia v1 sale idéntica a la de antes; la v2 trae de 4 a 10 Grandes con nombre, guarida que les va,
 * apetito que la colonia puede dejar de hacer y leyenda legible, y lugares caídos con causa "bestia" y resto "garras".
 */
import { describe, expect, it } from "vitest";
import { generateWorld, siteAt } from "../world";
import { generateMap } from "../worldgen";
import { Mat } from "../materials";
import { cleanSite } from "../lugar";
import { generarHistoria, parecido } from "../historia/gen";
import { conRuinas, encodeHistoria, lineaSuceso, parseHistoriaBlob, type HistoriaPrevia } from "../historia";
import { HISTORIA_GEN_VERSION } from "../historia/api";
import { Water, type World } from "../world/gen";
import { APETITOS, GRANDES_CERCA_CELDAS, GRANDES_CERCA_MAX, GRANDES_POR_MUNDO, type GrandeDef } from "./api";
import { grandesAparte, grandesDe, huellaBestiario, leyendaDe, textoGrande } from "./grandes-gen";

/** FNV-1a de los bytes guardados (la historia entera). */
function huellaBytes(h: HistoriaPrevia): number {
  const b = new Uint8Array(encodeHistoria(h));
  let x = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) x = Math.imul(x ^ b[i], 0x01000193) >>> 0;
  return x;
}
const mundos = Array.from({ length: 20 }, (_, k) => generateWorld((k + 1) * 7919));
const historias = mundos.map((w) => generarHistoria(w));

function guaridaCompatible(W: World, h: HistoriaPrevia, g: GrandeDef): boolean {
  const i = g.y * W.w + g.x;
  if (W.water[i] === Water.Mar) return false;
  if (g.piel === "anfibia" && g.guarida !== "charca") return false;
  if (g.piel === "cavadora" && g.guarida !== "caverna" && g.guarida !== "grieta") return false;
  if (g.guarida === "ruina") return g.sitio >= 0 && h.sitios[g.sitio].x === g.x && h.sitios[g.sitio].y === g.y && (h.sitios[g.sitio].cae !== null || h.sitios[g.sitio].tipo === "santuario");
  if (g.guarida === "charca") {
    let agua = W.biome[i] === 4 || W.water[i] === Water.Rio;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = g.x + dx, y = g.y + dy;
        if (x >= 0 && y >= 0 && x < W.w && y < W.h && W.water[y * W.w + x] === Water.Lago) agua = true;
      }
    return agua;
  }
  if (g.guarida === "caverna" || g.guarida === "grieta") return W.caverns[i] >= 1;
  return true;
}

describe("las Grandes en la historia (C3)", () => {
  it("la historia v1 sale exactamente igual que antes de la 8e", () => {
    const esperado: [number, "media" | "corta" | "larga", number][] = [
      [1, "media", 493899796],
      [42, "media", 1127898519],
      [2026, "corta", 1788973457],
      [77, "larga", 3230012533],
      [9, "media", 1373648787],
    ];
    for (const [seed, largo, h] of esperado) {
      const v1 = generarHistoria(generateWorld(seed), largo, 1);
      expect(v1.v).toBe(1);
      expect(v1.bestias).toBeUndefined();
      expect(v1.sucesos.some((s) => s.g !== undefined || s.k.startsWith("bestia_") || s.causa === "bestia")).toBe(false);
      expect(huellaBytes(v1)).toBe(h);
    }
    expect(() => generarHistoria(generateWorld(1), "media", 4)).toThrow();
  });

  it("bestiario por mundo: en 20 mundos, de 4 a 10 Grandes con nombre, guarida que les va, apetito y leyenda", () => {
    const huellas = [];
    for (let k = 0; k < mundos.length; k++) {
      const W = mundos[k], h = historias[k];
      expect(h.v).toBe(HISTORIA_GEN_VERSION); // MD6 subió la historia a la v3 (los dioses van aparte: la huella de la v2 no cambia)
      const gs = grandesDe(W, h);
      expect(gs.length).toBeGreaterThanOrEqual(GRANDES_POR_MUNDO[0]);
      expect(gs.length).toBeLessThanOrEqual(GRANDES_POR_MUNDO[1]);
      for (const g of gs) {
        expect(g.nombres.length).toBeGreaterThan(0);
        expect(g.nombres[0].nombre).toMatch(/^\S{4,10}$/);
        expect(g.epiteto).toMatch(/^la /);
        expect(guaridaCompatible(W, h, g)).toBe(true);
        expect(g.apetito.length).toBeGreaterThan(0);
        for (const a of g.apetito) expect(APETITOS).toContain(a);
        if (g.apetito.includes("profanar_santuario")) expect(g.origen).toBe("sierva");
        if (g.origen !== "natural") expect(g.dios).toBeGreaterThanOrEqual(0);
        expect(g.leyenda.length).toBeGreaterThan(0);
        expect(h.sucesos[g.leyenda[0]].k).toBe("bestia_llega");
        if (g.herida) expect(g.herida.texto).toMatch(g.herida.lado === "izquierda" ? /izquierd/ : /derech/);
      }
      // Como mucho dos guaridas a 5 celdas o menos de cualquier lugar.
      for (let y = 0; y < W.h; y++)
        for (let x = 0; x < W.w; x++)
          expect(gs.filter((g) => Math.max(Math.abs(g.x - x), Math.abs(g.y - y)) <= GRANDES_CERCA_CELDAS).length).toBeLessThanOrEqual(GRANDES_CERCA_MAX);
      huellas.push(huellaBestiario(gs));
    }
    let s = 0, n = 0;
    for (let i = 0; i < huellas.length; i++) for (let j = i + 1; j < huellas.length; j++) (s += parecido(huellas[i], huellas[j])), n++;
    console.log(`grandes: parecido medio de 20 bestiarios ${(s / n).toFixed(3)}`);
    expect(s / n).toBeLessThanOrEqual(0.25);
  });

  it("las leyendas se leen: cada suceso de bestia y cada descripción sin huecos", () => {
    for (let k = 0; k < 6; k++) {
      const W = mundos[k], h = historias[k];
      for (const s of h.sucesos) {
        const t = lineaSuceso(h, s);
        expect(t).toMatch(/^Hace \d+ años: [A-ZÁÉÍÓÚÑ]/);
        expect(t).not.toMatch(/\{|undefined|null| a el | de el |Una bestia/);
      }
      for (const g of grandesDe(W, h)) {
        const d = textoGrande(h, g);
        expect(d).toMatch(/^(Una|Un) .+\. Dicen que .+\.$/);
        expect(d).not.toMatch(/\{|undefined/);
        for (const l of leyendaDe(h, g)) expect(l.texto).not.toMatch(/\{|undefined/);
      }
    }
  });

  it("lugares que cayeron por una Grande: causa bestia, resto garras y la ruina dibujada con sus marcas", () => {
    let caidos = 0;
    for (const h of historias)
      for (const s of h.sitios.filter((x) => x.causa === "bestia")) {
        caidos++;
        expect(s.restos).toContain("garras");
        const e = h.sucesos.find((x) => x.k === "cae" && x.s === s.id)!;
        expect(e.g).toBeGreaterThanOrEqual(0);
        expect(lineaSuceso(h, e)).toContain(h.bestias![e.g!].nombres[0].nombre);
      }
    expect(caidos).toBeGreaterThanOrEqual(20);
    // Un lugar junto a una ruina caída por una bestia: el lugar la conserva (cleanSite) y el mapa la dibuja.
    let probado = false;
    for (let k = 0; k < mundos.length && !probado; k++) {
      const W = mundos[k], h = historias[k];
      const s = h.sitios.find((x) => x.causa === "bestia" && W.water[x.y * W.w + x.x] !== Water.Mar && W.water[x.y * W.w + x.x] !== Water.Lago);
      if (!s) continue;
      const nx = s.x + (s.x + 1 < W.w ? 1 : -1);
      const site = conRuinas(siteAt(W, nx, s.y), h);
      const ru = site.ruinas?.find((r) => r.s === s.id);
      if (!ru) continue;
      expect(ru.c).toBe("bestia");
      expect(cleanSite(site).ruinas?.find((r) => r.s === s.id)?.r).toContain("garras");
      const m = generateMap(64, 64, 4, 5, site);
      let garras = 0;
      for (let i = 0; i < m.size; i++) if (m.mats[i] === Mat.Garras) garras++;
      expect(garras).toBeGreaterThan(0);
      probado = true;
    }
    expect(probado).toBe(true);
  });

  it("determinismo: misma semilla, mismas Grandes (v2 y la vía aparte de la v1); el bloque las guarda tal cual", () => {
    const W = generateWorld(31337);
    const a = generarHistoria(W);
    const b = generarHistoria(generateWorld(31337));
    expect(JSON.stringify(grandesDe(W, a))).toBe(JSON.stringify(grandesDe(W, b)));
    expect(parseHistoriaBlob(encodeHistoria(a))).toEqual(a);
    const v1 = generarHistoria(W, "media", 1);
    const g1 = grandesDe(W, v1);
    expect(JSON.stringify(g1)).toBe(JSON.stringify(grandesAparte(generateWorld(31337), generarHistoria(generateWorld(31337), "media", 1))));
    expect(g1.length).toBeGreaterThanOrEqual(GRANDES_POR_MUNDO[0]);
    for (const g of g1) {
      expect(g.leyenda).toEqual([]);
      expect(g.guarida).not.toBe("ruina");
      expect(guaridaCompatible(W, v1, g)).toBe(true);
      const l = leyendaDe(v1, g);
      expect(l).toHaveLength(1);
      expect(l[0].texto).toMatch(/^Se dice que /);
    }
  });
});
