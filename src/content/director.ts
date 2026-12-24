/**
 * Ajustes del director de eventos v1 (era 1): "ritmos" (la personalidad que reparte los eventos) y
 * "durezas" (cuánto golpea). Son datos; el algoritmo está en docs/experiencia/jugabilidad.md §5.
 * Nombres propios, inspirados en la idea de los narradores de RimWorld, sin copiar los suyos.
 * Un juego desquiciado (2026-12-24): los umbrales de tensión, la separación y el antiespiral de aquí son los de calmo;
 * clásico y Desquiciado los aflojan o los quitan con `DIRECTOR_POR_DIFICULTAD` (src/content/dificultad.ts).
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
    nombre: "Montaña Hambrienta",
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

// ---------------------------------------------------------------------------------------------
// Variedad (fase 3): que cada colonia reciba SUS eventos. Decisión en docs/decisiones.md,
// "Director v2: eventos según la cultura, la gente y la semilla".
// ---------------------------------------------------------------------------------------------

/** Afinidad de una plantilla con el clan: multiplica su peso en el sorteo. */
export interface Afinidad {
  /** Valor de la cultura del clan (id de VALUES, −40..40) → peso (−2..2): + si el clan lo valora, − si lo desprecia. */
  valores?: Readonly<Record<string, number>>;
  /** Rasgo (id de FACETS) → peso: + si abunda gente con el rasgo alto, − si abunda el bajo. */
  rasgos?: Readonly<Record<string, number>>;
  /** Más probable cuantos más creyentes hay (de ×0,5 sin creyentes a ×2 con todos). */
  fe?: boolean;
  /** Más probable (×1,5) si algún espíritu de la colonia tiene este temperamento. */
  temperamento?: "generoso" | "celoso" | "caprichoso";
}

/**
 * Afinidades por plantilla. Los peligros físicos (derrumbe, crecida, aire viciado, temblor, helada, rayo)
 * no tienen: los decide el mapa y su causa, no lo que el clan cree. Ids que falten = sin afinidad.
 */
export const AFINIDAD: Readonly<Record<string, Afinidad>> = {
  personal_figura_tallada: { valores: { artesania: 2 }, rasgos: { estetica: 1, paciencia: 1 } },
  personal_pesadilla: { rasgos: { ansiedad: 2, imaginacion: 1 } },
  personal_amistad_de_pico: { valores: { paz: 1, trabajo: 1 }, rasgos: { sociabilidad: 1, cortesia: 1 } },
  personal_rencilla: { valores: { paz: -2, ley: -1 }, rasgos: { colera: 2, templanza: -1, generosidad: -1 } },
  personal_extrana_el_cielo: { valores: { naturaleza: 1 }, rasgos: { aventura: -1 } },
  personal_canto_de_trabajo: { valores: { trabajo: 1, tradicion: 1 }, rasgos: { alegria: 2, humor: 1 } },
  personal_preguntas_sin_fin: { valores: { saber: 2, familia: 1 }, rasgos: { curiosidad: 2 } },
  natural_otono_generoso: { valores: { naturaleza: 1 } },
  natural_bandada: { valores: { naturaleza: 2 }, rasgos: { curiosidad: 1 } },
  subsuelo_veta_brillante: { valores: { riqueza: 2, trabajo: 1 } },
  subsuelo_eco_hueco: { rasgos: { curiosidad: 1, aventura: 1 } },
  subsuelo_caverna_hallada: { rasgos: { aventura: 2 } },
  subsuelo_huesos_de_piedra: { valores: { saber: 1, fe: 1 }, rasgos: { curiosidad: 1 } },
  subsuelo_geoda: { valores: { riqueza: 1, artesania: 1 }, rasgos: { estetica: 1 } },
  subsuelo_rio_oscuro: { valores: { naturaleza: 1 }, rasgos: { aventura: 1 } },
  subsuelo_hongos_de_luz: { valores: { naturaleza: 1 }, rasgos: { estetica: 1 } },
  social_reparto_escaso: { valores: { ley: 1, familia: 1 }, rasgos: { generosidad: -1 } },
  social_noche_de_cuentos: { valores: { tradicion: 2, familia: 1 }, rasgos: { sociabilidad: 1, humor: 1 } },
  social_pico_disputado: { valores: { riqueza: 1, paz: -1 }, rasgos: { terquedad: 2, vanidad: 1 } },
  social_consejo_del_rumbo: { valores: { ley: 1, tradicion: 1 } },
  social_forastero: { valores: { paz: 1, familia: 1 }, rasgos: { confianza: 1, generosidad: 1 } },
  social_migrantes: { valores: { familia: 1, paz: 1 }, rasgos: { confianza: 1 } },
  arrebato_inicio: { valores: { artesania: 2 }, rasgos: { imaginacion: 2 } },
  arrebato_vision: { valores: { artesania: 1, fe: 1 }, rasgos: { imaginacion: 1 }, fe: true },
  tradicion_relato_al_fuego: { valores: { tradicion: 2 }, rasgos: { sociabilidad: 1 } },
  tradicion_dos_versiones: { valores: { tradicion: 1, saber: 1 }, rasgos: { terquedad: 1, confianza: -1 } },
  tradicion_relato_en_peligro: { valores: { tradicion: 2 } },
  tradicion_cancion_de_hazana: { valores: { tradicion: 1, artesania: 1 }, rasgos: { vanidad: 1, alegria: 1 } },
  tradicion_miedo_heredado: { valores: { tradicion: 1 }, rasgos: { valentia: -2, ansiedad: 1 } },
  espiritu_ofrenda_pedida: { valores: { fe: 2 }, fe: true },
  espiritu_enojo: { valores: { fe: 1 }, rasgos: { ansiedad: 1 }, fe: true, temperamento: "celoso" },
  espiritu_buenas_senales: { valores: { fe: 1 }, fe: true, temperamento: "generoso" },
  espiritu_sueno_revelado: { valores: { fe: 1 }, rasgos: { imaginacion: 1 }, fe: true, temperamento: "caprichoso" },
  espiritu_burla: { valores: { fe: -2 }, rasgos: { humor: 1, piedad: -1 } },
  espiritu_primer_altar: { valores: { fe: 2, tradicion: 1 }, fe: true },
  espiritu_rito_difuntos: { valores: { fe: 1, tradicion: 1, familia: 1 }, fe: true },
};

/** Constantes del sorteo con variedad (todo en %, enteros). */
export const VARIEDAD = {
  pctPorPuntoValor: 4,
  /** Cada punto de (% de gente con el rasgo alto − % con el bajo) × peso suma este % (en décimas). */
  decimasPorPuntoRasgo: 15,
  /** Límites del multiplicador de cultura y del de rasgos. */
  multMin: 40,
  multMax: 250,
  /**
   * Sabor de la semilla: cada plantilla recibe uno de estos % fijos según la semilla (sin guardarse). Las que
   * tienen afinidad (lo que hace la gente) varían mucho: cada clan tiene costumbres que casi no se ven en otro.
   * Las demás (peligros y hallazgos del mapa), poco: las decide el mundo.
   */
  sabores: [5, 15, 40, 100, 180, 300, 500],
  saboresMundo: [60, 80, 100, 125, 160],
  /** Cultura: cada punto de (valor × peso) suma este % (un valor de ±35 con peso 1 → ×2,4 o ×0,4). */
  /**
   * Peso de "nada de esta gravedad" en cada sorteo (un evento de peso 2 con todo neutro pesa 200): lo ajeno al
   * clan (afinidad o sabor bajos) casi no sale aunque sea lo único posible; el director prueba la gravedad
   * siguiente, más leve.
   */
  pesoNada: 400,
  /** Novedad: una plantilla que nunca salió pesa este %. */
  primeraVez: 100,
  /** Después: base + por día desde la última vez, entre el mínimo y el máximo (rota las plantillas). */
  novedadBase: 40,
  novedadPorDia: 3,
  novedadMax: 130,
} as const;
