/**
 * Fase 8e, tramo C0: las criaturas fantásticas como datos (docs/diseno.md, "Criaturas fantásticas": "El bestiario
 * base" y "Materiales de criatura"). `CRIATURA[sp]` es la tabla paralela a `SPECIES` (systems/fauna.ts) con lo que
 * SpeciesDef no tiene: dónde vive por capa, qué la atrae, qué la aleja, el vínculo, las señales y lo que deja.
 * Las de antes de la 8e no tienen entrada (null), salvo el garrón, que suma su cría (ficha 15).
 * Nada de esto corre todavía: lo leen C1 (fauna), C2 (crianza) y C5 (materiales). Textos propios.
 * Los ids de los textos de `senales` los escribe C1 en este archivo (al final).
 */
import { Biome, Geology } from "../core/world/site";
import type { CriaturaDef, MaterialCriatura } from "../core/criaturas/api";
import {
  NUM_SPECIES, SP_GARRON, SP_BRAMADOR, SP_RISCON, SP_ESCARCHON, SP_ZAHORILLO, SP_BOCALODO, SP_MANOSO, SP_CORNAMUSGO,
  SP_BRASILLA, SP_VELATRIZ, SP_TAMBORILERO, SP_RUMIAPIEDRA, SP_OYELEJOS, SP_ASCUANA, SP_ALBADON,
} from "../core/systems/fauna";

const ABIERTOS = [Biome.Bosque, Biome.Pradera, Biome.Tundra, Biome.Desierto, Biome.Pantano, Biome.Montaña];

const DEFS: CriaturaDef[] = [
  {
    sp: SP_GARRON, capa: "superficie", biomas: [], geologias: [], agua: false, era: 0, conducta: "ninguna",
    atrae: ["ganado", "carne_curada"], aleja: ["fuego"], vinculos: ["cazar", "criar"],
    senales: [{ k: "huellas", dias: 1, texto: "garron_huellas" }],
    deja: [{ mat: "carne", n: 3 }, { mat: "cuero", n: 2 }], hiere: true, saberes: ["amansar"],
  },
  {
    sp: SP_BRAMADOR, capa: "superficie", biomas: [Biome.Pradera, Biome.Bosque, Biome.Tundra], geologias: [], agua: false, era: 0, conducta: "paso",
    atrae: ["pasto_alto"], aleja: ["fuego"], vinculos: ["cazar", "criar"],
    senales: [{ k: "pensamiento", dias: 3, texto: "bramador_tiembla" }, { k: "polvo", dias: 1, texto: "bramador_polvo" }, { k: "pasto_aplastado", dias: 1, texto: "bramador_ruta" }],
    deja: [{ mat: "carne", n: 12 }, { mat: "cuero_grueso", n: 3 }, { mat: "cuerno_arco", n: 1 }], hiere: true, saberes: ["amansar"],
  },
  {
    sp: SP_RISCON, capa: "superficie", biomas: [Biome.Montaña, Biome.Tundra], geologias: [], agua: false, era: 0, conducta: "derriba",
    atrae: ["sal"], aleja: ["ruido_cantera"], vinculos: ["cazar", "criar"],
    senales: [{ k: "piedras_sueltas", dias: 2, texto: "riscon_piedras" }, { k: "tarjeta", dias: 2, texto: "riscon_celo" }],
    deja: [{ mat: "cuerno_capas", n: 1 }, { mat: "lana", n: 2 }, { mat: "carne", n: 4 }], hiere: false, saberes: ["amansar"],
  },
  {
    sp: SP_ESCARCHON, capa: "superficie", biomas: [Biome.Tundra, Biome.Montaña], geologias: [], agua: false, era: 0, conducta: "bajo_nieve",
    atrae: ["carne_curada"], aleja: ["fuego", "ruido"], vinculos: ["cazar", "evitar"],
    senales: [{ k: "tunel_nieve", dias: 1, texto: "escarchon_tunel" }, { k: "huellas", dias: 1, texto: "escarchon_huellas" }],
    deja: [{ mat: "piel_blanca", n: 2 }, { mat: "grasa", n: 2 }], hiere: true, saberes: [],
  },
  {
    sp: SP_ZAHORILLO, capa: "superficie", biomas: [Biome.Desierto, Biome.Pradera], geologias: [], agua: false, era: 0, conducta: "corro",
    atrae: ["agua_honda"], aleja: ["caza"], vinculos: ["seguir"],
    senales: [], deja: [{ mat: "pluma", n: 1 }], hiere: false, saberes: ["seguir_zahorillo"],
  },
  {
    sp: SP_BOCALODO, capa: "superficie", biomas: [Biome.Pantano, Biome.Selva], geologias: [], agua: true, era: 0, conducta: "embosca",
    atrae: ["agua_mismo_punto"], aleja: ["agua_corre", "vaciar_charca"], vinculos: ["cazar", "ahuyentar", "evitar"],
    senales: [{ k: "burbujas", dias: 1, texto: "bocalodo_burbujas" }, { k: "pensamiento", dias: 1, texto: "bocalodo_no_volvio" }],
    deja: [{ mat: "escama_placa", n: 2 }, { mat: "hiel", n: 1 }], hiere: true, saberes: ["arpon"],
  },
  {
    sp: SP_MANOSO, capa: "superficie", biomas: [Biome.Selva, Biome.Bosque], geologias: [], agua: false, era: 0, conducta: "roba",
    atrae: ["brillante_suelto"], aleja: ["humo"], vinculos: ["trato", "cazar"],
    senales: [], deja: [{ mat: "cuero", n: 1 }], hiere: false, saberes: [],
  },
  {
    sp: SP_CORNAMUSGO, capa: "superficie", biomas: [Biome.Bosque, Biome.Pantano], geologias: [], agua: false, era: 0, conducta: "pasta_huertos",
    atrae: ["verde_tierno"], aleja: ["humo_amargo"], vinculos: ["domar", "cazar", "ahuyentar"],
    senales: [{ k: "tarjeta", dias: 2, texto: "cornamusgo_viene" }],
    deja: [{ mat: "musgo_vivo", n: 2 }, { mat: "cuerno_raiz", n: 1 }, { mat: "carne", n: 14 }], hiere: true, saberes: ["amansar"],
  },
  {
    sp: SP_BRASILLA, capa: "alta", biomas: [], geologias: [Geology.Caliza], agua: false, era: 0, conducta: "luz",
    atrae: ["moho"], aleja: ["fuego"], vinculos: ["criar"],
    senales: [], deja: [], hiere: false, saberes: ["amansar", "hongo_luz"],
  },
  {
    sp: SP_VELATRIZ, capa: "alta", biomas: [], geologias: [Geology.Caliza], agua: true, era: 0, conducta: "velos",
    atrae: ["polillas"], aleja: ["humo", "sequedad"], vinculos: ["criar", "ahuyentar"],
    senales: [{ k: "velo", dias: 1, texto: "velatriz_velo" }],
    deja: [{ mat: "seda_velo", n: 1 }], hiere: true, saberes: ["velario"],
  },
  {
    sp: SP_TAMBORILERO, capa: "media", biomas: [], geologias: [Geology.Sedimentaria, Geology.Caliza], agua: false, era: 1, conducta: "nido",
    atrae: ["calor"], aleja: ["roca_dura", "humo"], vinculos: ["convivir", "ahuyentar", "cazar"],
    senales: [{ k: "tamborileo", dias: 5, texto: "tamborilero_golpe" }, { k: "polvo", dias: 1, texto: "tamborilero_polvillo" }],
    deja: [{ mat: "cera_tambor", n: 2 }, { mat: "quitina", n: 1 }], hiere: true, saberes: ["cera_sello"],
  },
  {
    sp: SP_RUMIAPIEDRA, capa: "media", biomas: [], geologias: [Geology.Ignea, Geology.Metamorfica], agua: false, era: 1, conducta: "come_veta",
    atrae: ["veta_abierta"], aleja: ["ruido_cantera"], vinculos: ["criar", "evitar"],
    senales: [{ k: "raspadura", dias: 1, texto: "rumiapiedra_raspa" }],
    deja: [{ mat: "gastrolito", n: 2 }, { mat: "piel_lajas", n: 1 }, { mat: "carne", n: 4 }], hiere: false, saberes: ["amansar"],
  },
  {
    sp: SP_OYELEJOS, capa: "honda", biomas: [], geologias: [], agua: false, era: 2, conducta: "caza_ruido",
    atrae: ["ruido", "ruido_cantera"], aleja: ["silencio", "muro_sordo"], vinculos: ["evitar", "cazar"],
    senales: [{ k: "eco", dias: 2, texto: "oyelejos_eco" }, { k: "pensamiento", dias: 2, texto: "oyelejos_responde" }],
    deja: [{ mat: "hueso_suena", n: 1 }], hiere: true, saberes: ["trampa_foso", "campana_hueso"],
  },
  {
    sp: SP_ASCUANA, capa: "honda", biomas: [], geologias: [], agua: false, era: 2, conducta: "busca_calor",
    atrae: ["calor", "combustible"], aleja: ["agua"], vinculos: ["cazar", "criar", "ahuyentar"],
    senales: [{ k: "piedra_caliente", dias: 1, texto: "ascuana_rastro" }],
    deja: [{ mat: "escama_no_arde", n: 1 }], hiere: true, saberes: [],
  },
  {
    sp: SP_ALBADON, capa: "superficie", biomas: ABIERTOS, geologias: [], agua: false, era: 0, conducta: "de_paso",
    atrae: ["pasto_alto", "quietud"], aleja: ["humo", "ruido"], vinculos: ["evitar", "cazar", "apaciguar"],
    senales: [{ k: "rumor", dias: 10, texto: "albadon_rumor" }, { k: "carta", dias: 0, texto: "albadon_llega" }],
    deja: [{ mat: "cuerno_espiral", n: 1 }, { mat: "crin_blanca", n: 1 }, { mat: "carne", n: 20 }], hiere: true, saberes: ["trato_bestias"],
  },
];

/** Por índice de especie (SPECIES): null si la especie no es criatura de la 8e. */
export const CRIATURA: readonly (CriaturaDef | null)[] = Array.from({ length: NUM_SPECIES }, (_, sp) => DEFS.find((d) => d.sp === sp) ?? null);

/** Materiales de criatura (tabla "Materiales de criatura"; C5 los suma al final de MATERIALES de content/formas.ts). */
export const MATERIALES_CRIATURA: readonly MaterialCriatura[] = [
  { id: "seda_velo", nombre: "seda de velo", sp: SP_VELATRIZ, uso: "no se pudre: cuerda, red y tela fina", era: 0, conNombre: false },
  { id: "cera_tambor", nombre: "cera de tambor", sp: SP_TAMBORILERO, uso: "sella vasijas: la comida dura el doble; velas sin humo", era: 1, conNombre: false },
  { id: "quitina", nombre: "quitina", sp: SP_TAMBORILERO, uso: "placas duras que protegen", era: 1, conNombre: false },
  { id: "cuerno_capas", nombre: "cuerno en capas", sp: SP_RISCON, uso: "se parte en láminas: hojas de raspar y peines", era: 0, conNombre: false },
  { id: "cuerno_arco", nombre: "cuerno en arco", sp: SP_BRAMADOR, uso: "mangos y arcos", era: 0, conNombre: false },
  { id: "cuerno_raiz", nombre: "cuerno de raíz", sp: SP_CORNAMUSGO, uso: "mangos", era: 0, conNombre: false },
  { id: "piel_blanca", nombre: "piel blanca", sp: SP_ESCARCHON, uso: "el mejor abrigo de invierno", era: 0, conNombre: false },
  { id: "escama_placa", nombre: "escama en placa", sp: SP_BOCALODO, uso: "armadura", era: 1, conNombre: false },
  { id: "hiel", nombre: "hiel de bocalodo", sp: SP_BOCALODO, uso: "acelera el curtido de la tina", era: 1, conNombre: false },
  { id: "gastrolito", nombre: "gastrolito", sp: SP_RUMIAPIEDRA, uso: "cuentas y pesas del telar", era: 1, conNombre: false, esencia: { de: "piedra", n: 1 } },
  { id: "hueso_suena", nombre: "hueso que suena", sp: SP_OYELEJOS, uso: "la campana de hueso: suena cuando algo grande se acerca", era: 2, conNombre: false, esencia: { de: "profundidad", n: 1 } },
  { id: "escama_no_arde", nombre: "escama que no arde", sp: SP_ASCUANA, uso: "crisol que no se raja y guante de fragua", era: 2, conNombre: false, esencia: { de: "fuego", n: 1 } },
  { id: "musgo_vivo", nombre: "musgo vivo", sp: SP_CORNAMUSGO, uso: "cama de hongos nueva para los huertos de abajo", era: 0, conNombre: false },
  { id: "pluma", nombre: "pluma de zahorillo", sp: SP_ZAHORILLO, uso: "adorno y emplumado de flechas", era: 2, conNombre: false },
  { id: "cuerno_espiral", nombre: "cuerno espiral", sp: SP_ALBADON, uso: "siempre pieza con nombre", era: 0, conNombre: true, esencia: { de: "cielo", n: 2 } },
  { id: "crin_blanca", nombre: "crin blanca", sp: SP_ALBADON, uso: "siempre pieza con nombre", era: 0, conNombre: true, esencia: { de: "cielo", n: 1 } },
  { id: "restos_grande", nombre: "restos de una Grande", sp: -1, uso: "hueso colosal, diente, pinza, piel, escama o hiel: piezas con nombre", era: 0, conNombre: true },
];
