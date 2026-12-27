/**
 * Ciudades vecinas, parte 1 ("Vecinos que cambian", diseño aprobado por David el 2026-12-26): textos de la era de cada
 * clan, su tierra cansada, sus crisis, su caída y quién vuelve a poblar sus ruinas (src/core/vecinos). Textos propios.
 * Lo que llega como rumor se dice en pretérito (sirve igual en la lista de rumores y en la crónica, que lo cuenta en
 * pasado), sin cifras. Topes de las cartas: título 32, texto 230, causa 120 letras.
 */

/** La era de una ciudad vecina por índice (ERAS de saber/api.ts), como se dice en la ficha. */
export const ERA_CIUDAD: readonly string[] = [
  "Era de la Piedra Viva",
  "Era del Asentamiento",
  "Era del Bronce",
  "Era del Hierro",
  "Era de los Gremios",
  "Era de la Pólvora",
  "Era del Vapor",
  "Era del Rayo",
  "Era de las Estrellas Hondas",
];

export const eraCiudad = (e: number): string =>
  ERA_CIUDAD[Math.max(0, Math.min(ERA_CIUDAD.length - 1, e))];

/** Hitos que la ficha recuerda (se guardan por número: agregar al final). */
export const enum Hito {
  Muralla = 0,
  Quiebra = 1,
  Cae = 2,
  Refundada = 3,
  SubeEra = 4,
  Olvida = 5,
  Nace = 6,
  /** La ruina de este clan la volvió a poblar otro (se anota en la ficha del caído). */
  Repoblada = 7,
}

/** Cómo le va a la ciudad, en la ficha y en el mapa. */
export type EstadoCiudad =
  | "creciendo"
  | "llena"
  | "cansada"
  | "crisis"
  | "menguando"
  | "ruina";

export const ESTADO_CIUDAD: Readonly<Record<EstadoCiudad, string>> = {
  creciendo: "creciendo",
  llena: "llena",
  cansada: "su tierra está cansada",
  crisis: "en crisis",
  menguando: "menguando",
  ruina: "en ruinas",
};

export const VECINOS_TXT = {
  /** La primera línea de la ficha: "Era del Bronce · unas 250 personas · creciendo". */
  linea: (era: string, gente: number, estado: string) =>
    `${era} · ${gente < 20 ? "pocas personas" : `unas ${Math.round(gente / 10) * 10} personas`} · ${estado}`,
  segun: "Según cuentan: nadie de los nuestros la ha visto.",
  ruinaLinea: (anio: number) => `Ruinas desde el año ${anio}`,
  repoblada: (clan: string) => `Las volvieron a poblar los ${clan}.`,
  adelante: (n: number) =>
    n === 1
      ? "Saben más que nosotros: van una era adelante."
      : `Saben más que nosotros: van ${n} eras adelante.`,
  /** Lo que se recuerda de su ciudad (ficha), con su año. */
  hito: (k: Hito, anio: number, era: string, otro: string): string => {
    const a = `Año ${anio}: `;
    switch (k) {
      case Hito.Muralla:
        return `${a}levantaron su muralla.`;
      case Hito.Quiebra:
        return `${a}su tierra cansada no dio para todos y mucha gente se fue.`;
      case Hito.Cae:
        return `${a}se fueron los últimos y quedaron las ruinas.`;
      case Hito.Refundada:
        return `${a}una familia de los ${otro} pobló unas ruinas.`;
      case Hito.SubeEra:
        return `${a}llegaron a la ${era}.`;
      case Hito.Olvida:
        return `${a}eran pocos y olvidaron oficios: volvieron a la ${era}.`;
      case Hito.Nace:
        return `${a}la fundó una familia de los ${otro}.`;
      default:
        return `${a}los ${otro} volvieron a poblar sus ruinas.`;
    }
  },
};

/** Lo que corre como rumor (Clase.Ciudad del mundo exterior): en pretérito y sin cifras. */
export const RUMOR_CIUDAD = {
  era: (clan: string, era: string) => `los ${clan} llegaron a la ${era}`,
  quiebra: (clan: string) =>
    `la tierra de los ${clan} se cansó y mucha gente se fue de su ciudad`,
  cae: (clan: string, con: string) =>
    `los últimos ${clan} dejaron su ciudad y se fueron con los ${con}; quedaron las ruinas`,
  caeSola: (clan: string) =>
    `los últimos ${clan} dejaron su ciudad; quedaron las ruinas`,
  refundada: (clan: string, de: string) =>
    `una familia de los ${de} volvió a poblar las ruinas de los ${clan}`,
  nace: (clan: string, de: string) =>
    `una familia de los ${de} se fue a fundar la ciudad de los ${clan}`,
};

/** Las causas (verdaderas) de esos hechos. */
export const CAUSA_CIUDAD = {
  eraContacto: "lo que aprendieron de vecinos que sabían más",
  /** Ciudades vecinas, parte 4: buena parte lo copiaron de nuestros tratos. */
  eraNosotros: "lo que copiaron de nosotros en cada trato",
  eraSola: "su propio empeño, año tras año",
  quiebra: (golpe: string) => `una tierra cansada de tanta gente y ${golpe}`,
  golpeCosecha: "una mala cosecha",
  golpeGuerra: "una guerra",
  golpePeste: "una peste",
  golpeHambre: "el hambre",
  golpeOtro: "un mal año",
  cae: "quedaba muy poca gente para sostener la ciudad",
  hija: "su ciudad se llenó y les faltaba tierra",
};

export const CAIDA_CERCA = {
  titulo: (clan: string) => `Cayeron los ${clan}`,
  texto: (clan: string, con: string | null) =>
    `Llegó la noticia: en la ciudad de los ${clan} quedaba poca gente y los últimos se fueron${con ? ` con los ${con}` : ""}. Quedaron sus ruinas; alguna familia podría volver a poblarlas.`,
  causa: "Quedaba muy poca gente para sostener la ciudad.",
};
