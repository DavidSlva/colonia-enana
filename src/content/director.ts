/**
 * Ajustes del director de eventos v1 (era 1): "ritmos" (la personalidad que reparte los eventos) y
 * "durezas" (cuánto golpea). Son datos; el algoritmo está en docs/experiencia/jugabilidad.md §5.
 * Nombres propios, inspirados en la idea de los narradores de RimWorld, sin copiar los suyos.
 */
import type { Gravedad } from "./types";

export interface Fase {
  /** Días de juego que dura la fase dentro del ciclo. */
  dias: number;
  /** Eventos esperados por día en esta fase (cualquier gravedad). */
  eventosPorDia: number;
  /** Peso relativo de cada gravedad al sortear. */
  pesos: Record<Gravedad, number>;
}

export interface Ritmo {
  id: string;
  nombre: string;
  /** Una línea para la pantalla de partida nueva. */
  lema: string;
  /** Fases en orden: calma, subida, pico, respiro. Vacío = sin ciclo (sorteo diario plano). */
  ciclo: Fase[];
  /** Fase plana para los ritmos sin ciclo. */
  plana?: Fase;
  /** Días mínimos entre dos eventos malos o amenazas. */
  minEntreMalas: number;
  /** Días mínimos entre dos amenazas. */
  minEntreAmenazas: number;
  /** Primer día en que puede salir una amenaza (luego lo ajusta la dureza). */
  primeraAmenaza: number;
}

export interface Dureza {
  id: string;
  nombre: string;
  lema: string;
  /** Multiplica el presupuesto de amenaza. */
  multAmenaza: number;
  /** Días de red de seguridad: ningún evento mata y el director rescata la comida. */
  redSeguridad: number;
  /** ¿Un evento puede matar a alguien directamente (heridas graves que no sanan)? */
  eventosMatan: boolean;
  /** Rango de la adaptación (ver §5.3). */
  adaptMin: number;
  adaptMax: number;
  /** Multiplica pérdidas de recursos de los eventos. */
  multPerdidas: number;
}

const p = (buena: number, neutra: number, mala: number, amenaza: number): Record<Gravedad, number> => ({ buena, neutra, mala, amenaza });

export const RITMOS: readonly Ritmo[] = [
  {
    id: "madre_musgo",
    nombre: "Madre Musgo",
    lema: "Crece despacio. Hay tiempo para construir entre tormenta y tormenta.",
    ciclo: [
      { dias: 5, eventosPorDia: 0.6, pesos: p(5, 4, 1, 0) },
      { dias: 2, eventosPorDia: 0.7, pesos: p(3, 3, 3, 0) },
      { dias: 1, eventosPorDia: 1, pesos: p(1, 1, 3, 3) },
      { dias: 2, eventosPorDia: 0.6, pesos: p(5, 3, 0, 0) },
    ],
    minEntreMalas: 2,
    minEntreAmenazas: 8,
    primeraAmenaza: 12,
  },
  {
    id: "viejo_martillo",
    nombre: "Viejo Martillo",
    lema: "Golpe y respiro, golpe y respiro. Cada vez un poco más fuerte.",
    ciclo: [
      { dias: 2, eventosPorDia: 0.7, pesos: p(4, 4, 1, 0) },
      { dias: 2, eventosPorDia: 0.9, pesos: p(2, 2, 4, 1) },
      { dias: 1, eventosPorDia: 1.2, pesos: p(1, 1, 3, 5) },
      { dias: 1, eventosPorDia: 0.6, pesos: p(5, 3, 0, 0) },
    ],
    minEntreMalas: 1.5,
    minEntreAmenazas: 4,
    primeraAmenaza: 8,
  },
  {
    id: "hueso_loco",
    nombre: "Hueso Loco",
    lema: "Tira los huesos y lee lo que salga. Nadie sabe qué trae mañana.",
    ciclo: [],
    plana: { dias: 1, eventosPorDia: 0.9, pesos: p(3, 3, 3, 2) },
    minEntreMalas: 1,
    minEntreAmenazas: 2,
    primeraAmenaza: 6,
  },
];

export const DUREZAS: readonly Dureza[] = [
  {
    id: "refugio",
    nombre: "Refugio",
    lema: "Para conocer la montaña. Los golpes duelen, pero nadie muere por mala suerte.",
    multAmenaza: 0.4,
    redSeguridad: 15,
    eventosMatan: false,
    adaptMin: 0.5,
    adaptMax: 1.0,
    multPerdidas: 0.5,
  },
  {
    id: "cronica",
    nombre: "Crónica",
    lema: "La experiencia pensada: duro pero justo. Recomendada.",
    multAmenaza: 1.0,
    redSeguridad: 5,
    eventosMatan: true,
    adaptMin: 0.6,
    adaptMax: 1.2,
    multPerdidas: 1.0,
  },
  {
    id: "leyenda",
    nombre: "Leyenda",
    lema: "Para quien ya enterró colonias. Los errores se pagan.",
    multAmenaza: 1.4,
    redSeguridad: 3,
    eventosMatan: true,
    adaptMin: 0.7,
    adaptMax: 1.4,
    multPerdidas: 1.25,
  },
  {
    id: "polvo_y_ceniza",
    nombre: "Polvo y Ceniza",
    lema: "La montaña no perdona. Casi todas las historias terminan mal.",
    multAmenaza: 2.0,
    redSeguridad: 0,
    eventosMatan: true,
    adaptMin: 0.8,
    adaptMax: 1.6,
    multPerdidas: 1.5,
  },
];

/** Constantes del director v1 (detalle en jugabilidad.md §5). */
export const DIRECTOR_PRESETS = {
  /** El director decide cada cuarto de día (300 ticks = 30 s reales a 1x). */
  periodoTicks: 300,
  ritmoPorDefecto: "viejo_martillo",
  durezaPorDefecto: "cronica",
  /** Riqueza = suma de cantidad × peso. */
  pesosRiqueza: { comida: 1, piedra: 1, mineral: 4, huertos: 8, casillas_excavadas: 0.5, artefactos: 150, poblacion: 40 },
  /** Presupuesto de amenaza = (base + riqueza / divisor) × dureza × adaptación. */
  presupuestoBase: 10,
  presupuestoDivisor: 25,
  /** Adaptación: empieza en `inicio` y se mueve dentro del rango de la dureza. */
  adaptacion: { inicio: 0.8, porDiaSinPerdidas: 0.02, porMuerte: -0.25, porHeridaGrave: -0.08, porCrisis: -0.05 },
  /** Tensión (0..100) que fuerza respiros. */
  tensionSinAmenazas: 40,
  tensionSoloBuenas: 60,
  /** Enfriamientos globales en días. */
  minEntreCartasConPausa: 0.5,
  enfriamientoFamilia: 1,
  enfriamientoActor: 2,
  /** Ánimo medio bajo el cual se suprimen eventos personales y sociales malos (evita espirales). */
  animoEspiral: -25,
} as const;
