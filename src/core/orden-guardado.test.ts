/**
 * CIE6-12: las tablas que se guardan por índice (o por número) no cambian de orden. Una partida guardada lleva el
 * índice del pensamiento, del trabajo, de la mano, del tipo de hecho o del saber; si alguien inserta, quita o mueve uno,
 * las partidas viejas cargan con todo corrido. Agregar al final está bien: estas listas son el comienzo fijo de cada
 * tabla y se alargan cuando algo se agrega (al final).
 */
import { describe, it, expect } from "vitest";
import * as W from "./systems/worktypes";
import { THOUGHTS } from "./people/data";
import { DESCUBRIMIENTOS } from "../content/saber";
import { HAND_NAMES, Hand } from "../art/dwarf";
import { HechoTipo } from "./cronica/api";

const ORDEN = "el orden se guarda: agrega al final, no insertes, quites ni muevas";

const THOUGHTS_FIJOS = [
  "comio_bien", "comio_favorita", "sin_comida", "comio_mal", "durmio_en_el_suelo", "durmio_bien", "termino_trabajo",
  "excavo", "excavo_mineral", "material_favorito", "subio_nivel", "domino_oficio", "creo_algo", "reclutado",
  "vio_cadaver", "murio_colono", "murio_amigo", "murio_familiar", "murio_pareja", "murio_rival", "charla_agradable",
  "charla_amigo", "discusion", "insultado", "pareja_nueva", "rezo", "miedo_oscuridad", "miedo_agua", "miedo_cielo",
  "miedo_cadaver", "miedo_soledad", "desahogo", "obra_terminada", "presencio_rabieta", "meta_cumplida",
  "lugar_hermoso", "lugar_feo", "sepultura", "espera_hijo", "nacio_hijo", "nacio_nieto", "nacio_en_colonia",
  "murio_hijo", "murio_anciano", "enseno", "se_hizo_adulto", "comio_cocinado", "paso_frio", "calor_hoguera",
  "cazo_presa", "ataque_fiera", "vio_incendio", "sed", "durmio_en_corro", "le_dieron_rincon", "le_negaron_rincon",
  "durmio_en_su_jergon", "despedida_rito", "durmio_en_comun", "durmio_lejos", "pidio_sala_nadie",
  "le_dieron_lo_pedido",
];

const SABERES_FIJOS = [
  "fuego", "recoleccion", "piedra_tallada", "caza", "huerto", "asar", "relato", "surco", "acequia", "ahumado",
  "corral", "barro", "piedra_pulida", "trenzado", "brasa_dormida", "horno", "galeria", "despensa", "hierba_herida",
  "narria", "punta_endurecida", "muescas", "rito", "consejo", "cuenta_lunas", "hongo_luz", "arpon",
];

const MANOS_FIJAS = [
  "", "a_mano", "pico_lasca", "pico_pulido", "lanza", "lanza_endurecida", "lanza_palo", "arpon", "arpon_cuerda",
  "espeton", "percutor", "cesto", "haz", "palo_cavar", "cargar", "cargar_presa", "soplar", "azada", "hoz", "barro",
];

const TRABAJOS_FIJOS: Record<string, number> = {
  JOB_BURY: 16,
  JOB_FORAGE: 17,
  JOB_HUNT: 18,
  JOB_COOK: 19,
  JOB_CARVE: 20,
  JOB_FUEL: 21,
  JOB_FISH: 22,
  JOB_JERGON: 23,
  JOB_NICHO: 24,
  JOB_TALLADO: 25,
  JOB_SEMBRAR: 26,
  JOB_COSECHAR: 27,
  JOB_ESCARDAR: 28,
  JOB_CAMA: 29,
  JOB_REGAR: 30,
  JOB_NASA: 40,
  JOB_POZO: 41,
  JOB_ACEQUIA: 42,
  JOB_TAPAR: 43,
  JOB_COCER: 44,
  JOB_EXPLORAR: 63,
  JOB_ATENDER: 70,
  JOB_LLEVAR: 71,
  JOB_ARMAR_CURA: 72,
  JOB_APAGAR: 88,
  JOB_BARRER: 165,
  JOB_ORDENAR: 166,
  JOB_ASENTAR: 175,
  JOB_REPASAR: 176,
  JOB_MULLIR: 177,
  JOB_AFILAR: 178,
};

/** La lista actual empieza con la fija, en el mismo orden. Devuelve el primer índice distinto (-1 si calza). */
function primeraDistinta(actual: readonly string[], fija: readonly string[]): number {
  for (let i = 0; i < fija.length; i++) if (actual[i] !== fija[i]) return i;
  return -1;
}

describe("orden de las tablas guardadas por índice (CIE6-12)", () => {
  it("THOUGHTS", () => {
    const i = primeraDistinta(THOUGHTS.map((t) => t.id), THOUGHTS_FIJOS);
    expect(i, `${ORDEN} (THOUGHTS[${i}] debería ser "${THOUGHTS_FIJOS[i]}")`).toBe(-1);
  });

  it("DESCUBRIMIENTOS", () => {
    const i = primeraDistinta(DESCUBRIMIENTOS.map((d) => d.id), SABERES_FIJOS);
    expect(i, `${ORDEN} (DESCUBRIMIENTOS[${i}] debería ser "${SABERES_FIJOS[i]}")`).toBe(-1);
  });

  it("Hand y HAND_NAMES", () => {
    const i = primeraDistinta(HAND_NAMES, MANOS_FIJAS);
    expect(i, `${ORDEN} (HAND_NAMES[${i}] debería ser "${MANOS_FIJAS[i]}")`).toBe(-1);
    expect([Hand.None, Hand.Bare, Hand.Carry, Hand.Blow, Hand.Hoe, Hand.Sickle, Hand.Clay], ORDEN).toEqual([0, 1, 14, 16, 17, 18, 19]);
  });

  it("JOB_*: cada trabajo conserva su número y no hay dos iguales", () => {
    const actual = Object.fromEntries(Object.entries(W).filter(([k, v]) => k.startsWith("JOB_") && typeof v === "number"));
    for (const [k, v] of Object.entries(TRABAJOS_FIJOS)) expect(actual[k], `${ORDEN} (${k})`).toBe(v);
    const nums = Object.values(actual) as number[];
    expect(new Set(nums).size, "dos trabajos con el mismo número").toBe(nums.length);
  });

  it("HechoTipo", () => {
    const fijos: [number, number][] = [
      [HechoTipo.Fundacion, 0], [HechoTipo.Nacimiento, 1], [HechoTipo.Muerte, 2], [HechoTipo.Llegada, 3],
      [HechoTipo.Partida, 4], [HechoTipo.Pareja, 5], [HechoTipo.Descubrimiento, 6], [HechoTipo.SaberPerdido, 7],
      [HechoTipo.Era, 8], [HechoTipo.Crisis, 9], [HechoTipo.Carta, 10], [HechoTipo.Encargo, 11], [HechoTipo.Hito, 12],
      [HechoTipo.Obra, 13], [HechoTipo.Espiritu, 14], [HechoTipo.Ataque, 15], [HechoTipo.Hambre, 16],
      [HechoTipo.Lugar, 17], [HechoTipo.Otro, 18],
    ];
    for (const [v, n] of fijos) expect(v, ORDEN).toBe(n);
  });
});
