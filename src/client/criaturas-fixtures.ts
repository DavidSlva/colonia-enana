/**
 * Fase 8e, tramo C0: datos de ejemplo de las criaturas con la forma del contrato (src/core/criaturas/api.ts), para que
 * la pantalla y el 3D (tramo C6: tarjeta V1, Bestiario V3, mapa del mundo V4, elegir lugar V5, modelos V7) trabajen sin
 * núcleo y para sus pruebas. Se carga solo con `?demo=criaturas` (C6 lo engancha en demos.ts). Textos propios.
 */
import {
  NIDO_STRIDE, RASTRO_STRIDE, RASTROS, VELO_STRIDE,
  type CriaturaTarjeta, type CriaturasVista, type GrandeDef, type GrandeEstado, type GrandeVista, type BestiaPrevia, type Criado,
  type AmenazaBestia,
} from "../core/criaturas/api";
import {
  SP_BRASILLA, SP_GARRON, SP_TAMBORILERO, SP_VELATRIZ, SP_ESCARCHON, SP_BOCALODO, SP_ZAHORILLO, SP_ALBADON,
} from "../core/systems/fauna";

const r = (k: (typeof RASTROS)[number]) => RASTROS.indexOf(k);

/** Dos Grandes del mundo de ejemplo (las de las muestras de texto del diseño). */
export const DEMO_GRANDES_DEF: GrandeDef[] = [
  {
    id: 0, cuerpo: "serpentina", piel: "pizarra", arma: "hiel", guarida: "charca", apetito: ["agua_desviada"], aleja: "agua_corre",
    tamano: "enorme",
    nombres: [{ pueblo: 2, nombre: "Ulvarak", glosa: "la que bebe" }, { pueblo: 4, nombre: "Ombel Tun", glosa: "boca del lago" }],
    epiteto: "la que bebe el río", leyenda: [11, 37], x: 14, y: 9, sitio: 3, nace: -312, origen: "natural",
  },
  {
    id: 1, cuerpo: "coraza", piel: "cavadora", arma: "cola", guarida: "caverna", apetito: ["ruido_cantera", "metal_fundido"], aleja: "silencio",
    tamano: "grande",
    nombres: [{ pueblo: 1, nombre: "Teshmun", glosa: "golpe lento" }],
    epiteto: "la de la pinza rota", leyenda: [52], x: 20, y: 15, sitio: -1, nace: -140,
    herida: { texto: "le falta la pinza izquierda", lado: "izquierda", por: 7, anio: -98 },
    origen: "sierva", dios: 3,
  },
];

export const DEMO_GRANDES_ESTADO: GrandeEstado[] = [
  { id: 0, vida: "ronda", hasta: -1, escalon: "ronda", desde: 96_000, x: 14, y: 9, radio: 3, saciada: 0, ofrendas: 2, visitas: 1, crias: 0, sabe: "vista", dicen: false, muda: false, muere: -1, mato: -1 },
  { id: 1, vida: "dormida", hasta: 400_000, escalon: "sabe", desde: 0, x: 20, y: 15, radio: 2, saciada: 0, ofrendas: 0, visitas: 0, crias: 0, sabe: "oida", dicen: true, muda: false, muere: -1, mato: -1 },
];

export const DEMO_BESTIA_PREVIA: BestiaPrevia = {
  id: 0, cuerpo: "serpentina", piel: "pizarra", arma: "hiel", guarida: "charca", apetito: ["agua_desviada"], aleja: "agua_corre",
  tamano: "enorme", nombres: DEMO_GRANDES_DEF[0].nombres, epiteto: "la que bebe el río", x: 14, y: 9, sitio: 3, nace: -312, muere: null, duerme: 0,
};

export const DEMO_GRANDES_VISTA: GrandeVista[] = [
  {
    id: 0, nombre: "Ulvarak", glosa: "la que bebe", epiteto: "la que bebe el río", otros: [{ pueblo: "Tolank", nombre: "Ombel Tun" }],
    cuerpo: "serpentina", tamano: "enorme",
    texto: "Una serpentina enorme de piel de pizarra. Duerme en el fondo de la charca de Ama y sale cuando le desvían el agua. Escupe una hiel que quema. Dicen que hace trescientos años se tragó la aldea de Kel-Ama con su gente dentro.",
    escalon: "ronda", vida: "ronda", sabe: "vista", dicen: false,
    apetito: "La trae el agua que sacamos de su charca.", aleja: "El agua que corre la aleja.",
    leyenda: [{ anio: -312, texto: "Llegó al lago de Ama." }, { anio: -301, texto: "Se tragó la aldea de Kel-Ama con su gente dentro." }],
    guarida: { x: 14, y: 9 }, radio: 3,
  },
  {
    id: 1, nombre: "Teshmun", glosa: "golpe lento", epiteto: "la de la pinza rota", otros: [],
    cuerpo: "coraza", tamano: "grande",
    texto: "Una coraza grande de ocho patas y dos pinzas desiguales. Llega por la roca: antes se oye un golpe lento en las paredes. Su cola tumba los puntales. Dicen que Hrenna la de la lanza negra le partió la pinza izquierda.",
    escalon: "sabe", vida: "dormida", sabe: "oida", dicen: true, apetito: null, aleja: null,
    leyenda: [{ anio: -98, texto: "Hrenna la de la lanza negra le partió la pinza izquierda." }],
    dios: "Duru",
  },
];

export const DEMO_TARJETAS: CriaturaTarjeta[] = [
  {
    sp: SP_VELATRIZ, nombre: "velatriz", sabe: "vista",
    atrae: ["las polillas que siguen la luz"], aleja: ["el humo", null], deja: ["seda de velo"],
    vinculos: [{ v: "criar", boton: "Armar un velario", puede: false, porque: "falta el saber Velario" }, { v: "ahuyentar", boton: "Quemar los velos", puede: true }],
    riesgo: "Muerde solo si la acorralan.",
  },
  {
    sp: SP_BRASILLA, nombre: "brasilla", sabe: "estudiada",
    atrae: ["el moho de la despensa húmeda"], aleja: ["el fuego"], deja: [],
    vinculos: [{ v: "criar", boton: "Criar", puede: true }],
    riesgo: "No hace daño.", criado: { nombre: "Chispa", dueno: "Asa", uso: "luz", arisco: false },
  },
  {
    sp: SP_ESCARCHON, nombre: "escarchón", sabe: "oida",
    atrae: [null], aleja: [null], deja: ["piel blanca", "grasa"],
    vinculos: [{ v: "cazar", boton: "Cazar", puede: true }, { v: "evitar", boton: "Dejar", puede: true }],
    riesgo: "Caza bajo la nieve: sale junto a lo que huele a carne.",
  },
];

export const DEMO_CRIADOS: Criado[] = [
  { ranura: 5, sp: SP_BRASILLA, dueno: 3, nombre: "Chispa", uso: "luz", arisco: false, madre: -1, desde: 50_000 },
  { ranura: 9, sp: SP_GARRON, dueno: 1, nombre: "Gris", uso: "guardian", arisco: false, madre: -1, desde: 80_000 },
];

export const DEMO_AMENAZA: AmenazaBestia = {
  bando: { k: "bestia", id: 0 }, objetivo: "comer",
  grupo: { n: 1, fuerza: 60, aguante: 80, nombrados: [], causa: "serpentina enorme de piel de pizarra" },
  causa: "La trae el agua que sacamos de su charca.", aviso: "Se llevó un lanudo anoche.",
  avisoTick: 96_000, llegaTick: 98_400, razon: { k: "bestia", frase: "La trae el agua que sacamos de su charca.", t: 96_000, peso: 40 }, escalon: "ronda",
};

const plano = (filas: number[][], stride: number) => {
  const a = new Int16Array(filas.length * stride);
  filas.forEach((f, k) => a.set(f, k * stride));
  return a;
};

export const DEMO_CRIATURAS: CriaturasVista = {
  bestiario: [
    { sp: SP_VELATRIZ, grande: -1, nombre: "velatriz", sabe: "vista", linea: "Tiende velos en las galerías húmedas.", hecho: 12 },
    { sp: SP_ZAHORILLO, grande: -1, nombre: "zahorillo", sabe: "estudiada", linea: "Donde se posan al alba hay agua honda.", hecho: 30 },
    { sp: SP_BOCALODO, grande: -1, nombre: "bocalodo", sabe: "oida", linea: "Dicen que algo vive en la charca del este.", hecho: -1 },
    { sp: SP_ALBADON, grande: -1, nombre: "albadón", sabe: "oida", linea: "Vieron uno cruzando el río.", hecho: -1 },
    { sp: -1, grande: 0, nombre: "Ulvarak", sabe: "vista", linea: "La que bebe el río. Ronda la charca del este.", hecho: 41 },
    { sp: -1, grande: 1, nombre: "Teshmun", sabe: "oida", linea: "Dicen que duerme bajo las Lomas Rojas.", hecho: -1 },
  ],
  grandes: DEMO_GRANDES_VISTA,
  rastros: plano(
    [
      [10, 12, r("huellas"), SP_ESCARCHON, 0],
      [11, 12, r("tunel_nieve"), SP_ESCARCHON, 1],
      [30, 8, r("burbujas"), SP_BOCALODO, 0],
      [22, 20, r("arboles_tumbados"), -1, 2],
      [24, 21, r("muda"), -1, 3],
      [40, 40, r("tamborileo"), SP_TAMBORILERO, 0],
    ],
    RASTRO_STRIDE,
  ),
  nidos: plano([[42, 41, SP_TAMBORILERO, 1, 0]], NIDO_STRIDE),
  velos: plano([[18, 30, 21, 30, 0], [19, 33, 19, 36, 1]], VELO_STRIDE),
  rumores: [{ grande: 1, x: 20, y: 15, f: 40, linea: "Los de Tolank dicen que Teshmun despertó: la roca golpea de noche." }],
  peligro: { grande: 0, linea: "⚔ peligro: dicen que cerca ronda Ulvarak, la que bebe el río (despierta)." },
};
