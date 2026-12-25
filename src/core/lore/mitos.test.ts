/**
 * Mitos que recuerdan algo (mejora 2 de "Pulir la historia") y olvidar como olvida un pueblo (idea 3 de "Juegos que arman
 * su propia historia"). Decisión en docs/decisiones.md, "Mitos que recuerdan algo".
 *
 * Mide, sin azar:
 *  - la variedad: cuántos mitos salen de las ocho frases fijas de antes (MITO) y cuántas frases distintas hay;
 *  - que cada mito guarda su detalle verdadero (nombre, número o motivo) y tuerce otro;
 *  - que el espíritu es el del tema;
 *  - qué se vuelve leyenda y en qué parte de la memoria del pueblo queda (unas ocho);
 *  - que leer no cambia la partida y que las partidas viejas cargan y muestran sus leyendas con la verdad al lado.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { People } from "../people";
import { TICKS_PER_YEAR, dateOf } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { eventsOf } from "../events";
import { cronicaOf } from "../cronica";
import { MITO, TONOS } from "../../content/tradicion";
import { TEMAS_MITO, TEMA_DE_HECHO, MITO_INICIO } from "../../content/mitos";
import { LIMITES } from "../../content/types";
import { loreOf, type Lore, type Story } from ".";
import { mitoDe, temaDe, espirituDe, enLetras, derivaNombre, pesoDeLeyenda, esLeyenda, leyendas, memoriaDelPueblo, parteDe, heroeDelOrigen, mitoEnMemoria, TOPE_PARTE, UMBRAL_LEYENDA } from "./mitos";

function colony(seed = 3, colonists = 8): { sim: Sim; lore: Lore; people: People } {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists });
  registerSystems(sim, { events: { director: false, goals: false } });
  eventsOf(sim)!.ctx.metrics.refresh(true);
  return { sim, lore: loreOf(sim)!, people: sim.people as People };
}

/** Relatos de muestra: uno por hecho conocido y por causa de muerte, con y sin persona, en años distintos. */
function muestra(sim: Sim): Story[] {
  const out: Story[] = [];
  let id = 100;
  const add = (e: string, fam: string, x: string, p: number[], to = 0, i = 2, t = (id % 9) * TICKS_PER_YEAR + 1234) => {
    out.push({ id: id++, e, fam, t, x, ti: e, to, i, s: 0, p, k: [0, 1], f: [10, 10], n: 30, v: -1, c: 0, m: 0, u: t });
  };
  const n = (p: number) => sim.names[p]!;
  for (const c of ["sed", "hambre", "sus heridas", "un accidente", "vejez", "enfermedad", "frío", "falta de aire", "causas desconocidas"])
    for (const p of [0, 1, 2]) add("muerte", "muerte", `${n(p)} murió de ${c}.`, [p], 2);
  add("subsuelo_veta_brillante", "subsuelo", `${n(3)} encontró una veta en el nivel 2.`, [3]);
  add("subsuelo_veta_brillante", "subsuelo", `${n(4)} encontró una veta en el nivel 3.`, [4]);
  add("subsuelo_derrumbe", "subsuelo", `Se derrumbó la sala grande; sacaron a ${n(5)} de entre las piedras, con heridas.`, [5], 1, 3);
  add("natural_temblor", "natural", "La montaña tembló en otoño.", [], 1);
  add("subsuelo_caverna_hallada", "subsuelo", "La colonia descubrió la gran caverna del nivel 1.", [6], 3, 3);
  add("subsuelo_crecida", "subsuelo", "La crecida de primavera inundó el nivel 3.", [], 1);
  add("hito_primer_invierno", "hito", "La colonia sobrevivió a su primer invierno.", [], 0, 3);
  add("hito_diez_bocas", "hito", "La colonia llegó a diez almas.", [], 0, 3);
  add("hito_hogar_fijo", "hito", "La montaña dejó de ser refugio y pasó a ser hogar.", [], 0, 3);
  add("hito_ano_sin_hambre", "hito", "Pasó un año entero sin que nadie pasara hambre.", [], 0, 3);
  add("hito_primera_obra", "hito", "La colonia guarda su primera obra legendaria.", [], 0, 3);
  add("arrebato_obra", "arrebato", `${n(7)} creó Zulede Néj, «la Puerta de la Grieta», una obra que la colonia guardará por generaciones.`, [7], 0, 3);
  add("mito", "mito", `${n(2)} soñó que ${sim.names[0] ? "Alguien" : ""} enseñó a partir la piedra por su veta. Desde entonces, el fuego del clan nunca se deja apagar.`, [2], 3);
  add("social_consejo_del_rumbo", "social", "En el consejo del fuego, la colonia eligió su rumbo.", [1], 3);
  add("social_rezagados", "social", "Llegaron los rezagados de la expedición.", [], 0);
  add("espiritu_primer_altar", "social", `${n(4)} apiló piedras para un altar a los espíritus.`, [4], 0);
  add("asent_plaga_de_huerto", "social", "Una plaga entró a los huertos.", [], 2);
  add("natural_helada", "natural", "Una helada arrasó la superficie.", [3], 1);
  add("algo_sin_tema", "social", "Pasó algo que nadie sabe nombrar.", [], 3);
  add("otro_sin_tema", "social", `${n(6)} hizo algo que todos recuerdan.`, [6], 0);
  return out;
}

const FIJAS = Object.values(MITO).flat().map((f) => f.replace("{e}", "").trim());

/** La frase sin nombres, números ni espíritus: su esqueleto. */
function esqueleto(t: string, sim: Sim, spirits: readonly string[]): string {
  let x = t;
  for (const sp of spirits) x = x.split(sp).join("#E");
  for (const nm of sim.names) if (nm) x = x.split(nm.split(" ")[0]).join("#");
  return x.replace(/«[^»]*»/g, "«#»").replace(/\b(cuando eran|en el nivel|contaba) [a-záéíóúñ ]+?(?= inviernos| almas|,)/g, "$1 N");
}

describe("mitos que recuerdan algo", () => {
  it("variedad medida: ningún mito sale de las ocho frases fijas de antes, y casi todos dicen algo distinto", () => {
    const { sim, lore } = colony();
    const stories = muestra(sim);
    const spirits = lore.st.spirits.map((s) => s.n);
    const textos = stories.map((s) => mitoDe(lore, s)!.texto);
    // Antes: todo relato sin mito propio terminaba en una de las ocho frases de MITO (163 de 203 en las partidas medidas).
    const fijos = textos.filter((t) => FIJAS.some((f) => t.includes(f))).length;
    expect(fijos).toBe(0);
    // Ningún esqueleto se repite más de tres veces (la misma frase del tema con otro nombre).
    const cuenta = new Map<string, number>();
    for (const t of textos) cuenta.set(esqueleto(t, sim, spirits), (cuenta.get(esqueleto(t, sim, spirits)) ?? 0) + 1);
    expect(Math.max(...cuenta.values())).toBeLessThanOrEqual(3);
    expect(cuenta.size).toBeGreaterThanOrEqual(Math.floor(stories.length * 0.6));
    for (const t of textos) {
      expect(t.startsWith(MITO_INICIO)).toBe(true);
      expect(t).not.toMatch(/[{}]|undefined|\s\s|\s[,.]/);
      expect(t.length).toBeLessThanOrEqual(LIMITES.texto + 60);
    }
  });

  it("cada mito guarda su detalle verdadero y tuerce otro (el nombre, el número o el motivo)", () => {
    const { sim, lore } = colony();
    const stories = muestra(sim);
    const vistos = new Set<string>();
    for (const s of stories) {
      const m = mitoDe(lore, s)!;
      const cuerpo = m.texto.slice(MITO_INICIO.length);
      vistos.add(`${m.verdad.k}>${m.torcido?.k}`);
      expect(m.torcido, m.texto).not.toBeNull();
      expect(m.torcido!.k).not.toBe(m.verdad.k);
      const quien = s.p[0] !== undefined ? sim.names[s.p[0]]!.split(" ")[0] : null;
      if (m.verdad.k === "nombre") {
        expect(quien).not.toBeNull();
        expect(m.verdad.texto).toBe(quien);
        expect(cuerpo).toContain(quien!);
      } else if (m.verdad.k === "numero") {
        // El número verdadero: el nivel o la cuenta del hecho, o su año.
        const delTexto = /nivel (\d+)/.exec(s.x)?.[1] ?? (/diez almas/.test(s.x) ? "10" : null);
        expect(m.verdad.valor).toBe(delTexto ? Number(delTexto) : dateOf(s.t).year);
        expect(cuerpo).toContain(m.verdad.texto);
      } else {
        // El motivo verdadero: la frase es una de las fieles del tema del hecho.
        const tema = TEMAS_MITO[m.tema];
        const fieles = [...tema.fielP, ...tema.fielS].map((f) => new RegExp(`^(.*, )?${f.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".*")}\\.$`));
        expect(fieles.some((re) => re.test(cuerpo)), m.texto).toBe(true);
      }
      // Lo torcido de verdad cambió.
      if (m.torcido!.k === "nombre") {
        expect(m.torcido!.a).not.toBe(m.torcido!.de);
        expect(cuerpo).toContain(m.torcido!.a);
        expect(cuerpo).not.toMatch(new RegExp(`(^|[^\\p{L}])${m.torcido!.de}([^\\p{L}]|$)`, "u"));
      }
      if (m.torcido!.k === "numero") {
        expect(cuerpo).toContain(m.torcido!.a);
        expect(cuerpo).not.toContain(m.torcido!.de);
      }
    }
    // Salen las tres maneras de torcer.
    for (const k of ["nombre>motivo", "motivo>nombre", "motivo>numero", "numero>motivo"]) expect([...vistos].some((v) => v === k || v.split(">").reverse().join(">") === k)).toBe(true);
  });

  it("el motivo de una muerte no se pierde ni se inventa: la sed sigue siendo agua", () => {
    const { sim, lore } = colony();
    for (let id = 1; id <= 12; id++) {
      const s: Story = { id, e: "muerte", fam: "muerte", t: id * 777, x: `${sim.names[0]} murió de sed.`, ti: "La muerte", to: TONOS.indexOf("pena"), i: 2, s: 0, p: [0], k: [1], f: [5], n: 72, v: -1, c: 0, m: 0, u: 0 };
      const m = mitoDe(lore, s)!;
      expect(m.tema).toBe("sed");
      expect(m.espiritu).toBe(lore.ownerOf("agua"));
      expect(m.texto).toContain(lore.st.spirits[lore.ownerOf("agua")].n);
      expect(m.texto).toMatch(/agua|sed|pozo|gota|grieta|río/);
    }
  });

  it("el espíritu tiene que ver con el tema (o es el que nombra el propio hecho)", () => {
    const { sim, lore } = colony();
    for (const s of muestra(sim)) {
      const m = mitoDe(lore, s)!;
      const nombrado = lore.st.spirits.findIndex((sp) => s.x.includes(sp.n));
      expect(m.espiritu).toBe(nombrado >= 0 ? nombrado : lore.ownerOf(TEMAS_MITO[temaDe(s)].esfera));
      expect(m.texto).toContain(lore.st.spirits[m.espiritu].n);
    }
    // Un hecho que nombra a un espíritu queda con ese.
    const sp = lore.st.spirits[2];
    const s: Story = { id: 9, e: "arrebato_vision", fam: "arrebato", t: 5, x: `${sim.names[1]} quiso tallar la cara de ${sp.n}.`, ti: "La cara", to: 3, i: 2, s: 0, p: [1], k: [1], f: [5], n: 0, v: -1, c: 0, m: 0, u: 0 };
    expect(espirituDe(lore, s)).toBe(2);
    // Los temas conocidos cubren los hechos que más se vuelven relato.
    for (const id of Object.keys(TEMA_DE_HECHO)) expect(TEMAS_MITO[TEMA_DE_HECHO[id]], id).toBeDefined();
  });

  it("el mismo relato cuenta siempre el mismo mito (no depende de quién vive ni de cuándo se lee)", () => {
    const { sim, lore } = colony();
    const stories = muestra(sim);
    const a = stories.map((s) => mitoDe(lore, s)!.texto);
    const back = loadSim(saveSim(sim));
    registerSystems(back);
    const lb = loreOf(back)!;
    expect(stories.map((s) => mitoDe(lb, s)!.texto)).toEqual(a);
  });

  it("enLetras y derivaNombre", () => {
    expect([1, 7, 10, 16, 20, 21, 30, 45, 100, 140, 700, 1000, 2026].map(enLetras)).toEqual([
      "uno", "siete", "diez", "dieciséis", "veinte", "veintiuno", "treinta", "cuarenta y cinco", "cien", "ciento cuarenta", "setecientos", "mil", "dos mil veintiséis",
    ]);
    expect(derivaNombre("Gaspar")).toBe("Gospar");
    expect(derivaNombre("Mirta")).toBe("Merta");
    expect(derivaNombre("Ivar")).toBe("Evar");
  });
});

describe("qué se vuelve leyenda", () => {
  it("solo lo que pesó: lo importante, las muertes y lo raro; no lo repetido ni lo fiel", () => {
    const { sim, lore } = colony();
    const st = lore.st.stories;
    st.length = 0;
    const base = { fam: "subsuelo", to: 0, s: 0, k: [0, 1], f: [40, 40], n: 0, v: -1, c: 0, m: 0 as const, u: 0 };
    const veta1: Story = { ...base, id: 1, e: "subsuelo_veta_brillante", t: 10, x: `${sim.names[0]} encontró una veta en el nivel 2.`, ti: "Veta", i: 2, p: [0] };
    const veta2: Story = { ...veta1, id: 2, t: 20, ti: "Veta 2", i: 3 };
    const muerte: Story = { ...base, id: 3, e: "muerte", fam: "muerte", t: 30, x: `${sim.names[1]} murió de frío.`, ti: "Muerte", i: 2, p: [1] };
    const hito: Story = { ...base, id: 4, e: "hito_primer_invierno", fam: "hito", t: 40, x: "La colonia sobrevivió a su primer invierno.", ti: "Invierno", i: 3, p: [] };
    const fiel: Story = { ...hito, id: 5, e: "hito_diez_bocas", f: [100, 100], ti: "Diez" };
    st.push(veta1, veta2, muerte, hito, fiel);
    expect(esLeyenda(lore, veta1)).toBe(false); // importancia 2, poco contado
    expect(pesoDeLeyenda(lore, veta2)).toBeLessThan(UMBRAL_LEYENDA); // repite un hecho ya contado
    expect(esLeyenda(lore, muerte)).toBe(true);
    expect(esLeyenda(lore, hito)).toBe(true);
    expect(esLeyenda(lore, fiel)).toBe(false); // todavía se cuenta fiel: no es leyenda
    veta1.n = 90; // muy contado: pesa
    expect(esLeyenda(lore, veta1)).toBe(true);
    expect(leyendas(lore).map((s) => s.id)).toEqual([4, 1, 3].sort((a, b) => pesoDeLeyenda(lore, st.find((s) => s.id === b)!) - pesoDeLeyenda(lore, st.find((s) => s.id === a)!) || a - b));
    expect(leyendas(lore, 1)).toHaveLength(1);
  });
});

describe("olvidar como olvida un pueblo", () => {
  /** Colonia con relatos del origen, de lo que vieron los vivos y de en medio. */
  function memoria() {
    const { sim, lore, people } = colony(5, 8);
    const st = lore.st.stories;
    st.length = 0;
    const Y = TICKS_PER_YEAR;
    let id = 1;
    const mk = (t: number, p: number[], e: string, x: string, i = 3): Story => {
      const s: Story = { id: id++, e, fam: e === "muerte" ? "muerte" : "subsuelo", t, x, ti: `R${id}`, to: 0, i, s: 0, p, k: [0], f: [10], n: 0, v: -1, c: 0, m: 0, u: t };
      st.push(s);
      return s;
    };
    const heroe = mk(Y / 2, [2], "subsuelo_caverna_hallada", `${sim.names[2]} y los suyos descubrieron la gran caverna del nivel 1.`);
    mk(Y, [], "hito_primer_invierno", "La colonia sobrevivió a su primer invierno.");
    const medio: Story[] = [];
    const hechos = ["subsuelo_derrumbe", "natural_temblor", "subsuelo_crecida", "subsuelo_geoda", "natural_helada"];
    for (let k = 0; k < 5; k++) medio.push(mk((3 + k) * Y, [3 + (k % 3)], hechos[k], `Pasó lo de ${hechos[k]}, y ${sim.names[3 + (k % 3)]} estaba ahí.`));
    const recientes: Story[] = [];
    for (let k = 0; k < 6; k++) recientes.push(mk((20 + k) * Y, [k % 2], "muerte", `${sim.names[k % 2]} murió de frío.`, 2));
    sim.tick = 30 * Y;
    // Los vivos nacieron en el año 15: nadie vio lo de en medio. Los fundadores ya no están.
    for (let p = 0; p < people.count; p++) people.born[p] = 15 * Y;
    return { sim, lore, people, heroe, medio, recientes };
  }

  it("tres partes: el origen, lo que recuerdan los vivos y lo que se está olvidando; unas ocho en total", () => {
    const { lore, heroe, medio, recientes } = memoria();
    expect(parteDe(lore, heroe)).toBe("origen");
    for (const s of medio) expect(parteDe(lore, s)).toBe("olvidando");
    for (const s of recientes) expect(parteDe(lore, s)).toBe("vivos");
    const m = memoriaDelPueblo(lore);
    expect(m.origen.length).toBe(2);
    expect(m.vivos.length).toBe(TOPE_PARTE.vivos);
    expect(m.olvidando.length).toBe(TOPE_PARTE.olvidando); // de cinco, quedan dos
    const total = m.origen.length + m.vivos.length + m.olvidando.length;
    expect(total).toBeGreaterThanOrEqual(6);
    expect(total).toBeLessThanOrEqual(TOPE_PARTE.origen + TOPE_PARTE.vivos + TOPE_PARTE.olvidando);
    expect(m.heroe?.persona).toBe(2);
  });

  it("lo de en medio se le atribuye al héroe del origen, con la verdad al lado", () => {
    const { sim, lore, medio } = memoria();
    const h = heroeDelOrigen(lore)!;
    for (const s of medio) {
      const m = mitoEnMemoria(lore, s)!;
      expect(m.texto).toContain(`${h.nombre}, ${h.fem ? "la" : "el"} de los primeros`);
      expect(m.torcido).toEqual({ k: "nombre", de: sim.names[s.p[0]]!.split(" ")[0], a: h.nombre });
      expect(m.verdad.k).toBe("motivo");
    }
    const c = cronicaOf(sim)!;
    const leyendasV = c.myths().filter((v) => v.parte);
    expect(leyendasV.map((v) => v.parte)).toEqual(["origen", "origen", "vivos", "vivos", "vivos", "vivos", "olvidando", "olvidando"]);
    for (const v of leyendasV) expect(v.origin, v.title).toBeDefined();
    for (const v of leyendasV.filter((x) => x.parte === "olvidando")) expect(v.paragraphs[0].text).toContain(h.nombre);
    // Dos leyendas de la misma colonia no dicen lo mismo con las mismas palabras.
    const t = leyendasV.map((v) => v.paragraphs[0].text);
    expect(new Set(t).size).toBe(t.length);
  });

  it("mientras viven los fundadores no hay hueco: la lista se acorta sola cuando mueren", () => {
    const { lore, people } = memoria();
    for (let p = 0; p < people.count; p++) people.born[p] = 0;
    const m = memoriaDelPueblo(lore);
    expect(m.olvidando).toHaveLength(0);
    expect(m.vivos.length).toBe(TOPE_PARTE.vivos);
    for (let p = 0; p < people.count; p++) people.born[p] = 29 * TICKS_PER_YEAR;
    const m2 = memoriaDelPueblo(lore);
    expect(m2.vivos).toHaveLength(0);
    expect(m2.origen.length + m2.olvidando.length).toBeLessThan(m.origen.length + m.vivos.length);
  });
});

describe("leer no cambia la partida, y las partidas viejas muestran sus leyendas", () => {
  it("armar mitos y leyendas no cambia el stateHash", () => {
    const { sim, lore } = colony();
    for (const s of muestra(sim)) lore.st.stories.push(s);
    const h0 = stateHash(sim);
    cronicaOf(sim)!.myths();
    memoriaDelPueblo(lore);
    for (const s of lore.st.stories) lore.storyText(s, 0);
    expect(stateHash(sim)).toBe(h0);
  });

  async function partida(nombre: string): Promise<ArrayBuffer> {
    const nodeFs = "node:fs";
    const nodeZlib = "node:zlib";
    const fs = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync(p: URL): Uint8Array };
    const zlib = (await import(/* @vite-ignore */ nodeZlib)) as { gunzipSync(b: Uint8Array): Uint8Array };
    const raw = zlib.gunzipSync(fs.readFileSync(new URL(`../testing/partidas/${nombre}`, import.meta.url)));
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  }

  for (const f of ["v5-fase5.bin.gz", "v5-fase6a.bin.gz"])
    it(`${f}: carga y cada mito de sus relatos guarda un detalle verdadero, con la verdad al lado`, async () => {
      const sim = loadSim(await partida(f));
      registerSystems(sim);
      const lore = loreOf(sim)!;
      expect(lore.st.stories.length).toBeGreaterThan(0);
      for (const s of lore.st.stories) {
        const m = mitoDe(lore, s);
        if (!m) continue;
        expect(m.texto).not.toMatch(/[{}]|undefined/);
        expect(FIJAS.some((x) => m.texto.includes(x))).toBe(false);
        if (m.verdad.k === "nombre") expect(m.texto).toContain(m.verdad.texto);
      }
      const h0 = stateHash(sim);
      for (const v of cronicaOf(sim)!.myths()) if (v.parte) expect(v.origin, v.title).toBeDefined();
      expect(stateHash(sim)).toBe(h0);
    });
});
