/**
 * Textos base de las zonas del jugador (src/core/zonas; docs/diseno.md, "Enfermería y zonas", "Zonas en general",
 * "Con el dedo y con el ratón" y "Cómo se ven en 3D"). Tramo EZ0: los usan Z1 y Z2. Textos propios. Topes: título 32,
 * causa 120, opción 40 letras (LIMITES de content/types.ts). {x}: lo que falta; {d}: lo deducido; {q}: quiénes.
 */
import type { Destino, ZonaK } from "../core/zonas/api";

export interface ZonaDef {
  nombre: string;
  icono: string;
  /** Color del suelo teñido (alfa 0,18) y del borde, 0xRRGGBB. */
  color: number;
  /** Una línea para la tira y la tarjeta. */
  ayuda: string;
}

/** Las zonas de suelo. */
export const ZONA_DEF: Readonly<Record<ZonaK, ZonaDef>> = {
  huerto: { nombre: "Huerto", icono: "🌱", color: 0x5f9a4a, ayuda: "Bancales: aquí se siembra" },
  noaqui: { nombre: "Aquí no", icono: "⊘", color: 0x8a8a8a, ayuda: "Ni el plano ni las obras solas ponen nada aquí" },
  nopasar: { nombre: "No pasar", icono: "⚠", color: 0xa24a3c, ayuda: "Peligro: la rodean salvo para huir o rescatar" },
  adentro: { nombre: "Adentro", icono: "🛖", color: 0xd09a3a, ayuda: "Aquí se refugian todos cuando suena la campana" },
  cantera: { nombre: "Cantera", icono: "⛏", color: 0x6f8fb0, ayuda: "La piedra que sacan solos sale de aquí" },
};

/** Los seis destinos de cuarto (botones de la hoja "¿Para qué es este cuarto?"). Curar: blanco hueso con la cruz. */
export const DESTINO_DEF: Readonly<Record<Destino, ZonaDef>> = {
  dormir: { nombre: "Dormir", icono: "🛏", color: 0x6a7fb0, ayuda: "Camas y nada más" },
  curar: { nombre: "Curar", icono: "✚", color: 0xe8e0cc, ayuda: "Camas de curar y el rincón del curandero" },
  guardar: { nombre: "Guardar", icono: "🏺", color: 0xa8804a, ayuda: "Estantes y vasijas" },
  trabajar: { nombre: "Trabajar", icono: "⚒", color: 0x8c6a4a, ayuda: "Bancos y rincones de oficio" },
  comer: { nombre: "Comer", icono: "🍲", color: 0xc07040, ayuda: "Fuego de cocina y mesa" },
  aislar: { nombre: "Aislar", icono: "▥", color: 0x7a9a8a, ayuda: "El enfermo aquí no contagia a nadie" },
};

/** La fila del menú 🔨 y la hoja del destino. */
export const ZONAS_UI = {
  fila: "🗺 Zonas",
  cuarto: "Cuarto",
  pregunta: "¿Para qué es este cuarto?",
  hoy: "Hoy es: {d}",
  abierto: "Esto es una galería abierta: cierra el cuarto o marca un rectángulo",
  marcar: "Marcar rectángulo",
  mover: "Mover",
  agrandar: "Agrandar",
  recortar: "Recortar",
  quitar: "Quitar",
  abajo: "También abajo",
  confirmar: "✓",
  cancelar: "✕",
} as const;

/** La tarjeta y las líneas del registro. */
export const ZONAS_LINEA = {
  tuya: "{d} · lo marcaste tú",
  falta: "{d} · lo marcaste tú · falta: {x}",
  plano: "{d} · lo puso la colonia",
  quitada: "El {d} ya no está cerrado: se quitó su destino",
  tope: "Ya hay muchas zonas: quita una antes de marcar otra",
  pisada: "Ahí ya hay una zona tuya",
} as const;

/** Z1: lo que le falta a un cuarto con destino (la tarjeta: "falta: agua cerca"), por destino. */
export const ZONAS_FALTA = {
  camas: "camas",
  agua: "agua cerca",
  luz: "luz",
  guarda: "estantes o vasijas",
  oficio: "un rincón de oficio",
  fuego: "fuego adentro",
  cama: "una cama",
} as const;

/** Z1: las líneas de las órdenes (barra) y la causa de una obra que siguió un destino. */
export const ZONAS_Z1 = {
  puesta: (n: string) => `Marcaste ${n}.`,
  quitadaZona: (n: string) => `Quitaste ${n}.`,
  destino: (d: string) => `Este cuarto es para ${d}.`,
  sinDestino: "El cuarto vuelve a ser lo que deduce la colonia.",
  causa: (d: string) => `Lo marcaste tú: cuarto para ${d}`,
  /** "Hoy es: …" cuando la colonia no deduce nada. */
  nada: "un cuarto sin uso",
  /** Sin lugar (rectángulo fuera del mapa o vacío). */
  fuera: "Ahí no hay dónde marcar",
} as const;

/**
 * Zona de cantera (zonas/cantera.ts; decisión "Zona de cantera" del 2026-12-25): la causa de lo que pican ahí, los
 * avisos cuando la zona no da (con su causa, como en "Lo que falta") y el acarreo. Topes: causa 120 letras.
 */
export type PorCantera = "agotada" | "camino" | "agua" | "techo";
export const CANTERA_ZONA = {
  /** La causa de la sala que abren en la zona: la de siempre, dicha en tu zona. */
  causa: (c: string) => `${c.replace(/\.$/, "")} (en tu zona de cantera).`,
  /** Por qué la zona no da hoy (lo que sigue: la cantera de siempre, junto a la escalera). */
  por: {
    agotada: "Tu zona de cantera ya no tiene roca para picar",
    camino: "Nadie llega a la roca de tu zona de cantera",
    agua: "Tu zona de cantera tiene agua cerca: nunca pican hacia el agua",
    techo: "Más hueco en tu zona de cantera dejaría el techo sin apoyo",
  } satisfies Record<PorCantera, string>,
  vuelven: "sacan la piedra junto a la escalera, como antes",
  /** La línea de la barra y la nota de la fila Materiales. */
  aviso: (por: PorCantera) => `${CANTERA_ZONA.por[por]}: ${CANTERA_ZONA.vuelven}.`,
  /** La zona vuelve a dar. */
  otraVez: "Vuelven a sacar la piedra de tu zona de cantera.",
  /** ↔ Mover de una cantera de tu zona. */
  noMover: "Es de tu zona de cantera: mueve la zona y la buscan ahí.",
  /** El trabajo de llevar la piedra (la ficha del colono). */
  lleva: "Lleva piedra a la despensa",
  deja: "Deja la piedra",
} as const;
