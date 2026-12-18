/**
 * Datos de ejemplo de la crónica (fase 6), para revisar el lector sin jugar: se cargan solo con `?demo=cronica`
 * (import dinámico en main.ts, fuera del bundle principal). Implementan CronicaApi en memoria con el mismo filtrado y
 * paginado que usa el worker (cronica-data.ts), así la pantalla prueba lo mismo que verá con el núcleo.
 * Textos propios, en castellano; la lengua del clan es de muestra.
 */
import { HechoTipo, type BiografiaView, type CapituloView, type CronicaApi, type HechoView, type MitoView, type Parrafo, type Ref } from "../core/cronica/api";
import { formatDate, TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../core/calendar";
import { page } from "./cronica-data";

/** Personas de la demostración (PersonId → nombre). Los muertos tienen lápida. */
export const DEMO_PEOPLE: { id: number; name: string; dead?: boolean }[] = [
  { id: 0, name: "Hilda Brasaroja", dead: true },
  { id: 1, name: "Brom Hondavena" },
  { id: 2, name: "Duna Piedrafría" },
  { id: 3, name: "Orm Hondavena", dead: true },
  { id: 4, name: "Tilsa Cobreviejo" },
  { id: 5, name: "Kael Brasaroja" },
  { id: 6, name: "Ina Hondavena" },
];
const nameOf = (id: number) => DEMO_PEOPLE.find((p) => p.id === id)?.name ?? "alguien";
const first = (id: number) => nameOf(id).split(" ")[0];

/** Palabras de la lengua del clan (muestra) con su traducción. */
const WORDS: Record<string, string> = {
  "Dûm Karak": "hondo fuego",
  Ozrem: "la que guarda la brasa",
  Thalun: "eco de la grieta",
  "Barak-ûl": "pacto de piedra",
};

/**
 * Arma un párrafo a partir de un texto con marcas: [[p:3|Orm]] persona, [[s:fuego_guardado|el fuego guardado]] saber,
 * [[w:Dûm Karak]] palabra, [[c:2|el invierno de las brasas]] capítulo, [[l:sala|la Sala Larga]] lugar.
 */
export function marcado(src: string, tick?: number): Parrafo {
  let text = "";
  const refs: Ref[] = [];
  let pos = 0;
  const re = /\[\[(p|s|w|c|l):([^|\]]+)(?:\|([^\]]+))?\]\]/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    text += src.slice(pos, m.index);
    const [, k, id, label] = m;
    const shown = label ?? (k === "p" ? nameOf(Number(id)) : id);
    const kind = ({ p: "persona", s: "saber", w: "palabra", c: "capitulo", l: "lugar" } as const)[k as "p"];
    const ref: Ref = { at: text.length, len: shown.length, kind, id: k === "p" || k === "c" ? Number(id) : id };
    if (k === "w") ref.gloss = `${id}: «${WORDS[id] ?? "?"}»`;
    refs.push(ref);
    text += shown;
    pos = m.index + m[0].length;
  }
  text += src.slice(pos);
  return { text, refs, ...(tick !== undefined ? { tick } : {}) };
}

const T = (year: number, season: number, day: number) => (year - 1) * TICKS_PER_YEAR + season * TICKS_PER_SEASON + (day - 1) * TICKS_PER_DAY;

type Demo = HechoView & { persons: number[] };
function hecho(tick: number, kind: HechoTipo, importance: 1 | 2 | 3, src: string, persons: number[], grave?: number): Demo {
  return { tick, date: formatDate(tick), kind, importance, text: marcado(src, tick), persons, ...(grave !== undefined ? { grave } : {}) };
}

/** Hechos de la demostración, en orden cronológico: los grandes a mano y muchos menores para probar el paginado. */
function demoFacts(): Demo[] {
  const f: Demo[] = [
    hecho(T(1, 0, 1), HechoTipo.Fundacion, 3, "Siete enanos fundan la colonia bajo [[l:dum|Dûm Karak]], el monte del hondo fuego.", [0, 1, 2, 3]),
    hecho(T(1, 0, 6), HechoTipo.Lugar, 2, "[[p:1]] abre la primera sala en la roca. La llaman [[l:sala|la Sala Larga]].", [1]),
    hecho(T(1, 1, 3), HechoTipo.Descubrimiento, 3, "[[p:0]] aprende a [[s:fuego_guardado|guardar el fuego]] en brasas tapadas con ceniza.", [0]),
    hecho(T(1, 1, 11), HechoTipo.Pareja, 2, "[[p:1]] y [[p:2]] se juntan junto a la hoguera.", [1, 2]),
    hecho(T(1, 2, 4), HechoTipo.Ataque, 2, "Un oso de las cuevas entra a la Sala Larga. [[p:3]] lo echa con una tea; dos quedan heridos.", [3]),
    hecho(T(1, 3, 2), HechoTipo.Hambre, 3, "Empieza el hambre del primer invierno: nueve días con medio plato.", []),
    hecho(T(1, 3, 9), HechoTipo.Muerte, 3, "Muere [[p:3]], de frío, a los 61 años, cuidando la brasa de la Sala Larga.", [3], 3),
    hecho(T(2, 0, 2), HechoTipo.Nacimiento, 2, "Nace [[p:5]], hijo de [[p:0]] y de la primavera.", [5, 0]),
    hecho(T(2, 0, 12), HechoTipo.Llegada, 2, "[[p:4]] llega del clan Cobreviejo con un saco de semillas y se queda.", [4]),
    hecho(T(2, 1, 5), HechoTipo.Obra, 2, "[[p:2]] talla en la pared el «Canto de [[w:Thalun]]», la primera obra de la colonia.", [2]),
    hecho(T(2, 1, 14), HechoTipo.Era, 3, "La colonia entra en la Era del Asentamiento.", []),
    hecho(T(2, 2, 7), HechoTipo.Muerte, 3, "Muere [[p:0]], de vejez, a los 74 años. Era la única que sabía [[s:fuego_guardado|guardar el fuego]].", [0], 0),
    hecho(T(2, 2, 8), HechoTipo.SaberPerdido, 3, "Con [[p:0]] se pierde el saber de [[s:fuego_guardado|guardar el fuego]].", [0]),
    hecho(T(2, 3, 1), HechoTipo.Espiritu, 2, "Algunos empiezan a dejarle ceniza a [[w:Ozrem]], el espíritu de la brasa.", []),
    hecho(T(3, 0, 4), HechoTipo.Nacimiento, 2, "Nace [[p:6]], hija de [[p:1]] y [[p:2]].", [6, 1, 2]),
    hecho(T(3, 0, 10), HechoTipo.Descubrimiento, 2, "[[p:4]] recupera a medias el [[s:fuego_guardado|fuego guardado]], probando con barro.", [4]),
    hecho(T(3, 1, 2), HechoTipo.Crisis, 2, "Crisis del agua: la colonia elige cavar hacia el río antes que racionar.", []),
  ];
  // Hechos menores (encargos, trabajos, visitas) para que el registro tenga varias páginas.
  const minor = ["Se cumple el encargo de juntar piedra.", "Un visitante de paso cambia hongos por cobre.", "Se cava un pozo nuevo junto a la Sala Larga.",
    "Una tormenta tapa la entrada un día entero.", "Se plantan huertos nuevos en el segundo nivel."];
  for (let i = 0; i < 48; i++) {
    const tick = T(1, 0, 2) + i * Math.floor((T(3, 1, 1) - T(1, 0, 2)) / 48);
    const who = [1, 2, 4][i % 3];
    f.push(hecho(tick, i % 4 === 0 ? HechoTipo.Encargo : HechoTipo.Otro, 1, `${minor[i % minor.length].replace(/\.$/, "")} ([[p:${who}|${first(who)}]]).`, [who]));
  }
  return f.sort((a, b) => a.tick - b.tick);
}

const CHAPTERS: CapituloView[] = [
  { id: 1, title: "La llegada a Dûm Karak", fromTick: 0, toTick: T(1, 2, 15), summary: "Siete enanos, una brasa y una montaña que no los quería." },
  { id: 2, title: "El invierno de las brasas", fromTick: T(1, 3, 1), toTick: T(2, 1, 15), summary: "El hambre, la muerte de Orm y el primer niño de la roca." },
  { id: 3, title: "Lo que Hilda se llevó", fromTick: T(2, 2, 1), toTick: null, summary: "La colonia pierde el fuego guardado y aprende a extrañarlo." },
];

const RELATOS: Record<number, string[]> = {
  1: [
    "Llegaron en primavera, siete y una brasa. La montaña se llamaba [[l:dum|Dûm Karak]] en la vieja lengua, el «hondo fuego», aunque nadie había visto fuego en ella. [[p:1]] fue el primero en hundir el pico.",
    "La primera sala fue larga y torcida, porque [[p:1]] cavaba mirando la veta y no la línea. La llamaron [[l:sala|la Sala Larga]] y la dejaron así, torcida, porque ahí dormían todos.",
    "En verano [[p:0]] descubrió que una brasa tapada con ceniza duraba la noche entera. Desde entonces ella fue la que guardaba [[s:fuego_guardado|el fuego]], y los demás le decían [[w:Ozrem]], la que guarda la brasa. A ella no le gustaba el nombre, pero lo aceptaba.",
    "El otoño trajo a un oso. Entró a la Sala Larga buscando calor y encontró a [[p:3]], que lo echó con una tea y una palabrota que los niños repitieron por años.",
  ],
  2: [
    "El invierno llegó antes que la comida. Durante nueve días hubo medio plato, y [[p:3]] se quedó despierto junto a la brasa para que no se apagara. No se apagó. Él sí.",
    "Lo enterraron al fondo de la Sala Larga. [[p:0]] no habló en tres días; después volvió a tapar la brasa cada noche, como si él la mirara.",
    "Con la primavera nació [[p:5]], el primero de la roca. [[p:4]] llegó poco después desde el clan Cobreviejo, con semillas y ganas de quedarse, y la colonia dejó de sentirse un campamento.",
    "[[p:2]] talló en la pared el «Canto de [[w:Thalun]]», un eco de la grieta, y la colonia entró en otra era sin darse mucha cuenta. Lo que siguió se cuenta en [[c:3|el capítulo de Hilda]].",
  ],
  3: [
    "[[p:0]] murió vieja, en otoño, sin haber enseñado a nadie a [[s:fuego_guardado|guardar el fuego]]. Lo sabía solo ella, y nadie pensó en preguntar hasta que fue tarde.",
    "Esa misma semana la brasa se apagó dos veces. Hubo quien dijo que [[w:Ozrem]] se había ido con ella; hubo quien empezó a dejarle ceniza en la puerta, por si volvía.",
    "Un año después [[p:4]], que no era de la colonia de nacimiento, recuperó a medias el saber probando con barro. Nadie lo dijo en voz alta, pero desde entonces la tratan como a una de los primeros. [[p:6]] nació esa primavera.",
  ],
};

const MYTHS: { id: string; title: string; src: string[]; origin: number }[] = [
  {
    id: "orm_oso", title: "Orm, el que venció al invierno",
    src: ["Dicen que [[p:3]] peleó contra el Invierno en persona, que había entrado a la Sala Larga con forma de oso blanco. Lo venció con la última brasa y una palabra que no se repite, y el Invierno, avergonzado, se llevó a Orm como pago."],
    origin: T(1, 3, 9),
  },
  {
    id: "ozrem", title: "Ozrem y la ceniza",
    src: ["[[w:Ozrem]] guarda una brasa en el fondo de la montaña. Cuando alguien olvida un saber, ella lo tapa con ceniza para que no se pierda del todo. Por eso, cuando algo se olvida, se deja ceniza en la puerta: para que ella sepa dónde volver."],
    origin: T(2, 2, 8),
  },
];

const BIOS: Record<number, { epithet?: { word: string; gloss: string }; src: string[] }> = {
  0: {
    epithet: { word: "Ozrem", gloss: "la que guarda la brasa" },
    src: [
      "Hilda llegó con los fundadores ya mayor, y fue la primera en [[s:fuego_guardado|guardar el fuego]]. Madre de [[p:5]].",
      "Murió de vejez en el otoño del año 2, a los 74 años. Era la única que sabía guardar la brasa, y con ella se perdió.",
    ],
  },
  3: { src: ["Orm fue fundador de la colonia y el que echó al oso de la Sala Larga.", "Murió de frío en el primer invierno, a los 61 años, cuidando la brasa."] },
  1: { src: ["Brom abrió la primera sala de la colonia, la Sala Larga. Pareja de [[p:2]] y padre de [[p:6]]."] },
};

/** Crónica de ejemplo: implementa el contrato con los datos de arriba. */
export function demoCronica(): CronicaApi {
  const all = demoFacts();
  const strip = ({ persons: _p, ...h }: Demo): HechoView => h;
  return {
    record: () => undefined,
    facts: (q) => page(all, q).items.map(strip),
    count: (q) => page(all, { ...q, offset: 0, limit: Number.MAX_SAFE_INTEGER }).total,
    chapters: () => CHAPTERS,
    relato: (id) => {
      const chapter = CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];
      return { chapter, paragraphs: (RELATOS[chapter.id] ?? []).map((s, i) => marcado(s, chapter.fromTick + i)) };
    },
    biography: (person): BiografiaView => {
      const b = BIOS[person];
      const facts = all.filter((h) => h.persons.includes(person)).map(strip);
      const name = nameOf(person);
      return {
        person, name, ...(b?.epithet ? { epithet: b.epithet } : {}),
        paragraphs: b ? b.src.map((s) => marcado(s)) : [marcado(`${first(person)} aparece ${facts.length} veces en la crónica.`)],
        facts: facts.filter((f) => f.importance >= 2).concat(facts.filter((f) => f.importance < 2).slice(0, 3)).sort((a, z) => a.tick - z.tick),
      };
    },
    myths: (): MitoView[] => MYTHS.map((m) => ({ id: m.id, title: m.title, paragraphs: m.src.map((s) => marcado(s)), origin: strip(all.find((h) => h.tick === m.origin && h.importance === 3) ?? all[0]) })),
    version: () => 1,
  };
}

/** El mismo responder que usa el worker, para contestar en la pantalla con los datos de ejemplo. */
export { answerCronica } from "./cronica-data";
