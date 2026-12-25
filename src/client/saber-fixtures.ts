/**
 * Datos de ejemplo de la fase 5 (saber y era) con la forma del contrato, para las pruebas de la pantalla y para revisar
 * la pantalla sin jugar (`?demo=saber` en la URL; main.ts carga este archivo solo entonces, en un trozo aparte del
 * bundle). Textos propios.
 */
import type { EraView, MedidorView } from "../core/saber/api";
import type { SaberData, Candidate, UICard } from "../core/protocol";
import { ERAS_DEF, EVENTOS_ERAS, NOTA_EXCEDENTE, PASO_TX, RACIONES_EXCEDENTE, TODAVIA_NO } from "../content/eras";
import { crisisOptionNotes } from "./crisis-notes";

export const DEMO_SABER: SaberData = {
  lines: [
    {
      id: "barro_cocido",
      name: "Barro cocido",
      domain: "materiales",
      text: "vasijas que guardan grano sin pudrirse",
      why: "Hilda vio el barro endurecerse junto a la hoguera.",
      progress: 42,
      assigned: { id: 0, name: "Hilda Brasaroja", note: "curiosa · Artesanía 6: buena mano" },
      assignedAgent: 0,
      etaDays: 5,
    },
    {
      id: "hongo_sembrado",
      name: "Hongo sembrado en hilera",
      domain: "subsistencia",
      text: "huertos que rinden un tercio más",
      why: "Los huertos junto al agua dieron el doble este verano.",
      progress: 8,
      assigned: null,
      etaDays: null,
    },
    {
      id: "fuego_guardado",
      name: "Fuego guardado",
      domain: "energia",
      text: "brasas que duran la noche entera",
      why: "Se perdió con la muerte de Ulda; alguien recuerda cómo se tapaban las brasas.",
      progress: 63,
      assigned: { id: 2, name: "Brom Hondavena", note: "Artesanía 3" },
      assignedAgent: 2,
      etaDays: 2,
      recovery: true,
    },
  ],
  known: [
    {
      id: "piedra_tallada",
      name: "Piedra tallada",
      domain: "materiales",
      state: 2,
      text: "hachas y raspadores de lasca",
      carriers: [
        { id: 0, name: "Hilda Brasaroja", teacher: true },
        { id: 1, name: "Torvald Pizarra", teacher: true },
        { id: 3, name: "Nela Musgosa", teacher: false },
      ],
      learners: [],
      risk: 0,
      carrierAgents: [0, 1, 3],
      learnerAgents: [],
    },
    {
      id: "curar_cuero",
      name: "Curtir con ceniza",
      domain: "materiales",
      state: 2,
      text: "cuero que no se pudre",
      carriers: [{ id: 4, name: "Agna Vetaclara", teacher: true }],
      learners: [],
      risk: 2,
      riskText: "Solo lo sabe Agna, que tiene 71 años.",
      carrierAgents: [4],
      learnerAgents: [],
    },
    {
      id: "hierbas_fiebre",
      name: "Hierbas de la fiebre",
      domain: "salud",
      state: 2,
      text: "menos muertes por fiebre",
      carriers: [
        { id: 5, name: "Ruda Musgosa", teacher: true },
        { id: 6, name: "Kael Pizarra", teacher: false },
      ],
      learners: [{ id: 3, name: "Nela Musgosa", pct: 35 }],
      risk: 1,
      carrierAgents: [5, 6],
      learnerAgents: [3],
    },
    {
      id: "fuego_guardado",
      name: "Fuego guardado",
      domain: "energia",
      state: 3,
      text: "brasas que duran la noche entera",
      carriers: [],
      learners: [],
      risk: 2,
    },
    {
      id: "trampa_foso",
      name: "Trampa de foso",
      domain: "subsistencia",
      state: 3,
      text: "caza sin acercarse a la fiera",
      carriers: [],
      learners: [],
      risk: 2,
    },
  ],
};

export const DEMO_CANDIDATES: Candidate[] = [
  { agent: 4, name: "Agna Vetaclara", note: "curiosa, Agricultura 9: buena mano", etaDays: 4 },
  { agent: 5, name: "Ruda Musgosa", note: "Agricultura 7: buena mano", etaDays: 5 },
  { agent: 1, name: "Torvald Pizarra", note: "Agricultura 3: puede", etaDays: 7 },
  { agent: 6, name: "Kael Pizarra", note: "Agricultura 1: le cuesta", etaDays: 9 },
  { agent: 0, name: "Hilda Brasaroja", note: "curiosa, Agricultura 4: puede", etaDays: 6, busy: "Barro cocido" },
];

/** Partes con su máximo (`max`): si el núcleo lo manda, la pantalla muestra lo que falta (REV5-03). */
type R = { label: string; value: number; max?: number; nota?: string };
const meter = (id: MedidorView["id"], label: string, value: number, threshold: number, floor: number, reasons: R[]): MedidorView => ({
  id, label, value, threshold, floor, reasons,
});

/**
 * Era de ejemplo: estable con 3 de 5 medidores listos; `near` (4 de 5), `low` (estabilidad bajo el piso), `weak` (en la
 * transición, energía bajo el umbral), `era` y `legacy` (el legado de la última transición).
 */
export function demoEra(
  phase: 0 | 1 | 2 = 0,
  opts: { near?: boolean; low?: boolean; weak?: boolean; era?: EraView["era"]; legacy?: "dorada" | "normal" | "oscura"; paso?: "faltan" | "carta" } = {},
): EraView {
  const meters: MedidorView[] = [
    meter("energia", "Energía", opts.weak ? 53 : 71, 60, 15, [
      { label: "hogueras encendidas (2 de 2)", value: 35, max: 35 },
      { label: "comida guardada (24 días por enano)", value: 16, max: 20 },
      { label: "combustible (14)", value: 8, max: 10 },
      { label: "años con excedente (1 de 3)", value: 12, max: 35, nota: NOTA_EXCEDENTE(RACIONES_EXCEDENTE, 6, 41) },
      ...(opts.weak ? [{ label: "se aguanta el frío", value: -10 }] : []),
    ]),
    meter("poblacion", "Población", opts.near ? 66 : 48, 60, 20, [
      { label: "11 enanos", value: 34, max: 50 },
      { label: "lugar para todos", value: 20, max: 20 },
      { label: "0 nacidos en la colonia", value: 0, max: 30 },
      { label: "dos muertes este mes", value: -6 },
    ]),
    meter("conocimiento", "Conocimiento", 64, 55, 10, [{ label: "saberes clave (4 de 6)", value: 64, max: 100 }]),
    meter("instituciones", "Instituciones", 30, 50, 10, [
      { label: "0 instituciones sabidas", value: 0, max: 40 },
      { label: "relatos vivos", value: 20, max: 20 },
      { label: "2 especialistas", value: 10, max: 40 },
    ]),
    meter("estabilidad", "Estabilidad", opts.low ? 12 : 58, 50, 20, opts.low ? [{ label: "hambre", value: -30 }, { label: "tres crisis este mes", value: -18 }] : [{ label: "ánimo medio (+10)", value: 40, max: 50 }, { label: "sin muertes ni crisis", value: 18, max: 25 }]),
  ];
  if (opts.near) meters[3].value = 52;
  if (phase === 1) for (const m of meters) if (!(opts.weak && m.id === "energia")) m.value = Math.max(m.value, m.threshold + 4);
  const v: EraView = {
    era: opts.era ?? "piedra_viva",
    eraName: opts.era === "asentamiento" ? "Era del Asentamiento" : "Era de la Piedra Viva",
    phase,
    meters,
    history: [{ tick: 0, text: "La expedición fundó la colonia en la Piedra Viva" }],
  };
  if (phase === 1) {
    v.progressDays = 9;
    v.totalDays = 30;
    v.stage = 1;
    v.stageText = "Primera crisis: el hambre de los que ya no cazan";
  } else if (phase === 2) {
    v.progressDays = 4;
    v.totalDays = 20;
  }
  if (opts.era === "asentamiento") {
    for (const m of meters) (m.threshold = 75), (m.floor = 30);
    const kind = opts.legacy ?? "dorada";
    v.legacy = {
      kind,
      text:
        kind === "dorada"
          ? "Edad Dorada: el saber se conservó, nadie murió y todo se sostuvo con holgura."
          : kind === "oscura"
            ? "Edad Oscura: se perdieron 2 saberes."
            : "Un cambio con costos, pero sin heridas hondas.",
    };
    v.history.push({ tick: 120000, text: `La colonia entró en la Era del Asentamiento (${kind === "dorada" ? "Edad Dorada" : kind === "oscura" ? "Edad Oscura" : "sin legado especial"}).` });
  }
  if (opts.paso) demoPaso(v, opts.paso);
  return v;
}

/** Paso de era con sentido (2026-12-24): los hechos, la forma y la salud, como los manda el núcleo. */
function demoPaso(v: EraView, kind: "faltan" | "carta"): void {
  const a = ERAS_DEF[1];
  const lineas = ["Cerrado con 10 raciones por enano.", "La misma hoguera, 23 de 60 días encendida.", "30 de 30 de comida cosechada de los bancales.", "Hoy 11 enanos y 0 nacidos aquí."];
  v.next = { era: "asentamiento", name: a.name, salida: true };
  v.pisoPaso = 30;
  v.pruebas = a.pruebas.map((p, k) => ({ id: p.id, texto: p.texto, ok: kind === "carta" || k !== 1, linea: kind === "carta" && k === 1 ? "La misma hoguera, encendida 60 días." : lineas[k] }));
  v.paso = kind === "carta" ? { estado: "carta", texto: `Lía pregunta: ${a.pregunta.titulo} Elige la forma en la carta.` } : { estado: "faltan", texto: `Falta un hecho para que alguien pida el paso a la ${a.name}.` };
  if (v.era === "asentamiento") {
    const f = a.formas[1];
    v.forma = { id: f.id, nombre: f.nombre, abre: f.abre, cuesta: f.cuesta, pierde: f.pierde };
    v.abre = a.abre.slice();
    v.nosMiran = PASO_TX.nosMiran(["los Brasaltos", "los Hondarra"]);
    // Bronce jugable (2026-12-25): desde el Asentamiento se ven las pruebas del Bronce, como las manda el núcleo.
    const b = ERAS_DEF[2];
    const lb = ["1 de 1 viaje de ida y vuelta.", "Falta levantar el horno de fundir (la colonia lo propone con su carta cuando hay quien sepa y mena picada).", "Una tablilla guardada en el archivo.", "1 de 2 ciudades."];
    v.next = { era: b.id, name: b.name, salida: true };
    v.pruebas = b.pruebas.map((p, k) => ({ id: p.id, texto: p.texto, ok: k === 0 || k === 2, linea: lb[k] }));
    v.paso = { estado: "faltan", texto: `Faltan 2 hechos para que alguien pida el paso a la ${b.name}.` };
  }
}

/** La carta "¿Nos asentamos?" de ejemplo (`demoPasoCard()` en la consola). */
export function demoPasoCard(tick: number): UICard {
  const a = ERAS_DEF[1];
  return {
    id: 899999,
    tick,
    title: a.pregunta.titulo,
    text: `${PASO_TX.quien("Lía", "voz")} ${a.pregunta.texto}`,
    options: [...a.formas.map((f) => f.nombre), TODAVIA_NO],
    optionNotes: [...a.formas.map((f) => PASO_TX.notaForma(f)), PASO_TX.notaNo],
    gravity: "buena",
    source: "era_paso",
    cause: PASO_TX.causaPregunta(a.pruebas.map((p) => p.texto)),
  };
}

/** Carta de una crisis de la transición (`demoCrisis(id)` en la consola), con lo que pesa cada opción (REV5-07). */
export function demoCrisisCard(id: string, meters: readonly MedidorView[], tick: number): UICard | null {
  const t = EVENTOS_ERAS.find((e) => e.id === id);
  if (!t?.opciones) return null;
  const options = t.opciones.map((o) => o.texto);
  const card: UICard = { id: 900000 + EVENTOS_ERAS.indexOf(t), tick, title: t.titulo, text: t.texto, options, gravity: "mala", source: t.id, cause: t.causa };
  const notes = crisisOptionNotes(t.id, options.length, meters);
  if (notes) card.optionNotes = notes;
  return card;
}

/** Ids de las crisis de la transición, para recorrerlas en la demostración. */
export const DEMO_CRISES: readonly string[] = EVENTOS_ERAS.filter((e) => e.opciones?.length).map((e) => e.id);
