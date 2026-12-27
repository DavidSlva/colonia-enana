/**
 * Vista 3D, modelos: el inventario de lo que el juego dibuja en 2D y su modelo 3D (la tabla de la ficha "Vista 3D:
 * modelos" de docs/diseno.md sale de aquí). Cada entrada es una MUESTRA: pone en una escena de mentira lo que haría
 * aparecer esa cosa en la foto (una capa de `Snapshot`, un colono, una casilla del mapa) y dice qué modelo la dibuja.
 * Lo usan la galería (`tres.html?galeria=1`, una fila por grupo con su nombre) y las pruebas (cada entrada tiene que
 * emitir algo, con partes válidas). Sin three.
 */
import type { AnimalVista, ColonoVista, Detalle, FotoModelos, Mapa3 } from "./api";
import type { Snapshot, TresFoto } from "../../core/protocol";
import {
  FLAG_CHILD, FLAG_ELDER, FLAG_DRAFTED, FLAG_BED, FLAG_VENDA, FLAG_ABRIGO, FLAG_ODRE, GEAR_CHISPA, FLAG_APRENDIZ, FLAG_JUGUETE,
  FLAG_HILA, FLAG_AZUELA, FLAG_CURTE, FLAG_ABARCAS, FLAG_TELA, HEARTH_LIT, HEARTH_DOZING, HEARTH_VELA, HEARTH_R_SHIFT,
  FA_YOUNG, FA_DANGEROUS, FA_MARKED, MANO_ARMA, gearArma, LOOK_STAGE, LOOK_CROP, LOOK_PEST, LOOK_PSTAGE, LOOK_BED, LOOK_WEED, LOOK_SOWN, LOOK_CENTER,
} from "../../core/protocol";
import { Tile, Mark } from "../../core/map";
import { HAND_NAMES } from "../../art/dwarf";
import { SPECIES, NUM_SPECIES_BASE, NUM_SPECIES } from "../../core/systems/fauna";
import { ESPECIES_3D } from "./fauna";
import { FA_CRIADO, TRES_LOSA, TRES_MARCO } from "../../core/protocol";
import {
  CUI_ARRODILLA, CUI_CARGA, CUI_ACOSTADO, CUI_CARGADO, CUI_MANO_SHIFT, CUI_MANO_CUENCO, CUI_MANO_HILO, CUI_MANO_VARAS,
  CUI_VENDA_CABEZA, CUI_VENDA_BRAZO, CUI_VENDA_PIERNA, CUI_TABLILLA_BRAZO, CUI_TABLILLA_PIERNA, CUI_CABESTRILLO, CUI_FIEBRE, CUI_EN_CAMA,
} from "../../core/protocol";
import { RASTROS, CUERPOS, PIELES, ARMAS, TAMANOS, TAMANO_LADO, type GrandeVista } from "../../core/criaturas/api";
import { TRO_CUERNO, TRO_CRIN, TRO_GRANDE, TRO_CUERPO_SHIFT, TRO_PIEL_SHIFT, TRO_ARMA_SHIFT, TRO_TAMANO_SHIFT, TRO_HERIDA_SHIFT } from "../../core/protocol";

/** Escena de mentira: el mapa (un nivel) y las capas de la foto, para armar un `FotoModelos`. */
export class Escena {
  readonly w: number;
  readonly h: number;
  readonly mapa: Mapa3;
  capas: Record<string, number[]> = {};
  colonos: ColonoVista[] = [];
  animales: AnimalVista[] = [];
  hogueras: number[] = [];
  visitors: NonNullable<NonNullable<Snapshot["slow"]>["visitors"]> = [];
  piedra: { x: number; y: number; estado: number } | null = null;
  waterState: Uint8Array;
  estilo = 2;
  /** Z2: las zonas del jugador (`Snapshot.zonas`). */
  zonas: import("../../core/zonas/api").ZonasView | undefined = undefined;
  /** Fase 9f: el enviado, las prendas y el choque (`Snapshot.guerra3d`). */
  guerra3d: import("../../core/protocol").GuerraTres | undefined = undefined;
  /** 8e (C6): rastros, nidos y velos (de a su STRIDE) y Grandes, para `Snapshot.criaturas`. */
  cria: { rastros: number[]; nidos: number[]; velos: number[]; grandes: import("../../core/criaturas/api").GrandeVista[] } | null = null;
  /** Enfermería E5: camas de curar y cuidado por colono (`Snapshot.enfermeria3d`). */
  enf3: import("../../core/protocol").EnfermeriaTres | undefined = undefined;
  /** La guerra, parte 8 (vista): la era de cada lado y lo que pelea cada uno (`Snapshot.batalla`: `er`, `kit`). */
  bat: { er: [number, number]; kit: number[] } | undefined = undefined;
  /** 8e (C5c): de a dos, agente y bits PC_* (`Snapshot.piezasCriatura3d`). */
  pc3: number[] = [];
  /** 8e (C5e): de a cuatro, x, y, forma (TRO_*) y raspaduras (`Snapshot.trofeos3d`). */
  tro3: number[] = [];
  /** 8e (C2, vista de la crianza): corrales, velario, criados y domas (`Snapshot.criaturas.crianzaMapa`). */
  crianza: import("../../core/criaturas/api").CrianzaMapa | undefined = undefined;
  /** Fase 10i: lo de las eras (`Snapshot.edades`; casillas i = y·w + x del nivel 0). Va siempre (`{}` sin nada). */
  ed: { maquinas: number[]; trazos: number[]; vehiculos: number[]; caminos: number[]; mercado: number[]; archivo: number[]; poses: number[] } | null = null;
  /** Fase 11j: lo de las eras 7 a 9 (`Snapshot.industria`, campos de `IndustriaPantalla`; casillas i = y·w + x del nivel 0). Va siempre. */
  ind: Record<string, number[]> = {};
  /** 11j: la lente de la ciudad abierta (tiñe los barrios por su uso). */
  lente = 0;
  inds(k: string): number[] {
    return (this.ind[k] ??= []);
  }
  eds(): NonNullable<Escena["ed"]> {
    return (this.ed ??= { maquinas: [], trazos: [], vehiculos: [], caminos: [], mercado: [], archivo: [], poses: [] });
  }
  /** "Magia y dioses" (MD5): lo que va en `tres.dioses` y `tres.magia` (de a su paso; casillas i = y·w + x del nivel 0). */
  arcano: { altares: number[]; luces: number[]; avatar: number[]; marcas: number[]; lugares: number[]; lanzadores: number[]; desbordes: number[]; reliquias: number[]; malditos: number[]; ollas: number[]; ojos: number[]; callados: number[] } | null = null;
  arcanos(): NonNullable<Escena["arcano"]> {
    return (this.arcano ??= { altares: [], luces: [], avatar: [], marcas: [], lugares: [], lanzadores: [], desbordes: [], reliquias: [], malditos: [], ollas: [], ojos: [], callados: [] });
  }
  criar(): NonNullable<Escena["cria"]> {
    return (this.cria ??= { rastros: [], nidos: [], velos: [], grandes: [] });
  }
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    const n = w * h * 2;
    this.mapa = { w, h, d: 2, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n) };
    this.mapa.tiles.fill(Tile.Rock, w * h); // nivel 1 macizo: el piso del nivel 0
    this.waterState = new Uint8Array(w * h);
  }
  push(capa: string, ...v: number[]): void {
    (this.capas[capa] ??= []).push(...v);
  }
  casilla(x: number, y: number, tile: number, mat = 0, mark = 0): void {
    const i = y * this.w + x;
    this.mapa.tiles[i] = tile;
    this.mapa.mats[i] = mat;
    this.mapa.marks[i] = mark;
  }
  /** Muros de verdad (parte 1): un muro levantado por la colonia en el nivel 0 (`Mapa3.muro`, estilo 0). */
  muro(x: number, y: number, mat = 7, estilo = 0): void {
    this.casilla(x, y, Tile.Rock, mat);
    (this.mapa.muro ??= new Uint8Array(this.mapa.tiles.length))[y * this.w + x] = 1 + estilo;
  }
  /** Muros, parte 3: un suelo de losas de `mat` dibujado con la era `era` (`Mapa3.muro` = TRES_LOSA + era). */
  losaMalla(x: number, y: number, mat = 4, era = 0): void {
    this.casilla(x, y, Tile.Open, mat);
    (this.mapa.muro ??= new Uint8Array(this.mapa.tiles.length))[y * this.w + x] = TRES_LOSA + era;
  }
  colono(x: number, y: number, o: Partial<ColonoVista>): void {
    this.colonos.push({ id: this.colonos.length, person: 7 + this.colonos.length * 13, x, y, z: 0, yaw: 0.5, act: 0, flags: 0, gear: 0, mood: 0, hunger: 0, ...o });
  }
  /** La foto de modelos de esta escena en el instante `ahora` (ms). */
  foto(ahora: number, detalle: Detalle): FotoModelos {
    const c = this.capas;
    const I16 = (k: string) => (c[k] ? Int16Array.from(c[k]) : undefined);
    const hearths = Int16Array.from(this.hogueras);
    const snap = {
      type: "snapshot", tick: 1000, w: this.w, h: this.h, d: 2, z: 0, tiles: this.mapa.tiles.subarray(0, this.w * this.h), marks: this.mapa.marks.subarray(0, this.w * this.h),
      agents: new Int16Array(0), estilo: this.estilo, hearths,
      vista: I16("vista"), oficios: I16("oficios"), aguaObj: I16("aguaObj"), pulidas: I16("pulidas"), sociedad: I16("sociedad"), plano: I16("plano"),
      obras: I16("obras"), noObras: I16("noObras"), rarezas: I16("rarezas"), defensa: I16("defensa"), plots: c.plots ? Int32Array.from(c.plots) : undefined,
      semillero: c.semillero ? Int32Array.from(c.semillero) : undefined, waterState: this.waterState,
      slow: { visitors: this.visitors, trato: this.piedra ? { piedra: this.piedra } : null },
      zonas: this.zonas,
      guerra3d: this.guerra3d,
      enfermeria3d: this.enf3,
      ...(this.bat ? { batalla: { id: 1, plan: 0, esperan: false, escuadras: [], er: this.bat.er, kit: this.bat.kit.slice() } } : {}),
      ...(this.pc3.length ? { piezasCriatura3d: Int32Array.from(this.pc3) } : {}),
      ...(this.tro3.length ? { trofeos3d: Int32Array.from(this.tro3) } : {}),
      industria: { ...Object.fromEntries(Object.entries(this.ind).filter(([, v]) => v.length).map(([k, v]) => [k, Int32Array.from(v)])), ...(this.lente ? { lente: 1 } : {}) },
      edades: this.ed ? Object.fromEntries(Object.entries(this.ed).filter(([, v]) => v.length).map(([k, v]) => [k, Int32Array.from(v)])) : {},
      criaturas: this.cria || this.crianza ? { bestiario: [], grandes: this.cria?.grandes ?? [], rastros: Int16Array.from(this.cria?.rastros ?? []), nidos: Int16Array.from(this.cria?.nidos ?? []), velos: Int16Array.from(this.cria?.velos ?? []), rumores: [], ...(this.crianza ? { crianzaMapa: this.crianza } : {}) } : undefined,
    } as unknown as Snapshot;
    const tres = { bloques: new Uint32Array(0), agents: new Int16Array(0), pendientes: 0, tiles: new Uint8Array(0), mats: new Uint8Array(0), marks: new Uint8Array(0), agentZ: new Uint8Array(0), fauna: [], hearths: [hearths], ms: 0 } as TresFoto;
    const ar = this.arcano, I32 = (a: number[]) => Int32Array.from(a);
    if (ar) {
      tres.dioses = { altares: I32(ar.altares), luces: I32(ar.luces), avatar: I32(ar.avatar), ...(ar.reliquias.length ? { reliquias: I32(ar.reliquias) } : {}), ...(ar.malditos.length ? { malditos: I32(ar.malditos) } : {}) } as TresFoto["dioses"];
      tres.magia = { marcas: I32(ar.marcas), lugares: I32(ar.lugares), lanzadores: I32(ar.lanzadores), ...(ar.desbordes.length ? { desbordes: I32(ar.desbordes) } : {}), ...(ar.ollas.length ? { ollas: I32(ar.ollas) } : {}), ...(ar.ojos.length ? { ojos: I32(ar.ojos) } : {}), ...(ar.callados.length ? { callados: I32(ar.callados) } : {}) } as TresFoto["magia"];
    }
    return { snap, tres, mapa: this.mapa, corte: 0, hasta: 0, colonos: this.colonos, animales: this.animales, ahora, noche: 0, detalle };
  }
}

export interface Muestra {
  grupo: string;
  /** Lo que se dibuja hoy en 2D (y dónde). */
  nombre: string;
  /** Lo que muestra esta muestra (estado). */
  estado: string;
  /** Modelo que la dibuja: la `clave` de un Modelo3D, o "pieza:<clave>" de una PiezaMalla. */
  modelo: string;
  /** De dónde sale en la foto (para la tabla). */
  fuente: string;
  /** Casillas que ocupa de ancho en la galería (por defecto 1: las Grandes ocupan su lado). */
  ancho?: number;
  poner(e: Escena, x: number, y: number): void;
}

const M: Muestra[] = [];
const add = (grupo: string, nombre: string, estado: string, modelo: string, fuente: string, poner: (e: Escena, x: number, y: number) => void) =>
  M.push({ grupo, nombre, estado, modelo, fuente, poner });

// ---------------------------------------------------------------- colonos
const COL = "Colonos";
const col = (estado: string, o: Partial<ColonoVista>, fuente = "agents") => add(COL, "Colono", estado, "colono", fuente, (e, x, y) => e.colono(x, y, o));
col("quieto", {});
col("andando", { act: 1 });
col("cavando (pico de lasca)", { act: 2, gear: 2 }, "A_ACT, A_GEAR");
col("comiendo (sentado)", { act: 3 });
col("durmiendo en su jergón", { act: 4, flags: FLAG_BED }, "A_ACT, FLAG_BED");
col("durmiendo en la piedra", { act: 4 });
col("muerto", { act: 5 });
col("niño con su vasijita", { flags: FLAG_CHILD | FLAG_JUGUETE }, "FLAG_CHILD, FLAG_JUGUETE");
col("anciano (canas, encorvado)", { flags: FLAG_ELDER }, "FLAG_ELDER");
col("reclutado (casco y escudo)", { flags: FLAG_DRAFTED, gear: 4 }, "FLAG_DRAFTED");
col("herido con venda", { flags: FLAG_VENDA }, "FLAG_VENDA");
col("abrigo de piel con el motivo", { flags: FLAG_ABRIGO }, "FLAG_ABRIGO, estilo");
col("abrigo de cuero y abarcas", { flags: FLAG_ABRIGO | FLAG_ABARCAS, act: 1 }, "FLAG_ABARCAS");
col("abrigo de tela", { flags: FLAG_ABRIGO | FLAG_TELA }, "FLAG_TELA");
col("delantal de curtir", { flags: FLAG_CURTE }, "FLAG_CURTE");
col("odre al cinto", { flags: FLAG_ODRE }, "FLAG_ODRE");
col("mano encendida (chispa)", { gear: GEAR_CHISPA | 0 }, "GEAR_CHISPA");
col("hilando con el huso", { flags: FLAG_HILA }, "FLAG_HILA");
col("con la azuela", { flags: FLAG_AZUELA }, "FLAG_AZUELA");
col("aprendiz que alcanza", { flags: FLAG_APRENDIZ }, "FLAG_APRENDIZ");
for (let h = 1; h < HAND_NAMES.length; h++) {
  const act = h === 14 || h === 15 ? 1 : h === 16 ? 0 : 2;
  col(`mano: ${HAND_NAMES[h].replace(/_/g, " ")}`, { act, gear: h }, `A_GEAR mano ${h}`);
}
col("pico de obsidiana gastado y atado", { act: 0, gear: 2 | (1 << 6) | (2 << 12) | (1 << 14) }, "A_GEAR tinte, tramo, atada");
col("pico pulido de maestro", { act: 0, gear: 3 | (6 << 6) | (2 << 10) }, "A_GEAR brillo");
add(COL, "Visitantes (comerciantes)", "acampados con su tienda", "colono", "slow.visitors", (e, x, y) =>
  e.visitors.push({ clan: 1, name: "", kind: "comerciantes", card: -1, tent: [x, y], people: [x + 1, y] }));

// ---------------------------------------------------------------- fauna
SPECIES.forEach((s, sp) => {
  if (sp >= NUM_SPECIES_BASE) return; // 8e: las criaturas fantásticas van en su grupo (abajo)
  add("Fauna", s.name, s.dangerous ? "fiera (ojos rojos)" : "", "fauna", "fauna / tres.fauna", (e, x, y) => e.animales.push({ id: sp, sp, x, y, z: 0, yaw: 0.6, flags: s.dangerous ? FA_DANGEROUS : 0 }));
});
add("Fauna", "corzuelo", "cría", "fauna", "FA_YOUNG", (e, x, y) => e.animales.push({ id: 50, sp: 0, x, y, z: 0, yaw: 0.6, flags: FA_YOUNG }));
add("Fauna", "hozador", "marcado para cazar", "fauna", "FA_MARKED", (e, x, y) => e.animales.push({ id: 51, sp: 1, x, y, z: 0, yaw: 0.6, flags: FA_MARKED }));

// ---------------------------------------------------------------- fuego
const FU = "Fuego";
add(FU, "Hoguera", "encendida (llama, luz, humo)", "hoguera", "hearths HEARTH_LIT", (e, x, y) => { e.casilla(x, y, Tile.Hearth); e.hogueras.push(x, y, HEARTH_LIT | (5 << HEARTH_R_SHIFT)); });
add(FU, "Hoguera", "brasa dormida", "hoguera", "HEARTH_DOZING", (e, x, y) => { e.casilla(x, y, Tile.Hearth); e.hogueras.push(x, y, HEARTH_LIT | HEARTH_DOZING); });
add(FU, "Hoguera", "luz toda la noche", "hoguera", "HEARTH_VELA", (e, x, y) => { e.casilla(x, y, Tile.Hearth); e.hogueras.push(x, y, HEARTH_LIT | HEARTH_VELA | (6 << HEARTH_R_SHIFT)); });
add(FU, "Hoguera", "apagada (ceniza)", "hoguera", "hearths 0", (e, x, y) => { e.casilla(x, y, Tile.Hearth); e.hogueras.push(x, y, 0); });
add(FU, "Humo", "de la hoguera (partículas)", "humo", "hearths", (e, x, y) => e.hogueras.push(x, y, HEARTH_LIT | (4 << HEARTH_R_SHIFT)));
add(FU, "Aro de la hoguera", "piedras fundidas en el terreno", "pieza:aro-hoguera", "Tile.Hearth", (e, x, y) => e.casilla(x, y, Tile.Hearth));

// ---------------------------------------------------------------- objetos de vista.ts
const OB = "Objetos (vista.ts)";
const obj = (nombre: string, estado: string, tipo: number, n: number) => add(OB, nombre, estado, "objetos", `vista tipo ${tipo}`, (e, x, y) => e.push("vista", tipo, x, y, n));
obj("Tabla de muescas", "7 días contados", 1, 7);
obj("Ahumadero", "humeando", 2, 1);
obj("Vasijas", "3", 3, 3);
obj("Vasijas", "1, de maestro", 3, 1 | 0x2000);
obj("Horno", "con fuego", 4, 1);
obj("Horno", "frío", 4, 0);
obj("Estantes de la despensa", "", 5, 0);
obj("Círculo de los mayores", "", 6, 0);
obj("Piedra de rito", "minero", 7, 0);
obj("Piedra de rito", "lanza", 7, 5);
obj("Fosa de cocción", "cociendo", 8, 1);
obj("Fosa de cocción", "fría", 8, 0);
obj("Repisa de herramientas", "2 de 4", 9, 2);
obj("Repisa de herramientas", "llena", 9, 4);
obj("Tiestos", "5", 10, 5);
obj("Banco de piedra pulida", "fino", 11, 3);
obj("Lascas", "6", 12, 6);
obj("Tina de curtir", "con 2 pieles (olor)", 13, 2);
obj("Telar de pesas", "tejiendo", 14, 1);
obj("Mueble: mesa", "buena", 15, 11 * 8 + 2);
obj("Mueble: arcón", "fino", 15, 12 * 8 + 3);
obj("Mueble: estante", "común", 15, 13 * 8 + 1);
obj("Sala: mesa de piedra", "buena", 46, 11 * 8 + 2);
obj("Sala: banco de piedra", "común", 46, 25 * 8 + 1);
obj("Sala: lámpara de piedra", "fina", 46, 26 * 8 + 3);
obj("Sala: arcón de piedra", "bueno", 46, 12 * 8 + 2);
obj("Sala: tajo de piedra del taller", "común", 46, 27 * 8 + 1);
obj("Sala: anaquel de piedra de la despensa", "fino", 46, 28 * 8 + 3);
// Salas equipadas, parte 3: lo de madera (tinte 7) y la lámpara de barro cocido (tinte 8).
obj("Sala: mesa de madera", "buena", 46, 7 * 256 + 11 * 8 + 2);
obj("Sala: banco de madera", "común", 46, 7 * 256 + 25 * 8 + 1);
obj("Sala: arcón de madera", "bueno", 46, 7 * 256 + 12 * 8 + 2);
obj("Sala: anaquel de madera", "común", 46, 7 * 256 + 28 * 8 + 1);
obj("Sala: lámpara de barro cocido", "buena", 46, 8 * 256 + 26 * 8 + 2);
// Salas, parte 5 ("Del Bronce en adelante"): n = escalones que el material no dice × 4096 + tinte × 256 + forma × 8 + grado.
obj("Sala: mesa de madera torneada", "buena", 46, 4096 + 7 * 256 + 11 * 8 + 2);
obj("Sala: banco de madera torneada", "común", 46, 4096 + 7 * 256 + 25 * 8 + 1);
obj("Sala: arcón con herrajes de hierro", "bueno", 46, 4096 + 7 * 256 + 12 * 8 + 2);
obj("Sala: lámpara de bronce", "fina", 46, 10 * 256 + 26 * 8 + 3);
obj("Sala: lámpara blanca", "buena", 46, 12 * 256 + 26 * 8 + 2);
obj("Sala: tajo con piezas de bronce", "común", 46, 10 * 256 + 27 * 8 + 1);
obj("Sala: tajo con piezas de hierro", "bueno", 46, 13 * 256 + 27 * 8 + 2);
obj("Sala: vasija vidriada de la despensa", "buena", 46, 4096 + 8 * 256 + 7 * 8 + 2);
obj("Sala: vasija de vidrio de la despensa", "fina", 46, 2 * 4096 + 8 * 256 + 7 * 8 + 3);
obj("Nicho con pieza de prueba", "vasija", 16, 7);
obj("Montón de leña", "lleno", 19, 27);
obj("Montón de leña", "casi vacío", 19, 4);
obj("Montón de leña", "vacío", 19, 0);
obj("Tumba sin piedra", "montículo de tierra", 20, 0);
obj("Tumba cavada", "losa del cementerio cavado (CAVA-03)", 20, 1);
add(OB, "Manta doblada sobre la cama", "", "objetos", "oficios 17", (e, x, y) => e.push("oficios", x, y, 17));
add(OB, "Tablas secándose", "", "objetos", "oficios 18", (e, x, y) => e.push("oficios", x, y, 18));
add(OB, "Humo del ahumadero, horno, fosa y tina", "partículas", "humo", "vista n > 0", (e, x, y) => e.push("vista", 13, x, y, 1));

// ---------------------------------------------------------------- obras solas
const OS = "Obras solas";
const obra = (nombre: string, estado: string, forma: number, st: number) => add(OS, nombre, estado, "obras", `obras forma ${forma}`, (e, x, y) => e.push("obras", x, y, forma, st));
obra("Jergón del corro", "hecho", 1, 2);
obra("Jergón de rincón", "hecho", 2, 2);
obra("Jergón chico", "hecho", 3, 2);
obra("Jergón enrollado", "aquí dormía", 1 | 4, 2);
obra("Jergón sobre su cama de madera", "hecho (salas, parte 3)", 1 | 16, 2);
obra("Jergón sobre su cama torneada", "hecho (salas, parte 5)", 1 | 16 | 32, 2);
obra("Cama de la casa con su piel de abrigo", "hecho (muros, parte 6)", 1 | 64, 2);
obra("Cama de madera de la casa con su piel", "hecho (muros, parte 6)", 1 | 16 | 64, 2);
obra("Jergón", "fantasma (pedido)", 1, 0);
obra("Jergón", "en obra", 1, 1);
obra("Hueco por cavar", "fantasma", 0, 0);
obra("Rincón de tallado", "hecho", 8, 2);
obra("Rincón de tallado", "fantasma", 8, 0);
obra("Hoguera propuesta", "fantasma", 9, 0);
obra("Columna de la cava", "fantasma", 10, 0);
add(OS, "No aquí", "rayado ocre", "obras", "noObras", (e, x, y) => e.push("noObras", x, y));

// ---------------------------------------------------------------- agua y aire
const AG = "Agua y aire";
const ag = (nombre: string, estado: string, tipo: number, st: number) => add(AG, nombre, estado, "agua", `aguaObj tipo ${tipo}`, (e, x, y) => e.push("aguaObj", tipo, x, y, st));
ag("Puesto de pesca", "", 1, 0);
ag("Puesto de pesca", "fantasma (lo eligieron: mañana pescan)", 1, 1);
ag("Puesto de pesca", "la orilla descansa", 1, 2);
ag("Nasa", "con peces", 2, 2);
ag("Nasa", "en obra", 2, 0);
ag("Pozo", "con agua y pozal", 3, 1 | (1 << 4));
ag("Pozo", "sin pozal", 3, 1 | (2 << 4));
ag("Pozo", "seco", 3, 2);
ag("Pozo", "en obra", 3, 0);
ag("Acequia", "con agua (viene del oeste)", 4, 1 | (1 << 3));
ag("Acequia", "seca", 4, 2 | (3 << 3));
ag("Acequia", "en obra", 4, 0);
ag("Detrás hay agua", "gota", 5, 0);
ag("Vega avisada", "crecida", 6, 0);
ag("Limo", "", 7, 0);
ag("Grieta", "filtra", 8, 0);
ag("Grieta", "tapada", 8, 1);
ag("Chimenea", "tirando", 9, 2);
ag("Cisterna", "llena", 10, 3);
ag("Cisterna", "a medias", 10, 2);
ag("Velo de humo del cuarto", "denso", 11, 3);
add(AG, "Pluma de humo", "con viento", "humo", "aguaObj tipo 12", (e, x, y) => e.push("aguaObj", 12, x, y, 2 | (2 << 2)));
ag("Caída de acequia", "con agua", 13, 1);
ag("Sumidero", "tragando", 14, 1);
add(AG, "Cuenca", "baja (orilla mojada)", "agua", "waterState 2", (e, x, y) => { e.casilla(x, y, Tile.Water); e.waterState[y * e.w + x] = 2; });
add(AG, "Cuenca", "seca (barro)", "agua", "waterState 3", (e, x, y) => { e.casilla(x, y, Tile.Water); e.waterState[y * e.w + x] = 3; });

// ---------------------------------------------------------------- huertos
const HU = "Huertos";
const look = (o: { stage?: number; crop?: number; pest?: number; pstage?: number; bed?: number; weed?: number; center?: boolean }) =>
  ((o.stage ?? 0) << LOOK_STAGE) | ((o.crop ?? 0) << LOOK_CROP) | ((o.pest ?? 0) << LOOK_PEST) | ((o.pstage ?? 0) << LOOK_PSTAGE) |
  ((o.bed ?? 0) << LOOK_BED) | ((o.weed ?? 0) << LOOK_WEED) | ((o.stage ? 1 : 0) << LOOK_SOWN) | ((o.center ? 1 : 0) << LOOK_CENTER);
const ban = (estado: string, o: Parameters<typeof look>[0], pct = 100, lack = 0) =>
  add(HU, "Bancal", estado, "huertos", "plots", (e, x, y) => { e.casilla(x, y, Tile.Farm); e.push("plots", x, y, look(o), pct, lack); });
const CULT = ["bollo de cueva", "barba de roca", "oreja de charca", "luz fría"];
for (let crop = 0; crop < 4; crop++) ban(`${CULT[crop]} maduro`, { stage: 4, crop });
for (let s = 1; s <= 5; s++) ban(`bollo, etapa ${s}`, { stage: s });
ban("cama gastada", { stage: 3, bed: 1 });
ban("sin cama (barro)", { bed: 2 });
ban("con maleza", { stage: 3, weed: 2 });
ban("moho (señal)", { stage: 3, pest: 1, pstage: 1 });
ban("moho (brote)", { stage: 3, pest: 1, pstage: 2 });
ban("mosquilla (brote)", { stage: 3, pest: 2, pstage: 2 });
const FALTA = ["", "falta agua", "falta sol", "frío", "falta cama", "maleza", "moho", "muy hondo", "sin azada"];
for (let lack = 1; lack < FALTA.length; lack++) ban(`ícono: ${FALTA[lack]}`, { stage: 2, center: true }, 50, lack);
add(HU, "Semillero", "lleno", "huertos", "semillero", (e, x, y) => e.push("semillero", x, y, 2));
add(HU, "Marco del bancal", "fundido en el terreno", "pieza:bancal", "Tile.Farm", (e, x, y) => e.casilla(x, y, Tile.Farm));

// ---------------------------------------------------------------- construcción
const CO = "Construcción";
const marca = (nombre: string, mk: number, tile: number) => add(CO, "Marca", nombre, "construir", `marks ${mk}`, (e, x, y) => e.casilla(x, y, tile, 7, mk));
marca("picar", Mark.Dig, Tile.Rock);
marca("escalera", Mark.Stair, Tile.Rock);
marca("demoler", Mark.Quitar, Tile.Open);
marca("pulir", Mark.Pulir, Tile.Open);
marca("muro (fantasma)", Mark.Muro, Tile.Open);
marca("suelo de losas (fantasma)", Mark.Suelo, Tile.Open);
marca("grabar", Mark.Grabar, Tile.Open);
add(CO, "Acabado", "losa", "construir", "pulidas bit 2", (e, x, y) => e.push("pulidas", x, y, 2, 3));
add(CO, "Acabado", "suelo pulido", "construir", "pulidas bit 1", (e, x, y) => e.push("pulidas", x, y, 1, 0));
add(CO, "Acabado", "losa grabada", "construir", "pulidas bit 4", (e, x, y) => e.push("pulidas", x, y, 2 | 4, 5));
add(CO, "Acabado", "pared pulida y grabada", "construir", "pulidas en pared", (e, x, y) => { e.casilla(x, y, Tile.Rock, 7); e.push("pulidas", x, y, 1 | 4, 0); });
add(CO, "Acabado", "columna", "construir", "pulidas bit 8", (e, x, y) => { e.casilla(x, y, Tile.Rock, 7); e.push("pulidas", x, y, 8, 7); });
add(CO, "Acabado", "columna (fantasma)", "construir", "pulidas bit 16", (e, x, y) => e.push("pulidas", x, y, 16, 0));

// ---------------------------------------------------------------- sociedad, plano, rarezas, comercio
const SO = "Sociedad y comercio";
add(SO, "Piedra del habla", "respaldo alto", "senales", "sociedad 1", (e, x, y) => e.push("sociedad", 1, x, y, 2));
add(SO, "Piedra del habla", "se disputa la voz", "senales", "sociedad 1", (e, x, y) => e.push("sociedad", 1, x, y, 3));
add(SO, "Lugar del rito", "doctrina", "senales", "sociedad 2", (e, x, y) => e.push("sociedad", 2, x, y, 0));
add(SO, "Templo", "credo apartado", "senales", "sociedad 2", (e, x, y) => e.push("sociedad", 2, x, y, 3));
add(SO, "Lo disputado", "estaca con trapo", "senales", "sociedad 3", (e, x, y) => e.push("sociedad", 3, x, y, 0));
add(SO, "Turnos de la ronda", "hoy el 2.º", "senales", "sociedad 4", (e, x, y) => e.push("sociedad", 4, x, y, 1));
add(SO, "Piedra de las leyes", "4 leyes", "senales", "sociedad 5", (e, x, y) => e.push("sociedad", 5, x, y, 4));
add(SO, "Piedra de las leyes", "ley escrita", "senales", "sociedad 5", (e, x, y) => e.push("sociedad", 5, x, y, 3 | 8));
add(SO, "Piedra del trato", "levantada", "senales", "slow.trato.piedra", (e, x, y) => (e.piedra = { x, y, estado: 1 }));
add(SO, "Manta de los comerciantes", "con lo que traen", "senales", "visitors.manta", (e, x, y) =>
  e.visitors.push({ clan: 2, name: "", kind: "comerciantes", card: -1, tent: [x, y], people: [], manta: [x, y], goods: [0, 1, 2, 3, 4, 5], mudo: true }));
add(SO, "Fogata del depósito mudo", "solo humo", "humo", "visitors.mudo", (e, x, y) =>
  e.visitors.push({ clan: 3, name: "", kind: "viajeros", card: -1, tent: [x, y], people: [], mudo: true }));
add(SO, "Plano: zona", "dormitorios (5 × 5)", "senales", "plano", (e, x, y) => e.capas.plano = [x, y, 0, 3, 1, x, y, 2, 0]);
const RZ = ["", "aire dulce", "alguien perdido", "grietas en el huerto", "moho en lo guardado", "carne mala"];
for (let r = 1; r <= 5; r++) add(SO, "Suceso raro", RZ[r], "senales", `rarezas ${r}`, (e, x, y) => e.push("rarezas", x, y, r));

// ---------------------------------------------------------------- terreno y ruinas (piezas fundidas)
const TE = "Terreno y ruinas";
const pieza = (nombre: string, estado: string, clave: string, tile: number, mat: number) => add(TE, nombre, estado, `pieza:${clave}`, `Tile ${tile}, mat ${mat}`, (e, x, y) => e.casilla(x, y, tile, mat));
pieza("Árbol", "", "arbol", Tile.Soil, 33);
pieza("Matorral", "", "matorral", Tile.Soil, 34);
pieza("Bayas", "", "comestible", Tile.Fungus, 36);
pieza("Liquen", "", "comestible", Tile.Fungus, 37);
pieza("Cardo dulce", "", "comestible", Tile.Fungus, 38);
pieza("Hongo de ladera", "", "comestible", Tile.Fungus, 40);
pieza("Peñasco", "granito", "penasco", Tile.Rock, 7);
pieza("Escalera", "", "escalera", Tile.Stair, 7);
pieza("Ruina: muro de mampuesto", "mat 41", "mampuesto", Tile.Rock, 41);
// Muros de verdad (parte 1, 2026-12-26): lo que la colonia levanta arriba (`Mapa3.muro`), leído de su forma (muros.ts).
const MU = (estado: string, poner: (e: Escena, x: number, y: number) => void) => add(TE, "Muro levantado", estado, "pieza:muro", "muro", poner);
MU("recto de piedra seca (muralla)", (e, x, y) => { for (let k = -2; k <= 2; k++) e.muro(x + k, y); });
MU("esquina", (e, x, y) => { e.muro(x + 1, y); e.muro(x + 2, y); e.muro(x, y + 1); e.muro(x, y + 2); e.muro(x, y); });
MU("cruce", (e, x, y) => { for (let k = -1; k <= 1; k++) { e.muro(x + k, y); e.muro(x, y + k); } });
MU("punta con el paso de madera", (e, x, y) => { for (let k = -3; k <= 0; k++) e.muro(x + k, y); e.muro(x + 3, y); e.muro(x + 4, y); });
MU("casa de 5 × 5 (pared con la puerta en otro lado)", (e, x, y) => {
  for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x; xx <= x + 4; xx++) if ((xx === x || xx === x + 4 || yy === y - 2 || yy === y + 2) && !(xx === x + 2 && yy === y + 2)) e.muro(xx, yy, 4);
});
// Muros, parte 2: la casa entera con su puerta (Piedra Viva y Asentamiento) y su techo, que es un modelo aparte (techos.ts).
// `casaEntera(e, x0, y0, estilo, pu)`: el anillo de 5 × 5 desde (x0, y0) menos la puerta (pu: 0 norte, 1 sur).
const casaEntera = (e: Escena, x0: number, y0: number, est: number, pu = 1) => {
  for (let yy = y0; yy <= y0 + 4; yy++) for (let xx = x0; xx <= x0 + 4; xx++) if ((xx === x0 || xx === x0 + 4 || yy === y0 || yy === y0 + 4) && !(xx === x0 + 2 && yy === (pu ? y0 + 4 : y0))) e.muro(xx, yy, 4, est);
};
MU("casa de la Piedra Viva: puerta de piedras paradas y cuero", (e, x, y) => casaEntera(e, x - 1, y, 0, 0));
MU("casa del Asentamiento: barro sobre piedra y puerta de tablas", (e, x, y) => casaEntera(e, x - 1, y, 1, 0));
MU("casa del Asentamiento: ventana y poste de esquina", (e, x, y) => casaEntera(e, x, y - 2, 1));
add(TE, "Techo de la casa", "Piedra Viva: pasto a cuatro aguas", "techo", "muro (casa entera)", (e, x, y) => casaEntera(e, x - 3, y - 2, 0));
add(TE, "Techo de la casa", "Asentamiento: paja a dos aguas", "techo", "muro (casa entera, era 1)", (e, x, y) => casaEntera(e, x - 3, y - 2, 1));
MU("torre de 2 × 2 (su esquina)", (e, x, y) => { e.muro(x, y, 8); e.muro(x + 1, y, 8); e.muro(x, y + 1, 8); e.muro(x + 1, y + 1, 8); });
MU("monumento: piedra parada", (e, x, y) => e.muro(x, y, 4));
// Muros, parte 3 ("Pisos y caminos"): el suelo de losas en la malla, con el color de su piedra y el corte de su era.
const PI = (estado: string, poner: (e: Escena, x: number, y: number) => void) => add(TE, "Suelo de losas", estado, "pieza:losa", "muro (losa)", poner);
PI("Piedra Viva: lajas sueltas de caliza", (e, x, y) => { for (let k = -1; k <= 1; k++) e.losaMalla(x + k, y, 4, 0); });
PI("Asentamiento: losas de granito", (e, x, y) => { for (let k = -1; k <= 1; k++) e.losaMalla(x + k, y, 7, 1); });
PI("Bronce: losas de arenisca", (e, x, y) => { for (let k = -1; k <= 1; k++) e.losaMalla(x + k, y, 1, 2); });
PI("Hierro: adoquín de basalto con cordón", (e, x, y) => e.losaMalla(x, y, 8, 3));
PI("Hierro: camino de adoquín de mármol", (e, x, y) => { for (let k = -1; k <= 1; k++) e.losaMalla(x + k, y, 12, 3); });
// Muros, parte 4 ("Salas bajo tierra"): el marco de madera en la boca de una sala (bit TRES_MARCO en la casilla abierta,
// con roca a los dos lados). Las paredes de roca viva, pulida y levantada van en el mallador (bajo tierra, z > 0).
add(TE, "Marco de sala", "boca de una sala de la cava", "pieza:marco", "muro (TRES_MARCO)", (e, x, y) => {
  e.casilla(x - 1, y, Tile.Rock, 7);
  e.casilla(x + 1, y, Tile.Rock, 7);
  e.casilla(x, y, Tile.Open, 7);
  (e.mapa.muro ??= new Uint8Array(e.mapa.tiles.length))[y * e.w + x] = TRES_MARCO;
});
const RESTO = ["tiestos", "escoria", "pesas de telar", "tabla de muescas", "huesos", "tumba", "ceniza"];
RESTO.forEach((n, j) => pieza(`Ruina: ${n}`, `mat ${42 + j}`, "restos", Tile.Open, 42 + j));
pieza("Ruina: marcas de garras", "mat 49 (8e: la bestia que la hizo caer)", "restos", Tile.Open, 49);

// ---------------------------------------------------------------- defensa (fase 9, tramo 9b)
const DF = "Defensa (fase 9b)";
const dfs = (nombre: string, estado: string, ...r: number[]) => add(DF, nombre, estado, "defensa", `defensa tipo ${r[0]}`, (e, x, y) => e.push("defensa", r[0], x, y, ...r.slice(1)));
dfs("Puerta de la boca", "fantasma", 1, 0, 0, 100);
dfs("Puerta de la boca", "hecha, con la tranca", 1, 2, 1, 100);
dfs("Puerta de la boca", "golpeada (40 %)", 1, 2, 1, 40);
dfs("Barricada", "boca cerrada sin puerta", 1, 3, 1, 70);
dfs("Mojón del vigía", "de noche, con amenaza", 2, 2, 1, 1);
dfs("Mojón del vigía", "fantasma", 2, 0, 0, 0);
dfs("Zanja de puntas", "escondida", 3, 2, 0, 0);
dfs("Zanja de puntas", "recordada (estacas al aire)", 3, 2, 1, 0);
dfs("Humo en la boca", "ramas listas", 4, 2, 0, 0);
dfs("Techo suelto", "puntales", 5, 2, 0, 0);
dfs("Poste de golpes", "", 6, 2, 0, 0);
dfs("Estandarte", "", 7, 2, 0, 0);
dfs("Piedra de los caídos", "4 muescas", 8, 2, 4, 0);
dfs("Tienda enemiga", "la del jefe", 9, 2, 1, 0);
dfs("Tienda enemiga", "", 9, 1, 0, 0);
dfs("Fogata del campamento", "", 10, 1, 0, 0);
dfs("Enemigo", "con lanza", 11, 2, 0, (3 << 5) | (2 << 1));
dfs("Enemigo", "el jefe (cresta)", 11, 2, 1, 2 << 1);
dfs("Bestia", "", 11, 7, 0, (1 << 5) | (2 << 1) | 1);
dfs("Cautivo", "sentado con la soga", 15, 0, 2, 0);
const dfc = (nombre: string, estado: string, tipo: number, b: number, c: number) =>
  add(DF, nombre, estado, "defensa", `defensa tipo ${tipo} (por agente)`, (e, x, y) => { e.colono(x, y, {}); e.push("defensa", tipo, 0, 0, e.colonos.length - 1, b, c); });
dfc("Guardia", "escudo de madera", 12, 0, 0);
dfc("Guardia", "escudo de bronce y casco", 12, 2, 1);
dfc("Caído con herida de muerte", "manta roja y la marca", 13, 0, 0);

export const MUESTRAS: readonly Muestra[] = M;
/** Los grupos en orden (es una vista de M: incluye las muestras que se agregan más abajo, fase 9 en adelante). */
export const GRUPOS: readonly string[] = new Proxy([] as string[], {
  get: (_t, k) => {
    const g = [...new Set(M.map((m) => m.grupo))];
    const v = Reflect.get(g, k);
    return typeof v === "function" ? v.bind(g) : v;
  },
});

// ---------------------------------------------------------------- fase 9, tramo 9c: armas y armaduras
// Las armas en la mano (A_GEAR con MANO_ARMA de protocol.ts: tinte 6–9, rodela 10–11, casco 12–13, gastada 14) y el
// estante de armas (vista tipo 40, OBJ_ARMERO). Fichas W1, W2, W3 y W17 de "Fase 9" en docs/diseno.md.
{
  const AR = "Armas y armaduras";
  const g = (mano: number, tinte: number, rodela: number, casco: number, gastada = false) => gearArma(mano, tinte, rodela, casco, gastada);
  const armado = (nombre: string, estado: string, gear: number, act = 0) =>
    add(AR, nombre, estado, "colono", `A_GEAR mano ${gear & 63}`, (e, x, y) => e.colono(x, y, { act, gear, flags: FLAG_DRAFTED }));
  armado("Lanza de guerra", "con rodela de mimbre y casco de cuero", g(MANO_ARMA.lanzaGuerra, 3, 1, 2));
  armado("Lanza de guerra", "de obsidiana, gastada, caminando", g(MANO_ARMA.lanzaGuerra, 1, 2, 0, true), 1);
  armado("Maza", "con rodela de cuero y casco de piel", g(MANO_ARMA.maza, 3, 2, 1));
  armado("Honda", "con la bolsa de piedras", g(MANO_ARMA.honda, 7, 0, 1));
  armado("Rodela y casco", "sin arma", g(MANO_ARMA.soloArmadura, 0, 2, 2));
  armado("Hacha de guerra (bronce)", "era siguiente: muestra", g(MANO_ARMA.hacha, 10, 3, 3));
  armado("Hoja de filo duro (hierro)", "era siguiente: muestra", g(MANO_ARMA.hoja, 11, 3, 3));
  const est = (estado: string, n: number) => add(AR, "Estante de armas", estado, "armas", "vista tipo 40", (e, x, y) => e.push("vista", 40, x, y, n));
  est("vacío", 0);
  est("2 lanzas, 1 maza, 2 rodelas de cuero, 1 casco, honda", 2 | (1 << 2) | (2 << 4) | (1 << 6) | (1 << 8) | (2 << 9) | (2 << 11));
  est("lleno, rodelas de mimbre", 3 | (3 << 2) | (3 << 4) | (3 << 6) | (1 << 8) | (1 << 9) | (1 << 11));
}

// ---------------------------------------------------------------- la guerra, parte 8: lo de cada era en la batalla
// El arma por papel y era, el escudo, el casco, el peto y la radio del cabo (src/tres/kit-era.ts, de `Snapshot.batalla`).
{
  const GE = "La guerra de cada era";
  const ERAS = ["Piedra Viva", "Asentamiento", "Bronce", "Hierro", "Gremios", "Pólvora", "Vapor", "Rayo", "Estrellas Profundas"];
  const PAPEL = ["escudos", "lanzas", "tiro", "golpe", "zapadores"];
  /** Uno de los nuestros (papel, tiro, cabo) con la era dada. */
  const nuestro = (era: number, papel: number, ti: number, cabo = false) =>
    add(GE, `Nuestro, ${PAPEL[papel]}`, `${ERAS[era]}${cabo ? ", el cabo" : ""}`, "colono", "Snapshot.batalla.kit", (e, x, y) => {
      e.colono(x, y, { flags: FLAG_DRAFTED, gear: gearArma(MANO_ARMA.lanzaGuerra, 0, 1, 1, false) });
      e.bat ??= { er: [era, era], kit: [] };
      e.bat.kit.push(e.colonos.length - 1, 0, papel + (cabo ? 8 : 0), ti);
    });
  /** Uno de ellos sin cuerpo de enano (la figura de la capa de la defensa, ranura n). */
  const deEllos = (era: number, ti: number) =>
    add(GE, "De ellos (figura)", `${ERAS[era]}${ti === 2 ? ", tira" : ""}`, "defensa", "Snapshot.batalla.kit + defensa tipo 11", (e, x, y) => {
      const n = (e.capas.defensa?.length ?? 0) / 6 + 3;
      e.push("defensa", 11, x, y, 2, 0, (n << 5) | (3 << 1));
      e.bat ??= { er: [era, era], kit: [] };
      e.bat.kit.push(-1 - n, 1, 0, ti);
    });
  for (let era = 1; era <= 8; era++) {
    nuestro(era, 0, 0);
    nuestro(era, 1, 1);
    nuestro(era, 2, 2);
    if (era === 1 || era === 3 || era === 5) nuestro(era, 3, 0);
    deEllos(era, 0);
    if (era >= 4) deEllos(era, 2);
  }
  nuestro(7, 0, 0, true);
  nuestro(4, 4, 0);
}

// ---------------------------------------------------------------- Z2: zonas del jugador
// El poste de cada zona (capa cerrada) y el borde de piedras de "No pasar". Ficha E-V10 de "Enfermería y zonas".
{
  const ZG = "Zonas del jugador";
  let ver = 0;
  const zona = (nombre: string, k: import("../../core/zonas/api").ZonaK | import("../../core/zonas/api").Destino, cuarto = false) =>
    add(ZG, nombre, cuarto ? "destino de cuarto: poste en la boca" : "poste en la esquina", "zonas", `zonas ${k}`, (e, x, y) => {
      e.zonas = { version: ++ver, zonas: [{ id: 1, k, cuarto, z: 0, rects: [{ x0: x - 1, y0: y - 1, x1: x + 1, y1: y + 1 }], poste: y * e.w + x, deducido: "", falta: [] }] };
    });
  zona("Huerto", "huerto");
  zona("Aquí no", "noaqui");
  zona("No pasar (con su borde de piedras)", "nopasar");
  zona("Adentro", "adentro");
  zona("Cantera (la roca de la zona, teñida)", "cantera");
  zona("Cuarto para curar", "curar", true);
  zona("Cuarto para dormir", "dormir", true);
}

// ---------------------------------------------------------------- fase 9, tramo 9f: guerra (vista y secuelas)
// Secuelas (secuelas.ts, las comparte la enfermería), el enviado con su vara (W11), la prenda con la faja de su pueblo
// (W12) y las marcas del choque de un vistazo (guerra.ts: aro dorado, rombo rojo, punta de quien cae, tendidos).
{
  const SG = "Secuelas (9f, enfermería)";
  const sec = (estado: string, b: number, o: Partial<ColonoVista> = {}) =>
    add(SG, "Secuela", estado, "secuelas", "defensa tipo 14 (por agente)", (e, x, y) => { e.colono(x, y, o); e.push("defensa", 14, 0, 0, e.colonos.length - 1, b, 0); });
  sec("cojera (muleta)", 0);
  sec("cojera, andando con la muleta", 0, { act: 1 });
  sec("un ojo (parche)", 1);
  sec("la mano vendada", 2);
  sec("la cara (cicatriz)", 3);
  sec("pata de roble (E6)", 4, { act: 1 });
  sec("mano de bronce (E6)", 5);
  const GG = "Guerra (9f)";
  const g3 = (e: Escena) => (e.guerra3d ??= { enviados: [], prendas: [], choque: null });
  add(GG, "Enviado", "camina con la vara y sus cintas", "colono", "guerra3d.enviados", (e, x, y) => g3(e).enviados.push({ clan: 2, nombre: "los Rok", de: [x, y - 3], a: [x, y + 3], p: 0.5 }));
  add(GG, "Enviado", "espera en la piedra", "colono", "guerra3d.enviados", (e, x, y) => g3(e).enviados.push({ clan: 4, nombre: "los Tum", de: [x - 5, y], a: [x, y], p: 1 }));
  add(GG, "Prenda de paz", "recién llegada (ropa de su pueblo)", "colono", "guerra3d.prendas", (e, x, y) => { e.colono(x, y, {}); g3(e).prendas.push({ persona: e.colonos[e.colonos.length - 1].person, clan: 1, mezcla: 0 }); });
  add(GG, "Prenda de paz", "a los años (ya se parece)", "colono", "guerra3d.prendas", (e, x, y) => { e.colono(x, y, {}); g3(e).prendas.push({ persona: e.colonos[e.colonos.length - 1].person, clan: 1, mezcla: 0.8 }); });
  const choque = (e: Escena, x: number, y: number) => {
    const ch = (g3(e).choque ??= { clave: "m", donde: "campo", lance: 3, max: 8, ellos: { nombre: "los Rok", clan: 2, n: 0, bajas: 0, bestia: false }, aguante: [70, 40], nos: [], caidos: [], frente: [x, y, 0], golpes: [], causas: [], inicio: 0, bajasLance: 0 });
    return ch;
  };
  add(GG, "En el choque", "uno de los nuestros (aro dorado)", "guerra", "guerra3d.choque.nos", (e, x, y) => { e.colono(x, y, { flags: FLAG_DRAFTED }); choque(e, x, y).nos.push(e.colonos.length - 1); });
  add(GG, "En el choque", "golpe leve (punta amarilla)", "guerra", "guerra3d.choque.golpes", (e, x, y) => {
    e.colono(x, y, { flags: FLAG_DRAFTED });
    const a = e.colonos.length - 1, ch = choque(e, x, y);
    ch.nos.push(a);
    ch.golpes.push({ a, bando: 0, grado: "leve", nombre: "Brom", de: "una lanza de los Rok", deAg: -1, ix: -1, arma: "lanza", sitio: "brazo" });
  });
  add(GG, "En el choque", "cayó (punta naranja que late)", "guerra", "guerra3d.choque.caidos", (e, x, y) => { e.colono(x, y, {}); const ch = choque(e, x, y); ch.nos.push(e.colonos.length - 1); ch.caidos.push(e.colonos.length - 1); });
  add(GG, "En el choque", "enemigo (rombo rojo)", "guerra", "guerra3d.choque + defensa tipo 11", (e, x, y) => { choque(e, x, y); e.push("defensa", 11, x, y, 2, 0, (5 << 5) | (3 << 1)); });
  add(GG, "En el choque", "sus caídos, tendidos", "guerra", "guerra3d.choque.ellos.bajas", (e, x, y) => { const ch = choque(e, x, y); ch.ellos.bajas = 3; ch.frente = [x, y, 0]; });
}

// ---------------------------------------------------------------- 8e, tramo C6: criaturas fantásticas
// Las 14 especies (fichas "En 3D" de "Criaturas fantásticas") con sus estados, lo que dejan en el mapa (V2) y las
// Grandes armadas por piezas (V7): una por cuerpo, una por piel, una por arma, los tres tamaños y la herida vieja.
{
  const CR = "Criaturas fantásticas";
  for (let sp = NUM_SPECIES_BASE; sp < NUM_SPECIES; sp++) {
    const s = SPECIES[sp];
    add(CR, s.name, s.dangerous ? "fiera (ojos que brillan)" : "quieta", "fauna", `fauna sp ${sp}`, (e, x, y) =>
      e.animales.push({ id: 200 + sp, sp, x, y, z: 0, yaw: 0.6, flags: s.dangerous ? FA_DANGEROUS : 0 }));
  }
  const animal = (sp: number, estado: string, flags: number, fuente: string) =>
    add(CR, SPECIES[sp].name, estado, "fauna", fuente, (e, x, y) => e.animales.push({ id: 300 + sp + flags, sp, x, y, z: 0, yaw: 0.6, flags }));
  animal(8, "cría", FA_YOUNG, "FA_YOUNG");
  animal(14, "criado, con su marca", FA_CRIADO, "FA_CRIADO");
  animal(15, "criada (luz viva), con su marca", FA_CRIADO, "FA_CRIADO");
  animal(21, "marcado para cazar", FA_MARKED, "FA_MARKED");
  void ESPECIES_3D;

  const RA = "Rastros, nidos y velos";
  const SP_DE: Partial<Record<(typeof RASTROS)[number], number>> = { huellas: 10, tunel_nieve: 10, burbujas: 12, raspadura: 18, piedra_caliente: 20, eco: 19, tamborileo: 17, polvo: 8, pasto_aplastado: 8, piedras_sueltas: 9, velo: 16, muda: -1, presa: 10, arboles_tumbados: -1 };
  RASTROS.forEach((k, i) => add(RA, `Rastro: ${k.replace(/_/g, " ")}`, "", "criaturas", `criaturas.rastros ${i}`, (e, x, y) => e.criar().rastros.push(x, y, i, SP_DE[k] ?? -1, 0)));
  add(RA, "Rastro: huellas", "de una Grande", "criaturas", "criaturas.rastros 0 sp -1", (e, x, y) => e.criar().rastros.push(x, y, 0, -1, 1));
  for (let t = 0; t < 3; t++) add(RA, "Nido de tamborileros", ["chico", "mediano", "grande"][t], "criaturas", `criaturas.nidos tamaño ${t}`, (e, x, y) => e.criar().nidos.push(x, y, 17, t, 0));
  add(RA, "Velo de velatriz", "tendido", "criaturas", "criaturas.velos", (e, x, y) => e.criar().velos.push(x - 1, y, x + 1, y, 0));
  add(RA, "Velo de velatriz", "roto", "criaturas", "criaturas.velos roto", (e, x, y) => e.criar().velos.push(x, y - 1, x, y + 1, 1));

  const GR = "Grandes";
  let gid = 0;
  const grande = (estado: string, g: Partial<GrandeVista> & Pick<GrandeVista, "cuerpo" | "tamano">) => {
    const id = gid++;
    const lado = TAMANO_LADO[g.tamano];
    M.push({
      grupo: GR, nombre: `Grande: ${g.cuerpo.replace(/_/g, " ")}`, estado, modelo: "criaturas", fuente: `criaturas.grandes ${g.cuerpo} ${g.piel ?? ""} ${g.arma ?? ""} ${g.tamano}`, ancho: lado,
      poner: (e, x, y) => e.criar().grandes.push({
        id, nombre: "", glosa: "", epiteto: "", otros: [], texto: "", escalon: "llegada", vida: "ronda", sabe: "vista", dicen: false,
        apetito: null, aleja: null, leyenda: [], ...g, local: { x: x + 0.5 - lado / 2, y: y + 0.5 - lado / 2, z: 0, yaw: 0.5 },
      }),
    });
  };
  const PIEL_DE: Record<string, (typeof PIELES)[number]> = { serpentina: "pizarra", mole: "dormidora", alada: "trepadora", coraza: "cavadora", gusano: "olfato_sangre", seis_patas: "muchos_ojos", raigambre: "con_crias", cresta: "luz_propia" };
  const ARMA_DE: Record<string, (typeof ARMAS)[number]> = { serpentina: "hiel", mole: "pisoton", alada: "chillido", coraza: "cola", gusano: "mordida", seis_patas: "espinas", raigambre: "abrazo", cresta: "polvo" };
  for (const c of CUERPOS) grande(`${PIEL_DE[c]}, ${ARMA_DE[c]}`, { cuerpo: c, piel: PIEL_DE[c], arma: ARMA_DE[c], tamano: "grande" });
  for (const p of PIELES) grande(`piel: ${p.replace(/_/g, " ")}`, { cuerpo: "mole", piel: p, tamano: "grande" });
  for (const a of ARMAS) grande(`arma: ${a}`, { cuerpo: "seis_patas", arma: a, tamano: "grande" });
  for (const t of TAMANOS) grande(`tamaño: ${t}`, { cuerpo: "serpentina", piel: "pizarra", arma: "hiel", tamano: t });
  grande("herida vieja: le falta la pinza izquierda", { cuerpo: "coraza", piel: "vieja", arma: "cola", tamano: "enorme", herida: { texto: "le falta la pinza izquierda", lado: "izquierda" } });
  grande("herida vieja: le falta el ojo derecho", { cuerpo: "cresta", piel: "pizarra", arma: "mordida", tamano: "grande", herida: { texto: "le falta el ojo derecho", lado: "derecha" } });
}

// ---------------------------------------------------------------- enfermería, tramo E5
// El rincón del curandero (vista tipo 21), la cama de curar con sus manchas y la manta tendida (enfermeria.ts) y el
// cuidado de cada colono (colono.ts: arrodillado con lo que hace, al hombro, acostado, venda, tablilla, fiebre). Fichas
// E-V1 a E-V5 y E5 de "Enfermería y zonas". La muleta y el parche son las de "Secuelas (9f, enfermería)".
{
  const EN = "Enfermería (E5)";
  const e3 = (e: Escena) => (e.enf3 ??= { camas: [], cuidado: [], musgo: 1 });
  add(EN, "Rincón del curandero", "banco, musgo colgado y cubo con agua", "enfermeria", "vista tipo 21", (e, x, y) => e.push("vista", 21, x, y, 0));
  for (let m = 0; m <= 3; m++)
    add(EN, "Cama de curar", ["limpia", "una mancha", "manchada", "muy manchada"][m], "enfermeria", "enfermeria3d.camas", (e, x, y) => void e3(e).camas.push(x, y, 0, m, 0, 0));
  add(EN, "Cama de curar", "la lavaron hoy: la manta tendida", "enfermeria", "enfermeria3d.camas tendida", (e, x, y) => void e3(e).camas.push(x, y, 0, 0, 0, 1));
  const cui = (estado: string, b: number, o: Partial<ColonoVista> = {}, cama = false) =>
    add(EN, "Herido o curandero", estado, "colono", "enfermeria3d.cuidado", (e, x, y) => {
      e.colono(x, y, o);
      const a = e.colonos.length - 1;
      if (cama) e3(e).camas.push(x, y, 0, 2, 1, 0);
      e3(e).cuidado.push(a, b, -1);
    });
  cui("herido acostado en la cama de curar", CUI_ACOSTADO | CUI_EN_CAMA | CUI_VENDA_CABEZA, {}, true);
  cui("caído en el suelo, con fiebre", CUI_ACOSTADO | CUI_FIEBRE);
  cui("atiende: lava con el cuenco", CUI_ARRODILLA | (CUI_MANO_CUENCO << CUI_MANO_SHIFT), { act: 2 });
  cui("atiende: cose con el hilo", CUI_ARRODILLA | (CUI_MANO_HILO << CUI_MANO_SHIFT), { act: 2 });
  cui("atiende: entablilla con dos varas", CUI_ARRODILLA | (CUI_MANO_VARAS << CUI_MANO_SHIFT), { act: 2 });
  cui("venda en el brazo", CUI_VENDA_BRAZO);
  cui("venda en la pierna, con fiebre", CUI_VENDA_PIERNA | CUI_FIEBRE);
  cui("tablilla en la pierna", CUI_TABLILLA_PIERNA);
  cui("tablilla en el brazo, con cabestrillo", CUI_TABLILLA_BRAZO | CUI_CABESTRILLO);
  add(EN, "Llevar al caído", "al hombro, caminando", "colono", "enfermeria3d.cuidado (lleva y llevado)", (e, x, y) => {
    e.colono(x, y, { act: 1 });
    const q = e.colonos.length - 1;
    e.colono(x, y, { act: 1 });
    const h = e.colonos.length - 1;
    e3(e).cuidado.push(q, CUI_CARGA, h, h, CUI_CARGADO | CUI_VENDA_PIERNA, q);
  });
}

// ---------------------------------------------------------------- 8e, tramo C2: domar y criar (vista)
// El corral (cerco bajo de estacas con su comedero, lleno o vacío), el velario (telas tendidas y madejas), la cinta
// del criado con el color de su dueño (gris si está arisco, ocre si es de todos), la doma en curso (lazo y cuencos de
// los días) y la luz viva de la brasilla. Ficha de vista C2 de "Criaturas fantásticas" en docs/diseno.md.
{
  const CG = "Crianza";
  const vacia = (): import("../../core/criaturas/api").CrianzaMapa => ({ corrales: [], velario: [], criados: [], domas: [], velarioAqui: [] });
  const criado = (ranura: number, sp: number, persona: number, o: { arisco?: boolean; hambre?: number } = {}) =>
    ({ ranura, sp, persona, arisco: o.arisco ?? false, hambre: o.hambre ?? 0 });
  const corral = (estado: string, hambre: number) =>
    add(CG, "Corral", estado, "crianza", "criaturas.crianza.corrales", (e, x, y) => {
      const v = (e.crianza ??= vacia());
      v.corrales.push(x, y, 0);
      const id = 400 + x;
      e.animales.push({ id, sp: 2, x: x + 1, y, z: 0, yaw: 0.6, flags: FA_CRIADO | FA_YOUNG });
      v.criados.push(criado(id, 2, 7, { hambre }));
    });
  corral("con el comedero lleno y un garrón criado", 0);
  corral("comedero vacío: un criado lleva días sin comer", 2);
  for (const [estado, persona, arisco] of [["cinta del color de su dueño", 20, false], ["cinta de otro dueño", 46, false], ["arisco: cinta gris", 20, true], ["de todos: cinta ocre", -1, false]] as const)
    add(CG, "Riscón criado", estado, "fauna", "FA_CRIADO + criaturas.crianza.criados", (e, x, y) => {
      const id = 500 + x * 3 + y;
      e.animales.push({ id, sp: 9, x, y, z: 0, yaw: 0.6, flags: FA_CRIADO });
      (e.crianza ??= vacia()).criados.push(criado(id, 9, persona, { arisco }));
    });
  add(CG, "Brasilla criada", "luz viva (aro de su luz)", "crianza", "criaturas.crianza.criados sp 15", (e, x, y) => {
    const id = 600 + x;
    e.animales.push({ id, sp: 15, x, y, z: 0, yaw: 0.6, flags: FA_CRIADO });
    (e.crianza ??= vacia()).criados.push(criado(id, 15, 33));
  });
  for (const [estado, sp, dias, de] of [["amansando un riscón", 9, 0, 1], ["cornamusgo: día 2 de 3", 14, 2, 3]] as const)
    add(CG, "Doma en curso", estado, "crianza", "criaturas.crianza.domas", (e, x, y) => {
      const id = 700 + x;
      e.animales.push({ id, sp, x, y, z: 0, yaw: 0.6, flags: 0 });
      (e.crianza ??= vacia()).domas.push({ ranura: id, sp, dias, de });
    });
  for (const [estado, seda] of [["recién armado", 0], ["con cuatro madejas que esperan", 4]] as const)
    add(CG, "Velario", estado, "crianza", "criaturas.crianza.velario", (e, x, y) => {
      (e.crianza ??= vacia()).velario = [x, y, 0, seda];
    });
}

// ---------------------------------------------------------------- 8e, tramo C5: lo que se arma con lo que se sabe de las criaturas
// El foso tapado junto a la boca (vista tipo 41, OBJ_FOSO) y la campana de hueso (vista tipo 42, OBJ_CAMPANA).
// Ficha "C5 · Lo que se ve" de "Criaturas fantásticas" en docs/diseno.md.
{
  const CO = "Criaturas: foso y campana";
  add(CO, "Foso tapado", "nadie cayó", "criaturas-oficios", "vista tipo 41", (e, x, y) => e.push("vista", 41, x, y, 0));
  add(CO, "Foso tapado", "ya cayeron (rama rota)", "criaturas-oficios", "vista tipo 41 n 2", (e, x, y) => e.push("vista", 41, x, y, 2));
  add(CO, "Campana de hueso", "quieta", "criaturas-oficios", "vista tipo 42", (e, x, y) => e.push("vista", 42, x, y, 0));
  add(CO, "Campana de hueso", "sonó hoy", "criaturas-oficios", "vista tipo 42 n 1", (e, x, y) => e.push("vista", 42, x, y, 1));
}

// ---------------------------------------------------------------- "Magia y dioses", MD5: dioses y lo arcano
// El altar en sus cuatro estados, el santuario, la columna de luz con las partículas de cada esfera, la señal en el
// cielo, el avatar de cada esfera, las marcas en sus tramos, los lugares de poder, la vela, el desborde y quien ruega,
// vela o graba (y los huecos de MD3 y MD4). Ficha "Ficha de vista MD5" de docs/diseno.md.
{
  const DG = "Dioses y lo arcano";
  const ESF = ["piedra", "fuego", "muerte", "profundidad", "agua", "hongos", "oscuridad", "cielo", "montaña", "sueño"];
  const FORMAS = ["topo", "zorro de humo", "murciélago blanco", "gusano", "pez", "hongo que habla", "gato sin ojos", "ave", "tortuga", "polilla"];
  const i = (e: Escena, x: number, y: number) => y * e.w + x;
  const rito = (e: Escena, x: number, y: number, templo = false) => e.push("sociedad", 2, x, y, templo ? 2 : 0);
  for (const [estado, n, templo] of [["dormido: el surco oscuro", 0, false], ["despierto: la franja late de su tinta", 1, false], ["despierto, con templo: el santuario", 1, true], ["enfriado: se durmió", 2, false], ["profanado: piedras caídas", 3, false], ["caído: el de un santuario de antes (MD6)", 4, false]] as const)
    add(DG, "Altar", estado, "dioses", `tres.dioses.altares estado ${n}`, (e, x, y) => {
      if (n !== 3) rito(e, x, y, templo);
      e.arcanos().altares.push(i(e, x, y), 4, n);
    });
  // MD3 (MD5b): las reliquias por altar tal como las manda MD3 (casilla del altar, tinta, cuántas).
  for (const [estado, n, templo] of [["una, en la repisa del altar", 1, false], ["tres, en la repisa del altar", 3, false], ["dos, en los nichos del santuario", 2, true], ["tres: los nichos y el pie de la piedra", 3, true]] as const)
    add(DG, "Reliquia", estado, "dioses", `tres.dioses.reliquias ${n}${templo ? " templo" : ""}`, (e, x, y) => {
      rito(e, x, y, templo);
      const a = e.arcanos();
      a.altares.push(i(e, x, y), 2, 1);
      a.reliquias.push(i(e, x, y), 2, n);
    });
  for (let es = 0; es < 10; es++)
    add(DG, "Columna de luz", `responde: ${ESF[es]}`, "dioses", `tres.dioses.luces esfera ${es}`, (e, x, y) => {
      const a = e.arcanos();
      a.altares.push(i(e, x, y), es, 1);
      a.luces.push(i(e, x, y), es, es);
    });
  for (let f = 0; f < 10; f++)
    add(DG, "Avatar", `${FORMAS[f]} (${ESF[f]})`, "dioses", `tres.dioses.avatar forma ${f}`, (e, x, y) => {
      e.arcanos().avatar.push(i(e, x, y), f, f);
    });
  for (const mu of M) if (mu.grupo === DG && mu.nombre === "Avatar") mu.ancho = 3;
  const MK = ["firmeza", "frescor", "guarda", "calma", "hallazgo"];
  for (let k = 0; k < 5; k++)
    add(DG, "Marca", `${MK[k]}, en la pared, tramo 1`, "dioses", `tres.magia.marcas clase ${k}`, (e, x, y) => {
      e.casilla(x, y - 1, Tile.Rock);
      e.arcanos().marcas.push(i(e, x, y), k, 1, 0);
    });
  for (const [estado, tramo, inv] of [["tramo 2", 2, 0], ["tramo 3, con mellas", 3, 0], ["tramo 4, casi gastada", 4, 0], ["muerta: el surco", 5, 0], ["late al revés", 2, 1], ["en el suelo (sin pared)", 1, 0]] as const)
    add(DG, "Marca", estado, "dioses", `tres.magia.marcas tramo ${tramo} inv ${inv}`, (e, x, y) => {
      if (!estado.startsWith("en el suelo")) e.casilla(x, y - 1, Tile.Rock);
      e.arcanos().marcas.push(i(e, x, y), 0, tramo, inv);
    });
  const LG = ["veta que canta", "agua honda", "piedra del rayo", "grieta que respira"];
  for (let k = 0; k < 4; k++)
    for (const [estado, n] of [["vivo", 0], ["cansado", 1], ["apagado", 2]] as const)
      add(DG, "Lugar de poder", `${LG[k]}: ${estado}`, "dioses", `tres.magia.lugares clase ${k} estado ${n}`, (e, x, y) => void e.arcanos().lugares.push(i(e, x, y), k, n));
  for (let es = 0; es < 5; es++)
    add(DG, "Desborde", ["ruego", "marca", "vigilia", "mezcla", "callada"][es], "dioses", `tres.magia.desbordes escuela ${es}`, (e, x, y) => void e.arcanos().desbordes.push(i(e, x, y), es, 600));
  const lanza = (estado: string, pose: number, hondura: number, modelo = "colono") =>
    add(DG, "Quien usa lo arcano", estado, modelo, `tres.magia.lanzadores pose ${pose}`, (e, x, y) => {
      e.colono(x, y, { yaw: 0 });
      e.arcanos().lanzadores.push(e.colonos.length - 1, hondura, pose);
    });
  lanza("ruega: los brazos alzados", 1, 20);
  lanza("vela: sentado, con el halo", 2, 40);
  lanza("graba: de rodillas, con el cincel", 3, 30);
  lanza("hondura 70: canas, espalda curva", 1, 70);
  lanza("hondura 90: los ojos tiemblan de luz", 2, 90);
  lanza("la vela de la vigilia", 2, 40, "dioses");
  // MD3 (MD5b): los malditos tal como los manda MD3 (agente, maldición 0 desvelado / 1 seco / 2 mudado, especie o −1).
  add(DG, "Maldito", "desvelado: de pie aunque duerma, cabecea, el velo gris", "colono", "tres.dioses.malditos 0", (e, x, y) => {
    e.colono(x, y, { act: 4 });
    e.arcanos().malditos.push(e.colonos.length - 1, 0, -1);
  });
  add(DG, "Maldito", "seco: manos grises (también en bajo), el velo pardo", "colono", "tres.dioses.malditos 1", (e, x, y) => {
    e.colono(x, y, {});
    e.arcanos().malditos.push(e.colonos.length - 1, 1, -1);
  });
  add(DG, "Maldito", "mudado, de día: el enano con su velo violáceo", "colono", "tres.dioses.malditos 2 -1", (e, x, y) => {
    e.colono(x, y, {});
    e.arcanos().malditos.push(e.colonos.length - 1, 2, -1);
  });
  add(DG, "Maldito", "mudado en su noche: anda como la criatura de su esfera", "fauna", "tres.dioses.malditos 2 especie", (e, x, y) => {
    e.colono(x, y, {});
    e.arcanos().malditos.push(e.colonos.length - 1, 2, 9);
  });
  // MD4 (MD5b): la olla, los ojos claros, quien cuece y quien habla con un muerto en su tumba.
  const BR = ["ungüento", "ojo", "aguante", "sueño hondo"];
  for (let b = 0; b < 4; b++)
    add(DG, "Olla de la Mezcla", `cuece ${BR[b]}`, "dioses", `tres.magia.ollas ${b} 0`, (e, x, y) => {
      e.casilla(x, y, Tile.Hearth);
      e.hogueras.push(x, y, HEARTH_LIT | (5 << HEARTH_R_SHIFT));
      e.arcanos().ollas.push(i(e, x, y), b, 0);
    });
  add(DG, "Olla de la Mezcla", "silba: la tapa salta, el chorro y el aro del aviso", "dioses", "tres.magia.ollas silba", (e, x, y) => {
    e.casilla(x, y, Tile.Hearth);
    e.hogueras.push(x, y, HEARTH_LIT | (5 << HEARTH_R_SHIFT));
    e.arcanos().ollas.push(i(e, x, y), 1, 1);
  });
  add(DG, "Quien usa lo arcano", "cuece: en cuclillas, la cuchara y el cuenco", "colono", "tres.magia.lanzadores pose 4", (e, x, y) => {
    e.colono(x, y, { yaw: 0 });
    e.arcanos().lanzadores.push(e.colonos.length - 1, 30, 4);
  });
  add(DG, "Ojos claros", "tomó el brebaje del ojo", "colono", "tres.magia.ojos", (e, x, y) => {
    e.colono(x, y, { yaw: 0 });
    e.arcanos().ojos.push(e.colonos.length - 1);
  });
  add(DG, "La Callada", "habla con un muerto: de rodillas junto a la tumba y su voz", "dioses", "tres.magia.callados + pose 5", (e, x, y) => {
    e.push("vista", 20, x, y, 0);
    e.colono(x, y + 1, { yaw: Math.PI });
    const a = e.arcanos();
    a.lanzadores.push(e.colonos.length - 1, 45, 5);
    a.callados.push(i(e, x, y), e.colonos.length - 1, 99);
  });
  add(DG, "La Callada", "el muerto que no se va: su voz sola, de noche", "dioses", "tres.magia.callados -1", (e, x, y) => {
    e.push("vista", 20, x, y, 0);
    e.arcanos().callados.push(i(e, x, y), -1, 99);
  });
}

// ---------------------------------------------------------------- 8e, tramo C5c: piezas de criatura
// El abrigo de piel blanca de escarchón y las placas de quitina y de escama en la rodela y el casco
// (`Snapshot.piezasCriatura3d`, bits PC_* de protocol.ts; ficha V8 de "Criaturas fantásticas" en docs/diseno.md), y el estante con la rodela de
// escama (bits 13–14 del número del estante).
{
  const CP = "Piezas de criatura";
  const pc = (estado: string, bits: number, o: Partial<ColonoVista>) =>
    add(CP, "Colono", estado, "colono", `piezasCriatura3d ${bits}`, (e, x, y) => {
      e.colono(x, y, o);
      e.pc3.push(e.colonos.length - 1, bits);
    });
  pc("abrigo de piel blanca de escarchón", 1, { flags: FLAG_ABRIGO });
  pc("abrigo blanco, caminando", 1, { flags: FLAG_ABRIGO, act: 1 });
  pc("rodela y casco de escama en placa", (2 << 1) | (2 << 3), { flags: FLAG_DRAFTED, gear: gearArma(MANO_ARMA.lanzaGuerra, 3, 2, 2, false) });
  pc("rodela y casco de quitina", (1 << 1) | (1 << 3), { flags: FLAG_DRAFTED, gear: gearArma(MANO_ARMA.maza, 3, 2, 2, false) });
  pc("abrigo blanco y rodela de escama", 1 | (2 << 1), { flags: FLAG_ABRIGO | FLAG_DRAFTED, gear: gearArma(MANO_ARMA.lanzaGuerra, 3, 2, 0, false) });
  add(CP, "Estante de armas", "2 rodelas de escama en placa, 1 casco", "armas", "vista tipo 40 bits 13–14", (e, x, y) =>
    e.push("vista", 40, x, y, 2 | (2 << 4) | (1 << 6) | (2 << 9) | (2 << 11) | (2 << 13)));
}

// ---------------------------------------------------------------- 8e, tramo C5e: los trofeos en la pared
// El cuerno espiral y la crin blanca del albadón y los restos de cada cuerpo de Grande, colgados sobre la repisa
// (`Snapshot.trofeos3d`, bits TRO_* de protocol.ts; ficha V9 de "Criaturas fantásticas" en docs/diseno.md).
{
  const TR = "Trofeos";
  // La repisa contra la roca de atrás (y −1), como en la partida: bajo tierra la roca es un muro entero; aquí (nivel
  // de la superficie, donde la roca suelta es un peñasco que tapa la pared) se pone un muro de mampuesto (mat 41).
  const MURO = 41;
  const repisa = (e: Escena, x: number, y: number) => {
    e.casilla(x, y - 1, Tile.Rock, MURO);
    e.push("vista", 9, x, y, 2);
  };
  const tro = (estado: string, formas: readonly (readonly [number, number])[]) =>
    add(TR, "Trofeo", estado, "trofeos", `trofeos3d ${formas.map((f) => f[0]).join(" ")}`, (e, x, y) => {
      repisa(e, x, y);
      for (const [f, r] of formas) e.tro3.push(x, y, f, r);
    });
  tro("cuerno espiral del albadón", [[TRO_CUERNO, 0]]);
  tro("crin blanca del albadón", [[TRO_CRIN, 0]]);
  tro("cuerno y crin, juntos", [[TRO_CUERNO, 0], [TRO_CRIN, 0]]);
  tro("cuerno raspado dos veces (más corto)", [[TRO_CUERNO, 2]]);
  tro("crin raspada (más rala)", [[TRO_CRIN, 1]]);
  const grande = (cuerpo: number, piel: number, arma: number, tam: number, her: number) =>
    TRO_GRANDE | (cuerpo << TRO_CUERPO_SHIFT) | ((piel + 1) << TRO_PIEL_SHIFT) | ((arma + 1) << TRO_ARMA_SHIFT) | (tam << TRO_TAMANO_SHIFT) | (her << TRO_HERIDA_SHIFT);
  CUERPOS.forEach((c, i) => tro(`restos de una Grande ${c} (${PIELES[i % PIELES.length]}, ${ARMAS[i]})`, [[grande(i, i % PIELES.length, i, i % 3, i % 3), 0]]));
  tro("restos colosales, raspados una vez", [[grande(1, 0, 7, 2, 1), 1]]);
  tro("seis trofeos: la pared de la repisa y la vecina (+X)", [
    [grande(0, 2, 2, 1, 0), 0], [grande(3, 4, 5, 0, 2), 0], [TRO_CUERNO, 0], [TRO_CRIN, 0], [TRO_CUERNO, 1], [grande(7, 9, 1, 2, 0), 0],
  ]);
  const seis = M[M.length - 1];
  const poner = seis.poner;
  seis.ancho = 2;
  seis.poner = (e, x, y) => {
    e.casilla(x + 1, y - 1, Tile.Rock, MURO);
    poner(e, x, y);
  };
}

// ---------------------------------------------------------------- fase 10, tramo 10i: las eras 3 a 6
// Ficha 10i de docs/diseno.md. Los objetos de casilla en la capa `vista` (OBJ_EDADES 60–66, 85, 86); lo demás en
// `Snapshot.edades` (casillas i = y·w + x del nivel 0): máquinas de la fuerza, trazos, vehículos, caminos, mercado,
// archivo y las poses de las manos.
{
  const i = (e: Escena, x: number, y: number) => y * e.w + x;
  const ER = "Eras: metal y escrito";
  const obj = (nombre: string, estado: string, tipo: number, n: number, mas?: (e: Escena, x: number, y: number) => void) =>
    add(ER, nombre, estado, "edades", `vista tipo ${tipo} n ${n}`, (e, x, y) => {
      e.push("vista", tipo, x, y, n);
      mas?.(e, x, y);
    });
  obj("Torno de alfarero", "girando", 60, 0);
  obj("Rueda rajada", "junto a la fosa", 85, 0);
  for (const [n, s] of [[0, "humo blanco (seca)"], [1, "humo gris"], [2, "humo azulado (lista)"], [3, "humo negro (arde)"], [4, "abierta (carbón)"]] as const) obj("Carbonera", s, 61, n);
  obj("Horno de fundir", "frío", 62, 0);
  obj("Horno de fundir", "fundiendo (boca encendida)", 62, 1);
  obj("Molde", "de piedra, con la forma", 63, 0);
  obj("Fuelle de olla", "quieto", 64, 0);
  obj("Fuelle de olla", "lo pisan", 64, 1);
  obj("Escorial", "chico (1 tanda)", 86, 1);
  obj("Escorial", "mediano (4 tandas)", 86, 4);
  obj("Escorial", "grande (8 tandas)", 86, 8);
  obj("Piedra rúnica", "la primera", 65, 0);
  obj("Piedra rúnica", "de tumba", 65, 1);
  for (const [cr, co, li, s] of [[0, 0, 0, "vacío"], [4, 0, 0, "tablillas crudas"], [3, 6, 0, "crudas y cocidas"], [2, 12, 4, "lleno, con libros"]] as const)
    obj("Archivo", s, 66, cr + co + li, (e, x, y) => e.eds().archivo.push(i(e, x, y), cr, co, li));
  const pose = (estado: string, p: number, gear = 0) =>
    add(ER, "Colono", estado, "colono", `edades.poses ${p}`, (e, x, y) => {
      e.eds().poses.push(e.colonos.length, p);
      e.colono(x, y, { act: 2, gear });
    });
  pose("sopla el fuelle (pisa los odres)", 1);
  pose("palea tierra a la carbonera", 2);
  pose("martilla el molde (martillo de bronce)", 3, 13 | (10 << 6));
  add(ER, "Colono", "empuja la carretilla", "colono", "edades.poses 4", (e, x, y) => {
    e.eds().poses.push(e.colonos.length, 4);
    e.colono(x, y, { act: 1 });
    e.eds().vehiculos.push(900 + e.colonos.length, 3, i(e, x, y + 1), 1);
  });
  for (const [t, s] of [[10, "bronce"], [12, "cobre"], [13, "hierro"], [14, "hierro colado"]] as const)
    col(`pico de ${s} en la mano`, { act: 0, gear: 2 | (t << 6) }, `A_GEAR tinte ${t}`);
  // La muestra de los tintes va en Colonos (col) pero se agregó aquí: la regrupo con lo de las eras.
  for (const mu of M.slice(-4)) mu.grupo = ER;

  const FU = "Eras: fuerza y agua";
  const maq = (nombre: string, estado: string, o: number, pct: number, mas?: (e: Escena, x: number, y: number) => void) =>
    add(FU, nombre, estado, "edades", `edades.maquinas ${o} ${pct}`, (e, x, y) => {
      e.eds().maquinas.push(i(e, x, y), o, pct);
      mas?.(e, x, y);
    });
  const rio = (e: Escena, x: number, y: number) => {
    e.casilla(x, y + 1, Tile.Water);
    e.waterState[(y + 1) * e.w + x] = 2; // el río bajo: se ve la rueda
  };
  maq("Cigoñal", "quieto", 67, 0);
  maq("Cigoñal", "alguien tira hoy", 67, 100);
  maq("Noria de tiro", "girando", 70, 80);
  maq("Rueda del agua", "girando en el río", 71, 100, rio);
  maq("Rueda del agua", "sacada (quieta)", 71, 0, rio);
  maq("Muela", "moliendo", 72, 100);
  maq("Martinete", "golpeando", 73, 70);
  maq("Tornillo", "subiendo agua", 74, 60);
  maq("Compuerta", "cerrada", 75, 0, rio);
  maq("Compuerta", "abierta", 75, 100, rio);
  maq("Molino de aspas", "con viento", 76, 90);
  maq("Molino de aspas", "velas recogidas", 76, 0);
  maq("Fuelle de rueda", "soplando", 64, 80);
  maq("Bomba de émbolo", "sacando agua", 78, 70);
  maq("Obra de fuerza", "en obra (andamio)", 72, -1);
  const tramo = (nombre: string, estado: string, k: number, hecha: number, agua: number) =>
    add(FU, nombre, estado, "edades", `edades.trazos ${k} ${hecha} ${agua}`, (e, x, y) => {
      e.eds().trazos.push(i(e, x, y), k, hecha, agua, i(e, x + 1, y), k, hecha, agua);
    });
  tramo("Ejes", "hechos (giran)", 0, 1, 0);
  tramo("Ejes", "trazados (fantasma)", 0, 0, 0);
  tramo("Acueducto", "con agua", 1, 1, 1);
  tramo("Acueducto", "seco", 1, 1, 0);
  tramo("Presa", "agua alta", 2, 1, 2);
  tramo("Presa", "trazada (fantasma)", 2, 0, 0);
  for (const mu of M.slice(-6)) mu.ancho = 2;

  const CA = "Eras: carros y caminos";
  const veh = (nombre: string, estado: string, k: number, cargado: number) =>
    add(CA, nombre, estado, "edades", `edades.vehiculos ${k} ${cargado}`, (e, x, y) => e.eds().vehiculos.push(800 + M.length + x * 7 + y, k, i(e, x, y), cargado));
  veh("Narria", "vacía", 0, 0);
  veh("Narria", "cargada de piedra", 0, 1);
  veh("Carro", "ruedas macizas, cargado", 1, 1);
  veh("Carro ligero", "ruedas de rayos", 2, 0);
  veh("Carretilla", "cargada", 3, 1);
  veh("Vagoneta", "en su vía, cargada", 4, 1);
  veh("Carro de guerra", "con su escudo", 5, 0);
  const piso = (nombre: string, estado: string, t: number) =>
    add(CA, nombre, estado, "edades", `edades.caminos ${t}`, (e, x, y) => e.eds().caminos.push(i(e, x, y), t, i(e, x, y + 1), t));
  piso("Camino", "allanado", 1);
  piso("Camino", "de tablones", 2);
  piso("Camino", "rampa", 3);
  piso("Camino", "vía", 4);
  piso("Montón de cantera", "piedra que espera carro", 8);
  piso("Camino", "propuesto (fantasma)", 9);

  const ME = "Eras: mercado";
  const pue = (nombre: string, estado: string, o: number) =>
    add(ME, nombre, estado, "edades", `edades.mercado ${o}`, (e, x, y) => e.eds().mercado.push(i(e, x, y), o));
  pue("Balanza", "al peso (se mece)", 81);
  pue("Puesto", "el patio de los mercaderes", 82);
  pue("Peaje", "la barra del camino", 83);
  pue("Ceca", "donde se acuña", 84);
}

// ---------------------------------------------------------------- fase 11, tramo 11j: las eras 7 a 9
// Ficha 11j de docs/diseno.md. Los objetos de casilla en la capa `vista` (OBJ_INDUSTRIA 90–96, 100–104, 112–117); lo
// demás en `Snapshot.industria` (casillas i = y·w + x del nivel 0): presión, en obra, línea de vapor, velo de humo,
// chimenea, filtro, jaula, cuencas, barrios oscuros, obras de barrio, lente, tren, mojón y las poses de las manos.
{
  const i = (e: Escena, x: number, y: number) => y * e.w + x;
  const obj = (g: string, nombre: string, estado: string, tipo: number, n: number, mas?: (e: Escena, x: number, y: number) => void) =>
    add(g, nombre, estado, "industria", `vista tipo ${tipo} n ${n}`, (e, x, y) => {
      e.push("vista", tipo, x, y, n);
      mas?.(e, x, y);
    });
  const VA = "Industria: vapor";
  const est = ["fría", "trabajando", "silba (la válvula suelta)", "rota"];
  for (const n of [0, 1, 2, 3]) obj(VA, "Caldera", est[n], 90, n, n === 1 ? (e, x, y) => e.inds("calderas").push(i(e, x, y), 55, 0) : undefined);
  obj(VA, "Caldera", "con 92 de presión (el reloj)", 90, 1, (e, x, y) => e.inds("calderas").push(i(e, x, y), 92, 0));
  for (const [t, nom] of [[91, "Bomba de fuego (balancín)"], [92, "Horno de coque"], [93, "Torno de cable"], [94, "Gran rueda"], [95, "Boca de vapor"], [96, "Máquina de vapor"]] as const) {
    obj(VA, nom, "quieta", t, 0);
    obj(VA, nom, "trabajando", t, 1);
  }
  add(VA, "Obra", "en obra (andamio)", "industria", "industria.enObra", (e, x, y) => e.inds("enObra").push(i(e, x, y), 96));
  add(VA, "Línea de vapor", "hecha y trazada (fantasma)", "industria", "industria.lineaVapor", (e, x, y) =>
    e.inds("lineaVapor").push(i(e, x, y), 1, i(e, x + 1, y), 1, i(e, x + 2, y), 0));
  const pose = (g: string, estado: string, p: number) =>
    add(g, "Colono", estado, "colono", `industria.poses ${p}`, (e, x, y) => {
      e.inds("poses").push(e.colonos.length, p);
      e.colono(x, y, { act: 2 });
    });
  pose(VA, "el fogonero palea carbón", 2);
  pose(VA, "mira el manómetro", 5);
  pose(VA, "golpea la válvula con la llave", 6);

  const HU = "Industria: humo y agua";
  add(HU, "Chimenea alta", "hecha, con humo del barrio", "industria", "industria.chimeneas", (e, x, y) => {
    e.inds("chimeneas").push(i(e, x, y), 1);
    e.inds("velos").push(x, y, x, y, 45);
  });
  add(HU, "Chimenea alta", "en obra", "industria", "industria.chimeneas", (e, x, y) => e.inds("chimeneas").push(i(e, x, y), 0));
  add(HU, "Filtro de arena", "junto al agua", "industria", "industria.filtros", (e, x, y) => e.inds("filtros").push(i(e, x, y)));
  add(HU, "Jaula del pájaro", "canta", "industria", "industria.jaulas", (e, x, y) => e.inds("jaulas").push(i(e, x, y), 0));
  add(HU, "Jaula del pájaro", "calla (hay gas)", "industria", "industria.jaulas", (e, x, y) => e.inds("jaulas").push(i(e, x, y), 1));
  for (const [h, s] of [[20, "poco"], [45, "mucho"], [75, "negro"]] as const)
    add(HU, "Velo de humo", `sobre un barrio (${s})`, "industria", `industria.velos ${h}`, (e, x, y) => e.inds("velos").push(x, y, x, y, h));
  add(HU, "Cuenca turbia", "el agua sucia", "industria", "industria.cuencas", (e, x, y) => {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (x + dx >= 0 && y + dy >= 0 && x + dx < e.w && y + dy < e.h) e.casilla(x + dx, y + dy, Tile.Water);
    e.waterState.fill(7, i(e, Math.max(0, x - 1), Math.max(0, y - 1)), i(e, x + 1, y + 1) + 1);
    e.inds("cuencas").push(i(e, x, y), 60);
  });

  const RA = "Industria: rayo";
  for (const [t, nom] of [[100, "Dinamo"], [101, "Jarras de rayo"], [102, "Caseta del barrio"], [103, "Lámpara"], [104, "Ventilador"]] as const) {
    obj(RA, nom, "apagada", t, 0);
    obj(RA, nom, "encendida", t, 1);
  }
  add(RA, "Barrio oscuro", "con red y sin luz", "industria", "industria.oscuros", (e, x, y) => e.inds("oscuros").push(x, y, x, y, 0, 0));

  const CI = "Industria: ciudad";
  for (const [o, nom] of [[105, "Fábrica"], [106, "Fuente pública"], [107, "Escuela"]] as const) {
    add(CI, nom, "hecha", "industria", `industria.obrasBarrio ${o}`, (e, x, y) => e.inds("obrasBarrio").push(i(e, x, y), o, 0));
    add(CI, nom, "trazada (fantasma)", "industria", `industria.obrasBarrio ${o}`, (e, x, y) => e.inds("obrasBarrio").push(i(e, x, y), o, 1));
  }
  for (const [u, nom] of [[0, "vivienda"], [1, "talleres"], [3, "fábricas"]] as const)
    add(CI, "Lente de la ciudad", `barrio de ${nom}${u === 3 ? ", le falta un servicio" : ""}`, "industria", "industria.rects + lente", (e, x, y) => {
      e.lente = 1;
      e.inds("rects").push(x, y, x, y, u, u === 3 ? 1 : 0);
    });
  for (const [o, nom] of [[108, "Estación (con el tren)"], [109, "Telégrafo"], [110, "Boca del túnel"], [111, "Mojón de la ciudad tomada"]] as const)
    add(CI, nom, o === 111 ? "solo en la galería" : "junto al fuego", "industria", `industria.tren ${o}`, (e, x, y) => e.inds("tren").push(i(e, x, y), o));

  const ES = "Industria: estrellas";
  for (const n of [0, 5, 10]) obj(ES, "Tanque de agua", `nivel ${n}/10`, 112, n);
  for (const [n, s] of [[0, "algas"], [1, "hongos"], [2, "peces"], [4, "algas enfermas"]] as const) obj(ES, "Tanque de cultivo", s, 113, n);
  for (const [n, s] of [[0, "trabaja"], [2, "avisada (cansada)"], [3, "parada"]] as const) obj(ES, "Planta de aire", s, 114, n);
  for (const [n, s] of [[0, "cerrada, aire bueno"], [1, "aire bajo (luz roja)"], [2, "abierta"]] as const) obj(ES, "Puerta del sello", s, 115, n);
  obj(ES, "Pozo de calor", "tibio", 116, 1);
  obj(ES, "Pozo de calor", "sube", 116, 2);
  for (const [n, s] of [[0, "apagado"], [1, "encendido"], [2, "avisa"]] as const) obj(ES, "Sol de abajo", s, 117, n);
  pose(ES, "cierra la puerta del sello", 7);
}
