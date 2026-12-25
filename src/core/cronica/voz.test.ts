/**
 * "Una sola voz" (mejora 5 de "pulir la historia", decisión del 2026-12-25): la revisión automática de la voz. Partidas
 * cortas de varias semillas en los tres modos, y en cada una se revisa todo lo que se muestra: la crónica (registro,
 * relato, vidas y mitos), las cartas y la barra. Además, las frases que rompían la voz, una por una, y la revisión
 * misma (que encuentre lo que tiene que encontrar). Rápida: corre en cada despliegue.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { partidaNueva } from "../systems/autonomia";
import { TICKS_PER_DAY } from "../calendar";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { revisarVoz, repetidosPegados, type Falta, type Sexos, type Superficie } from "../testing/voz";
import type { DificultadId } from "../../content/dificultad";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { aPasado, aPreterito, cabe, edadEnAnios, enLetras, sinNombre, tituloSinDatos } from "../../content/voz";
import { CISMA, FALSO, HERENCIA, PIDE, VOZ } from "../../content/sociedad";
import { CONQUISTA_TXT } from "../../content/conquista";
import { GRANDE } from "../../content/grandes-cartas";
import { AFILAN, ENVIADO, PARTE, RECELO } from "../../content/guerra";
import { DEF } from "../../content/defensa";
import { MALES_T, MAL_CAUSA_DE } from "../../content/males";
import { ELAB } from "../../content/formas";
import { RUMOR, hechoTexto, Clase } from "../../content/exterior";

/** Una partida corta en un modo, con todo lo que mostró: cartas y barra mientras corre, la crónica al final. */
function partida(modo: DificultadId, seed: number, dias: number): { sim: Sim; textos: { sup: Superficie; t: string }[] } {
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 8 });
  registerSystems(sim, { dificultad: modo });
  partidaNueva(sim);
  const textos: { sup: Superficie; t: string }[] = [];
  const addCard = sim.addCard.bind(sim);
  sim.addCard = (c) => {
    for (const t of [c.title, c.text]) if (t) textos.push({ sup: "carta", t });
    for (const t of [c.cause ?? "", ...(c.porque ?? [])]) if (t) textos.push({ sup: "porque", t });
    return addCard(c);
  };
  const say = sim.say.bind(sim);
  sim.say = (m: string) => {
    textos.push({ sup: "barra", t: m });
    say(m);
  };
  const strat = newStrategy();
  for (let d = 0; d < dias && sim.agents.alive > 0; d++) {
    strategyDay(sim, strat);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  }
  const cr = sim.cronica!;
  for (const f of cr.facts({ order: "cronologico" })) textos.push({ sup: "cronica", t: f.text.text });
  for (const c of cr.chapters()) {
    textos.push({ sup: "titulo", t: c.title });
    for (const p of cr.relato(c.id).paragraphs) textos.push({ sup: "relato", t: p.text });
  }
  for (const m of cr.myths()) for (const p of m.paragraphs) textos.push({ sup: "mito", t: p.text });
  // Las vidas hablan en presente de quien vive: se revisan como el mito (sin la regla del presente).
  for (let a = 0; a < sim.names.length; a++) if (sim.names[a]) for (const p of cr.biography(a).paragraphs) textos.push({ sup: "mito", t: p.text });
  return { sim, textos };
}

function sexosDe(sim: Sim): Sexos {
  const m = new Map<string, "mujer" | "hombre">();
  const pe = sim.people;
  if (!pe) return m;
  for (let a = 0; a < sim.names.length; a++) {
    const n = sim.names[a];
    if (!n) continue;
    const sx = pe.card(a).sex;
    if (sx) m.set(n.split(" ")[0], sx);
  }
  return m;
}

function informe(fs: Falta[]): string {
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const f of fs) {
    const k = `${f.regla}: ${f.trozo}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    out.push(`${k}  ←  ${f.texto.slice(0, 200)}`);
  }
  return out.join("\n");
}

describe("una sola voz: lo que se muestra en partidas de los tres modos", () => {
  const casos: [DificultadId, number][] = [
    ["calmo", 11],
    ["clasico", 13],
    ["caotico", 44],
  ];
  for (const [modo, seed] of casos) {
    it(`${modo}, semilla ${seed}: crónica, cartas y barra sin números del sistema, cortes, presente, repetidos ni género equivocado`, () => {
      const { sim, textos } = partida(modo, seed, 75);
      expect(textos.filter((x) => x.sup === "cronica").length).toBeGreaterThan(20);
      expect(textos.filter((x) => x.sup === "carta").length).toBeGreaterThan(5);
      expect(textos.filter((x) => x.sup === "barra").length).toBeGreaterThan(5);
      const sexos = sexosDe(sim);
      const faltas = textos.flatMap((x) => revisarVoz(x.t, x.sup, sexos));
      expect(informe(faltas)).toBe("");
    }, 120_000);
  }
});

describe("una sola voz: las plantillas de la crónica en src/content", () => {
  it("toda plantilla `cronica…` sale sin cortes, medidores, presente ni estaciones con el artículo equivocado", () => {
    const mods = import.meta.glob(["../../content/*.ts", "!../../content/*.test.ts"], { eager: true }) as Record<string, Record<string, unknown>>;
    const LARGO = "Ana Piedrafría, la que guarda el fuego de los hornos hondos y canta";
    const faltas: string[] = [];
    const mira = (donde: string, t: string) => {
      // Con argumentos inventados no se juzga lo que el código llena (sistema), ni el final de una plantilla a medias.
      for (const f of revisarVoz(t, "cronica")) if (f.regla !== "sistema" && !(f.regla === "corte" && f.trozo.length > 5)) faltas.push(`${donde} ${f.regla}: ${f.trozo} ← ${t}`);
    };
    const recorrer = (donde: string, v: unknown, cr: boolean, hondo: number): void => {
      if (hondo > 6) return;
      if (typeof v === "string") {
        if (cr) mira(donde, v);
      } else if (typeof v === "function") {
        if (!cr) return;
        const n = Math.min(v.length, 5);
        for (let m = 0; m < 1 << n; m++)
          for (const txt of ["Ana", LARGO]) {
            const args = Array.from({ length: n }, (_, k) => ((m >> k) & 1 ? 3 : txt));
            let r: unknown;
            try {
              r = (v as (...a: unknown[]) => unknown)(...args);
            } catch {
              continue;
            }
            if (typeof r === "string" && !/undefined|NaN|\[object/.test(r)) mira(donde, r);
          }
      } else if (Array.isArray(v)) v.forEach((x, i) => recorrer(`${donde}[${i}]`, x, cr, hondo + 1));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) recorrer(`${donde}.${k}`, x, cr || /cronica/i.test(k), hondo + 1);
    };
    for (const [archivo, m] of Object.entries(mods)) for (const [k, v] of Object.entries(m)) recorrer(`${archivo.split("/").pop()}:${k}`, v, /cronica/i.test(k), 0);
    expect([...new Set(faltas)].slice(0, 20)).toEqual([]);
  });
});

describe("una sola voz: las frases que rompían la voz", () => {
  /** Todas las faltas de un texto como crónica. */
  const mal = (t: string, sup: Superficie = "cronica") => revisarVoz(t, sup).map((f) => f.regla);

  it("el cisma ya no se corta ni salta al presente, y lleva su causa en pasado", () => {
    const causa = "venera a Rablé y los de Rablé ya son tantos como los de la doctrina";
    const t = CISMA.cronica("Corvo Blicuto", "Lejepaj", "Rablé", causa);
    expect(t).toContain("veneraba a Rablé");
    expect(t).toContain("eran tantos");
    expect(mal(t)).toEqual([]);
  });

  it("la Voz que sigue a un muerto no tiene género y está en pasado", () => {
    expect(VOZ.cronicaSucede("Hilda", "Mirta Raíz")).toBe("Tras la muerte de Mirta Raíz, pasó a hablar Hilda.");
    expect(mal(VOZ.cronicaDisputa("Mirta Raíz", "Hilda", "Erza", "Hilda"))).toEqual([]);
    expect(VOZ.cronicaPrimera("Mirta", VOZ.porque.respeto)).toContain("tenían");
  });

  it("las Grandes se cuentan con su nombre y sin la cuenta del sistema", () => {
    expect(GRANDE.cronica.llegada("Gojok", 19)).toBe("Gojok volvió a entrar en la colonia; ya iban diecinueve veces.");
    expect(DEF.aLaVista("Gojok, la que ronca bajo la piedra", 1, true)).toBe("Gojok, la que ronca bajo la piedra entra por el borde del valle.");
    expect(DEF.cronicaChoque("Gojok", "en la boca", "Gojok cede y huye.", 1, 0)).toBe("Choque con Gojok en la boca: Gojok cede y huye. Un herido.");
    expect(mal(DEF.cronicaAsedio("los Dikat", 3, "se les acabó la comida"))).toEqual([]);
  });

  it("la guerra no muestra ganas ni riqueza, y la crónica la cuenta en pasado", () => {
    expect(mal(AFILAN.texto("Dikat", 55, PARTE.vieron(3641), ""), "carta")).toEqual([]);
    expect(mal(RECELO.texto("Dikat", "Vieron lo que tenemos", 40), "carta")).toEqual([]);
    expect(mal(ENVIADO.causa("Quieren lo nuestro", 70), "carta")).toEqual([]);
    expect(AFILAN.cronica("Dikat", `${PARTE.vieron(3641)}; ${PARTE.apinado}`)).toBe(
      "Se supo que los Dikat afilaban hachas: vieron lo que teníamos y estaban apiñados en su tierra.",
    );
  });

  it("los rumores, los males y las piezas con nombre suenan en pasado y en letras", () => {
    expect(RUMOR.cronica(hechoTexto(Clase.Bestia, "Sosnipik", "", 30), "pastores")).toContain("arrasaba");
    expect(MALES_T.broteFin("el mal de tripa del año 3", 1, 0)).toBe("Terminó el mal de tripa del año 3: enfermó uno y nadie murió.");
    expect(MALES_T.broteFin("la tos del año 3", 4, 2)).toBe("Terminó la tos del año 3: enfermaron cuatro y murieron dos.");
    expect(ELAB.cronicaNombre("Doran", "un casco de piel", "Kudum", "el que guarda")).toBe("Doran hizo un casco de piel, y le pusieron por nombre Kudum («el que guarda»).");
    expect(ELAB.cronicaFalta("primavera", "picos")).toMatch(/^La primavera/);
  });

  it("el momento de primera vez de cada saber entra a la crónica en pretérito", () => {
    for (const d of DESCUBRIMIENTOS) {
      if (!d.primeraVez) continue;
      expect(aPreterito(d.primeraVez), `${d.id}: agrega su verbo a PRETERITO de content/voz.ts`).not.toBe(d.primeraVez);
    }
    expect(aPreterito("{n} lleva al cuello la primera cuenta de cobre")).toBe("{n} llevó al cuello la primera cuenta de cobre");
    expect(aPreterito("{n} dice que la sangre no se saca")).toBe("{n} dijo que la sangre no se saca");
  });

  it("ayudas: números en letras, pasado y títulos sin datos", () => {
    expect([enLetras(1), enLetras(18), enLetras(42), enLetras(21, true), enLetras(150)]).toEqual(["uno", "dieciocho", "cuarenta y dos", "veintiuna", "150"]);
    expect(aPasado("Saben que pasamos hambre")).toBe("Sabían que pasábamos hambre");
    expect(tituloSinDatos("La montaña se sacude (Doran, año 3)")).toBe("La montaña se sacude");
    expect(sinNombre("pico de obsidiana «Gorum» («el duro»)")).toBe("pico de obsidiana");
    expect(cabe(10, "una frase larguísima", "corta")).toBe("corta");
    expect([edadEnAnios(0), edadEnAnios(1), edadEnAnios(7)]).toEqual(["menos de un año", "un año", "7 años"]);
  });

  it("los títulos de carta y las líneas largas no se cortan a la mitad de unas comillas", () => {
    const pieza = "pico de obsidiana «Gorumbadak» («el que no se rompe»)";
    expect(PIDE.titulo("Karla", pieza)).toBe("Karla pide pico de obsidiana");
    expect(revisarVoz(HERENCIA.cartaTitulo(pieza), "carta")).toEqual([]);
    const larga = FALSO.cronica("Amba Inonotchol", "Olaf Vetaoscura", "pico pulido de basalto", "Wodo Ñarukefru");
    expect(larga).toBe("Amba Inonotchol dijo que Olaf Vetaoscura le prometió pico pulido de basalto: se le dio a Wodo Ñarukefru.");
    expect(CONQUISTA_TXT.cae.cronica("Dorvat", "por asalto", "Dikat")).toBe("Dorvat cayó por asalto: la ciudad de los Dikat quedó ocupada por los nuestros.");
    expect(MAL_CAUSA_DE.podrido(3)).toBe("Comió de lo crudo que se pudría en la despensa");
  });
});

describe("una sola voz: la revisión encuentra lo que rompe la voz", () => {
  const reglas = (t: string, sup: Superficie = "cronica", sexos?: Sexos) => revisarVoz(t, sup, sexos).map((f) => f.regla);

  it("números del sistema", () => {
    expect(reglas("Cuentan que los Dikat afilan hachas (ganas 55).", "carta")).toContain("numero");
    expect(reglas("Vieron lo que tenemos (riqueza 3641).", "barra")).toContain("numero");
    expect(reglas("Gojok volvió a entrar en la colonia (vez 4).")).toContain("numero");
    expect(reglas("Terminó el mal: enfermaron 1 y nadie murió.")).toContain("numero");
    expect(reglas("El mal de tripa del año 1 empezó con Ingo.")).toEqual([]); // el año, el nivel o el día van en cifras
    expect(reglas("En el año 3 llegaron unos 30 viajeros.")).toEqual([]);
  });

  it("frases cortadas, presente, sistema y glifos", () => {
    expect(reglas("Corvo y los suyos siguen la palabra de Rablé (venera")).toContain("corte");
    expect(reglas("Doran lleva al cuello la primera cuenta de cobre.")).toContain("presente");
    expect(reglas("Desde entonces, los muertos descansan dentro de la montaña.")).toEqual([]);
    expect(reglas("En esos años, choque con La trae el humo de los hornos otras siete veces.")).toContain("sistema");
    expect(reglas("Nació la canción de «Algo brilla en la roca (Doran, año 3)».", "barra")).toContain("sistema");
    expect(reglas("✓ Huertos que rinden.")).toContain("sistema");
    expect(reglas("Pasó algo en el nivel {nivel}.")).toContain("sistema");
  });

  it("lo repetido pegado y el género", () => {
    expect(repetidosPegados("Echamos a Edra, que preguntaba demasiado. Más tarde, echamos a Edra, que preguntaba demasiado.")).toHaveLength(1);
    expect(reglas("Echamos a Edra. Más tarde, vino la lluvia.", "relato")).toEqual([]);
    const sexos: Sexos = new Map([["Mirta", "mujer"], ["Gaspar", "hombre"]]);
    expect(reglas("Muerto Mirta Raíz, ahora habla Hilda.", "cronica", sexos)).toContain("genero");
    expect(reglas("Gaspar quedó herido en la mina.", "cronica", sexos)).toEqual([]);
    expect(reglas("Mirta quedó herido en la mina.", "cronica", sexos)).toContain("genero");
    expect(reglas("El primavera sin picos.")).toContain("genero");
  });
});
