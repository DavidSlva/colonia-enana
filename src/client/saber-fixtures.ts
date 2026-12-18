/**
 * Datos de ejemplo de la fase 5 (saber y era) con la forma del contrato, para las pruebas de la pantalla y para la vista
 * de demostración (`?demo=saber` en la URL), mientras el núcleo se escribe en paralelo. Textos propios.
 */
import type { EraView, MedidorView } from "../core/saber/api";
import type { SaberData, Candidate } from "../core/protocol";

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
      risk: "puede quemar la despensa",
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
  { agent: 4, name: "Agna Vetaclara", chance: 72, note: "Agricultura 9 · curiosa" },
  { agent: 0, name: "Hilda Brasaroja", chance: 60, note: "Agricultura 4 · curiosa", busy: "Barro cocido" },
  { agent: 5, name: "Ruda Musgosa", chance: 38, note: "Agricultura 7" },
  { agent: 1, name: "Torvald Pizarra", chance: 22, note: "Agricultura 3" },
  { agent: 6, name: "Kael Pizarra", chance: 14, note: "Agricultura 1 · tradicional" },
];

const meter = (id: MedidorView["id"], label: string, value: number, threshold: number, floor: number, reasons: MedidorView["reasons"]): MedidorView => ({
  id, label, value, threshold, floor, reasons,
});

/** Era estable con 3 de 5 medidores listos. */
export function demoEra(phase: 0 | 1 | 2 = 0, opts: { near?: boolean; low?: boolean; era?: EraView["era"] } = {}): EraView {
  const meters: MedidorView[] = [
    meter("energia", "Energía", 71, 60, 15, [{ label: "hogueras encendidas", value: 18 }, { label: "leña de los huertos", value: 9 }, { label: "invierno largo", value: -6 }]),
    meter("poblacion", "Población", opts.near ? 66 : 48, 60, 20, [{ label: "14 vivos", value: 40 }, { label: "dos nacimientos este año", value: 12 }, { label: "dos muertes este mes", value: -10 }]),
    meter("conocimiento", "Conocimiento", 64, 55, 10, [{ label: "4 de 6 saberes clave", value: 55 }, { label: "un saber en peligro", value: -5 }]),
    meter("instituciones", "Instituciones", 30, 50, 10, [{ label: "sin consejo ni jefe", value: 0 }, { label: "relatos compartidos", value: 30 }]),
    meter("estabilidad", "Estabilidad", opts.low ? 12 : 58, 50, 20, opts.low ? [{ label: "hambre", value: -30 }, { label: "tres crisis este mes", value: -18 }] : [{ label: "ánimo medio bueno", value: 40 }, { label: "sin crisis este mes", value: 18 }]),
  ];
  if (opts.near) meters[3].value = 52;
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
    v.stageText = "el hambre de los que ya no cazan";
  } else if (phase === 2) {
    v.progressDays = 4;
    v.totalDays = 20;
  }
  if (opts.era === "asentamiento") {
    v.legacy = { kind: "dorada", text: "El saber se conservó: nadie olvidó nada en el paso." };
    v.history.push({ tick: 120000, text: "Entró en la Era del Asentamiento" });
  }
  return v;
}
