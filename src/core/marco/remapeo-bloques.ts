/**
 * Fase 6c-3, tajada 3 ("tomar tierra"): la lista de lo que guarda casillas, bloque por bloque (decisión "Fase 6c-3,
 * tajada 3" en docs/decisiones.md, punto 5). Cada entrada renumera su bloque en el lugar con los ayudantes de
 * `Renumera` (remapeo.ts) y vigila lo que no conoce:
 *
 *  - un bloque que no está en la lista (ni en `SIN_CASILLAS`) no deja tomar tierra;
 *  - en los bloques con casillas, una clave de arriba que la entrada no nombra tampoco (alguien agregó un campo: que lo
 *    anote aquí, con sus casillas si las tiene);
 *  - nada se pide vacío: lo efímero (un incendio en curso, una Grande en el mapa) se renumera como lo demás
 *    (decisión "Fase 6c-3, tajada 3: los bloques de las eras en la lista").
 *
 * Quien agregue un bloque o un campo con casillas lo agrega aquí; `tierra.test.ts` y `tierra-eras.test.ts` corren
 * partidas armadas y fallan si algo de lo guardado no está en la lista.
 */
import { bytesJson, leerJson, type Renumera } from "./remapeo";
import { liveTree, liveTreeBytes } from "../vivo";
import { BARRIO_64 as BARRIO_64_RAYO } from "../../content/rayo";

type R = Renumera;
type O = Record<string, unknown>;

/** Bloques que no guardan casillas (el guardián los deja pasar tal cual). */
export const SIN_CASILLAS: readonly string[] = [
  "cronica", "eventos", "idioma", "saber", "sitio", "tradicion", "personas", "sistemas", "ciudades",
  // El mundo y lo de fuera: celdas del mundo, clanes y años, nunca casillas del mapa local.
  // La guerra, parte 5: el asalto de "campana" (`MarchaP.as`: posiciones, lo roto) va en casillas del mapa de 128 × 128
  // de la ciudad del vecino (`levantarCiudad`), nunca del mapa local: tomar tierra no las mueve.
  "mundo", "historia", "historia-sabe", "exterior", "guerra", "campana", "comercio-rutas",
  // Las eras: entre ciudades, clanes, personas, saberes y años (leídos en su serialize: ninguno guarda casillas).
  "mercado", "liga", "tren", "escrito", "conquista", "independencia", "caidas", "maldiciones", "criaturas-oficios",
  // Autonomía, tramo 3 (systems/autonomia.ts): solo cuenta las casillas de cantera puestas, no cuáles.
  "autonomia",
  // Zona de cantera (zonas/cantera.ts): [agente, piedras, trabajo, montón] de lo que llevan en las manos y el aviso; la
  // casilla del trabajo vive en el tablero (estado vivo) y las de la cantera en el bloque "cava".
  "zona-cantera",
  // Sequías, parte 1 (src/core/sequia): ticks, años y una región del mundo; ninguna casilla.
  "sequia",
  // Ciudades vecinas, parte 1 (src/core/vecinos): la ciudad de cada clan por id (era, avance, gente, hitos); ninguna casilla.
  "vecinos",
];

/** Los sucesos raros de las eras (edades/rarezas.ts y industria/rarezas.ts, el mismo estado): la casilla del hecho. */
function rarezasEras(r: R, o: O): void {
  // Lo oído: [n, hecho, tick, persona, casilla, ciudad, …]; solo se renumera lo de la ciudad que crece.
  for (const e of (o.ex as O[]) ?? []) {
    r.claves(e, ["n", "k", "t", "p", "i", "c", "x", "pc", "u"], "ex.");
    if (e.c === r.ciudad) e.i = r.i(e.i);
  }
  // Lo visto guarda la casilla de lo oído o de la vista (su `c` es el clan): es del mapa de hoy.
  r.objs(o.vis, ["i"], [], ["n", "id", "des", "t", "p", "i", "c", "x", "u"], "vis.");
}

/** La guerra, parte 3 (batalla/pensar.ts): las bocas que vio una hueste. */
const ENTRADA_VISTA = ["p", "t", "cer", "hp", "max", "def", "caen", "trampa", "tap", "pd"];
function creenciaCasillas(r: R, cr: unknown, donde: string): void {
  // Parte 4: `q`, los huertos que vieron (casillas).
  r.obj(cr, ["c"], ["q"], ["c", "ent", "mir", "nos", "nosT", "hab", "hue", "q"], donde);
  if (cr && typeof cr === "object") r.objs((cr as O).ent, ["p"], [], ENTRADA_VISTA, `${donde}ent.`);
}
/** Las decisiones de su jefe: la boca del plan y, en las razones que nombran una boca, su casilla (las demás son cuentas). */
function decisionesCasillas(r: R, dec: unknown): void {
  r.objs(dec, ["obj"], [], ["t", "plan", "obj", "r", "v", "alt", "altV"], "hostiles.dec.");
  for (const d of (Array.isArray(dec) ? dec : []) as O[])
    for (const z of (Array.isArray(d.r) ? d.r : []) as unknown[][]) if (["abierta", "floja", "caen", "trampa"].includes(z[0] as string)) z[1] = r.i(z[1]);
}

/** Los bloques JSON: claves conocidas y cómo se renumeran. */
const JSON_BLOQUES: Record<string, { claves: readonly string[]; f: (r: R, o: O) => void }> = {
  agua: {
    claves: ["v", "seq", "rep", "level", "fish", "dry", "warned", "lastLoss", "posts", "fishStock", "thirst", "flags", "route", "card", "cardDay", "juice", "half", "pezMax", "pezAnio"],
    f: (r, o) => {
      r.lista(o.rep);
      r.lista(o.posts);
      r.lista(o.route);
    },
  },
  // La pesca por su cuenta (systems/pesca-sola.ts): fantasmas [casilla, tick, causa], suyos [casilla, causa], orillas
  // [casilla, cansancio, descansa], centros vedados y quitados [casilla, día].
  "pesca-sola": {
    claves: ["v", "f", "s", "o", "n", "q", "d"],
    f: (r, o) => {
      r.filas(o.f, [0]);
      r.filas(o.s, [0]);
      r.filas(o.o, [0]);
      r.lista(o.n);
      r.filas(o.q, [0]);
    },
  },
  "agua-obras": {
    claves: ["v", "nasas", "pozos", "acequias", "brechas", "crecida", "limo", "ask", "askCard", "ok", "firsts", "cisternas"],
    f: (r, o) => {
      r.objs(o.nasas, ["pos"]);
      r.objs(o.pozos, ["pos", "water"]);
      r.objs(o.acequias, [], ["tiles"]);
      r.objs(o.brechas, ["pos", "src", "drainAt"], ["flooded"]);
      r.obj(o.crecida, [], ["tiles"]);
      r.filas(o.limo, [0]);
      r.filas(o.ask, [0]);
      r.lista(o.ok);
      r.objs(o.cisternas, ["pos"]);
    },
  },
  aire: {
    claves: ["v", "humo", "dias", "chim", "veto", "card", "cardPos", "firsts"],
    f: (r, o) => {
      r.filas(o.humo, [0]);
      r.filas(o.dias, [0]);
      r.objs(o.chim, ["pos"]);
      r.lista(o.veto);
      o.cardPos = r.i(o.cardPos);
    },
  },
  // Autonomía, tramo 8 (systems/ocurrencias.ts): la ocurrencia en curso y las de la carta de calmo (lugar, casillas
  // marcadas y el hueco del mirador); los daños y quién protagonizó no guardan casillas.
  ocurrencias: {
    claves: ["v", "est", "act", "pend", "mem", "dn", "n", "cv"],
    f: (r, o) => {
      const PROP = ["k", "p", "l", "c", "cav"];
      r.obj(o.act, ["l", "cav"], ["c"], [...PROP, "t", "mal", "ru", "por"], "act.");
      const pend = o.pend as O | null;
      if (pend) {
        r.claves(pend, ["card", "ops"], "pend.");
        r.objs(pend.ops, ["l", "cav"], ["c"], PROP, "pend.ops.");
      }
      // Lo que espera detrás de la caverna abierta (Desquiciado): el hueco, la boca y la charca.
      r.obj(o.cv, ["cav", "boca", "src"], [], ["t", "k", "p", "cav", "boca", "src", "sp"], "cv.");
    },
  },
  caos: {
    claves: ["f", "ar", "ce", "inc", "vi", "fu", "ro", "rn", "hd", "ol", "ul", "be", "rc", "ru", "su", "sc", "se", "sd"],
    f: (r, o) => {
      // El incendio en curso: dónde prendió y de a dos [persona, de dónde salía]; el frente va en `ar` (casilla, horas).
      const inc = o.inc as O | null;
      if (inc) {
        r.obj(inc, ["pos"], [], ["t", "q", "pos", "por", "qm", "h", "mu", "ap", "cd", "es", "dj", "qa", "qc", "hq"], "inc.");
        r.pasos(inc.es, 1, 2);
      }
      r.paresPlanos(o.ar);
      r.paresPlanos(o.ce);
      r.paresPlanos(o.ol);
    },
  },
  // D4 y D6 (caos/sorpresas.ts): la roca que suda (pared, agua detrás, casilla cavada) y lo que la gran crecida baja por
  // la boca [galería, agua]; la fiera, las piezas vendidas y las huestes no guardan casillas.
  "caos-sorpresas": {
    claves: ["f", "su", "ul", "gr", "ro", "vd", "ph"],
    f: (r, o) => {
      r.obj(o.su, ["w", "s", "d"], [], ["w", "s", "d", "p", "t0", "t1", "card", "r", "o", "pg", "ag"], "su.");
      r.obj(o.gr, [], ["baja"], ["card", "r", "t0", "baja", "por"], "gr.");
    },
  },
  cava: {
    claves: [
      "v", "salas", "marcadas", "vetadas", "asiNo", "hitos", "dichos", "nextId", "mudaDia", "arriba", "fuera", "fueraAyer", "enComedor", "intentos",
      "sinLlegar", "tuyas",
    ],
    f: (r, o) => {
      // Las salas (también las de columnas del tramo 2 de la autonomía, `SalaTipo.Columnas`: sus celdas son las
      // casillas donde va cada columna): [id, tipo, z, estado, día, inicio, pide, regla, regla, causa, celdas].
      r.filas(o.salas, [], [10], 11, "salas");
      r.lista(o.marcadas);
      r.filas(o.vetadas, [0]);
      // Autonomía, tramo 1: las marcas tuyas que nadie alcanza [casilla, desde el tick]; `tuyas` es una cuenta.
      r.filas(o.sinLlegar, [0]);
    },
  },
  // El motor de obras (autonomía, tramo 6, systems/obras-grandes.ts): los vetos [casilla, hasta] y cada obra abierta
  // [id, def, quien, etapas, e, sala, piso, paredes, unidad, hecho, total, avance, inicio, rc, rt, rk, fuera, marcadas,
  // parada, cavadas, dicha]: piso, paredes, las casillas de lo que falta (rc, en el orden de rt y rk), fuera y marcadas.
  // Tramo 7: al final de la fila, muros (casillas) y aviso (un tick); "cu" son cuentas por obra, sin casillas.
  "obras-grandes": {
    claves: ["v", "n", "es", "el", "ca", "he", "ve", "tj", "eg", "ob", "cu"],
    f: (r, o) => {
      r.filas(o.ve, [0]);
      r.filas(o.ob, [], [6, 7, 13, 16, 17, 21], 23, "ob");
    },
  },
  // Salas equipadas, parte 1 (systems/salas.ts): las piezas puestas [id, sala, forma, material, grado, escalón, autor,
  // día, casilla] y lo que está en marcha [k, sala, forma, casilla, cambia, desde, material, grado, escalón, autor, día].
  // ok, no, cam y me son salas, ticks, estaciones y personas; ca es [carta, sala]; es, un tick. Parte 2 (FORMAT 2): las
  // dos filas suman al final quién la hizo a su gusto (una persona); la mudanza (k 2) guarda en `forma` el tipo de
  // objeto y en la casilla, adónde va (lo de antes se busca por tipo: no guarda su casilla de origen). Parte 3 (FORMAT
  // 4): la tarea suma al final `tr` (0/1, no es casilla); la cama de madera es una pieza más, en la casilla del jergón.
  salas: {
    claves: ["v", "n", "h", "pz", "tr", "ok", "no", "cam", "me", "ca", "es", "dg"],
    f: (r, o) => {
      // Parte 4 (FORMAT 5): la pieza suma historia, de quién la heredó y un tick (sin casillas; la guardada tiene −1);
      // la tarea suma historia y heredero; dg son salas. Parte 5 (FORMAT 6): las mismas filas (escalones nuevos, sin casillas).
      r.filas(o.pz, [8], [], 13, "pz");
      r.filas(o.tr, [3], [], 15, "tr");
    },
  },
  // De quién es cada marca (autonomía, tramo 1; `GameMap.deSistema`, sim.ts): las casillas marcadas por un sistema, en
  // orden. Renumerar conserva el orden (z, y, x), y al leerlo es un conjunto.
  marcas: {
    claves: ["v", "s"],
    f: (r, o) => {
      r.lista(o.s);
    },
  },
  comercio: {
    claves: ["f", "fav", "hz", "reg", "nunca", "piedra", "noaqui", "tratos", "cargas", "primera", "pc", "st", "cul", "tab", "mu", "agr", "aj", "ped"],
    f: (r, o) => {
      // La piedra del trato: [casilla, estado, tick, palabra, glosa].
      r.filas([o.piedra], [0]);
      r.lista(o.noaqui);
    },
  },
  criaturas: {
    claves: ["f", "av", "ob", "ra", "ve", "ni", "ruta", "paso", "alb", "zah", "toco", "cebo", "sal", "boca", "ri", "ruido", "pr", "en", "pis"],
    f: (r, o) => {
      r.lista(o.ob);
      const ra = o.ra as unknown[];
      if (Array.isArray(ra)) for (let k = 0; k < ra.length; k += 4) ra[k] = r.i(ra[k]);
      const ve = o.ve as unknown[];
      if (Array.isArray(ve)) for (let k = 0; k < ve.length; k += 3) ve[k] = r.i(ve[k]);
      // Nidos: [casilla, tamaño, frente, primer tamborileo, tick, frenado, ...túnel].
      for (const n of (o.ni as unknown[][]) ?? []) {
        if (!Array.isArray(n)) continue;
        n[0] = r.i(n[0]);
        n[2] = r.i(n[2]);
        for (let k = 6; k < n.length; k++) n[k] = r.i(n[k]);
      }
      r.filas([o.zah], [1]);
      r.filas([o.toco], [0]);
      r.filas([o.cebo], [0]);
      o.sal = r.i(o.sal);
      r.filas([o.boca], [0, 2]);
      r.paresPlanos(o.ri);
      r.lista(o.pis);
    },
  },
  grandes: {
    claves: ["f", "g", "nv", "nac", "of", "li", "ra", "caz", "mu", "lt", "hm", "lm", "rn", "en", "ca"],
    f: (r, o) => {
      // La Grande en el mapa: [grande, casilla, boca, hasta, meta, cosas, golpes, cd, refugio, sale, atacada, meta del
      // camino, ...camino casilla por casilla].
      const en = o.en as unknown[];
      if (Array.isArray(en) && en.length >= 12) {
        for (const k of [1, 2, 4, 11]) en[k] = r.i(en[k]);
        for (let k = 12; k < en.length; k++) en[k] = r.i(en[k]);
      }
      const ra = o.ra as unknown[];
      if (Array.isArray(ra)) for (let k = 0; k < ra.length; k += 4) ra[k] = r.i(ra[k]);
      const caz = o.caz as unknown[];
      if (Array.isArray(caz)) for (let k = 1; k < caz.length; k += 2) caz[k] = r.i(caz[k]);
      r.lista(o.mu);
      // Las hogueras encendidas medidas hoy (casillas; solo si hay alguna).
      if (Array.isArray(o.lt)) r.lista(o.lt);
      // Lugares de muerte: la casilla es del mapa de su ciudad (solo se renumera la de esta).
      for (const l of (o.lm as unknown[][]) ?? []) if (Array.isArray(l) && l[2] === r.ciudad) l[3] = r.i(l[3]);
    },
  },
  ruinas: {
    claves: ["f", "r", "p", "h", "n", "t", "l", "c", "o", "s", "x", "xn", "xi", "xb"],
    f: (r, o) => {
      // La salida a mirar una ruina: [ruina, casilla adonde va, quién, hasta].
      if (Array.isArray(o.x)) r.filas([o.x], [1]);
    },
  },
  construir: {
    // FORMAT 3 (autonomía, tramo 2, "Columnas que sostienen"): `co` las columnas en pie y `cm` las marcadas, listas de
    // casillas (solo si las hay). FORMAT 4 (Muros de verdad, parte 5): `er` la era de cada muro y losa [casilla, era].
    claves: ["v", "p", "mm", "mu", "pu", "lo", "gr", "dp", "dm", "ds", "co", "cm", "er"],
    f: (r, o) => {
      r.filas(o.er, [0]);
      r.filas(o.mm, [0]);
      r.lista(o.mu);
      r.lista(o.co);
      r.lista(o.cm);
      r.filas(o.pu, [0]);
      r.filas(o.lo, [0]);
      r.filas(o.gr, [0]);
    },
  },
  elaboracion: {
    claves: [
      "v", "p", "oficio", "usa", "demanda", "usado", "vasijas", "lotes", "tiestos", "nivel", "hitos", "faltaDias", "vaciaDias", "vaciaDicha", "rarasDichas",
      "fosaHasta", "diaAviso", "px", "cinto", "ropa", "odre", "cost", "nombres", "nextNid", "cuerda", "pozales", "encargos", "bancoCard", "bancoNo", "bancoSi",
      "sinBanco", "primeros", "mano", "manoDias", "obrasN", "apr", "aprCard", "aprPar", "aprNo", "mtros", "prueba", "pruebaNo", "of", "ofNo", "lascas",
      "humedoDia", "abrigoDia", "dotacion", "arm", "lib",
    ],
    f: (r, o) => {
      r.filas(o.px, [0]);
      r.filas(o.pozales, [0]);
    },
  },
  enfermeria: {
    claves: ["v", "rec", "env", "ped", "camas", "rincon", "primero", "quiere", "vetos", "asino", "noAntes", "dichos", "m", "e2", "e4", "e6"],
    f: (r, o) => {
      // E4: los enfermos [persona, mal, …, casilla donde está aislado (col. 10), …]; los brotes van por mal. E6: personas y días.
      const e4 = o.e4 as O | undefined;
      if (e4) {
        r.claves(e4, ["e", "inm", "b", "um"], "e4.");
        r.filas(e4.e, [10]);
      }
      if (o.e2) r.claves(o.e2, ["r", "musgo", "tabl", "secs", "dichos"], "e2.");
      if (o.e6) r.claves(o.e6, ["amp", "sang", "muertos", "des", "abierta", "patas", "manos", "cortes", "jabon", "libro", "dados", "dichos"], "e6.");
      r.filas(o.rec, [6]);
      r.filas(o.env, [3]);
      r.filas(o.ped, [1]);
      r.filas(o.camas, [0]);
      r.lista(o.vetos);
    },
  },
  eras: {
    claves: [],
    f: (r, o) => {
      o.fuegoPos = r.i(o.fuegoPos);
    },
  },
  huertos: {
    claves: ["v", "b", "seeds", "materia", "resto", "seedCard", "seedAsked", "seen", "warnDay", "handsDay", "semillero", "hitos", "harvests", "harvested", "seedsUsed", "spoiling"],
    f: (r, o) => {
      r.filas(o.b, [], [0], 28, "b");
      o.semillero = r.i(o.semillero);
    },
  },
  leyes: {
    claves: ["v", "leyes", "pend", "ultimaProp", "rechazo", "rupT", "pleitoUlt", "piedra", "gobVisto", "gobDias", "ciudadVista", "temporada", "castT", "rotos", "stats"],
    f: (r, o) => {
      o.piedra = r.i(o.piedra);
    },
  },
  obras: {
    claves: [
      "v", "obras", "au", "tall", "tallCard", "tallNo", "tallas", "campo", "cama", "slot", "suelo", "corro", "prohibidas", "vetadas", "propias", "enSuelo",
      "dichoDia", "hitos", "sinSitio", "sinCausa", "sinPos", "vuelta", "asiNo", "lejos", "lejosF", "sala", "salaQuien", "salaHoy", "hog", "hogCard", "hogNo",
      "hogNoches", "hogDia", "primera", "cp", "cm", "cj",
    ],
    f: (r, o) => {
      // FORMAT 4 (Muros de verdad, parte 6): `cp` y `cj` listas de casillas (claves de lugar); `cm` [casilla, escalón] plano.
      r.lista(o.cp);
      r.lista(o.cj);
      r.paresPlanos(o.cm);
      const fila = (f: unknown) => r.filas([f], [0], [15, 16], 20, "obras");
      for (const f of (o.obras as unknown[]) ?? []) fila(f);
      if (o.tall) fila(o.tall);
      if (o.hog) fila(o.hog);
      o.campo = r.i(o.campo);
      r.lista(o.cama);
      r.lista(o.prohibidas);
      r.filas(o.vetadas, [0]);
      const v = o.vuelta as O | undefined;
      if (v) {
        r.claves(v, ["ok", "n", "head", "hh", "ho", "hs", "want", "anchor", "fuego", "cap", "cands", "total", "rz", "cr", "m0"], "vuelta.");
        v.anchor = r.i(v.anchor);
        r.filas(v.cands, [0]);
      }
    },
  },
  // Trabajo diario (systems/quehaceres.ts): el polvo por casilla [casilla, polvo, causa]; el desorden y lo último visto
  // del almacén son cuentas.
  quehaceres: {
    claves: ["v", "p", "d", "s", "f"],
    f: (r, o) => {
      r.filas(o.p, [0]);
    },
  },
  // Obras sin piedra (systems/cuidados.ts): el desgaste del suelo [casilla, n] y de las camas [casilla, n]; las piezas
  // van por id de salas.ts, los filos por índice de la elaboración y las salas avisadas por id: no son casillas.
  // Muros de verdad, parte 5 (systems/renovar.ts): las casillas del grupo que se renueva.
  renovar: {
    claves: ["v", "g", "k", "e", "n", "c"],
    f: (r, o) => {
      r.lista(o.g);
    },
  },
  cuidados: {
    claves: ["v", "s", "p", "c", "f", "a"],
    f: (r, o) => {
      r.filas(o.s, [0]);
      r.filas(o.c, [0]);
    },
  },
  // Autonomía, tramo 5 (systems/puestos.ts): el lugar de reunión del rato libre es una casilla; los puestos van por
  // colono (índice), no por casilla.
  puestos: {
    claves: ["v", "d", "p", "c", "r", "l"],
    f: (r, o) => {
      o.r = r.i(o.r);
    },
  },
  plano: {
    claves: ["v", "nucleo", "fuego", "zonas", "vetos", "card", "cardPos", "noNucleo", "hitos", "niveles"],
    f: (r, o) => {
      // Las zonas van en parcelas alrededor del núcleo y los vetos por (nivel, parcela): no son casillas.
      o.nucleo = r.i(o.nucleo);
      o.cardPos = r.i(o.cardPos);
    },
  },
  rarezas: {
    claves: ["f", "cupo", "ultimo", "prodigio", "activos", "pend", "vistos", "personas", "ganchos", "g"],
    f: (r, o) => {
      // Los de guerra (events/rarezas/guerra.ts): personas, clanes y ticks, ninguna casilla.
      if (o.g) r.claves(o.g, ["f", "pend", "sen", "cad", "bat", "cap", "ult", "cai"], "g.");
      r.objs(o.activos, ["l"]);
      r.objs(o.pend, ["l"]);
      r.objs(o.ganchos, ["l"]);
    },
  },
  "sitio-ideal": {
    claves: ["v", "card", "to", "veto", "hc", "hf", "ht", "hv", "hm", "ll", "lv"],
    f: (r, o) => {
      o.to = r.i(o.to);
      o.hf = r.i(o.hf);
      o.ht = r.i(o.ht);
      r.filas(o.hm, [0]);
      r.filas(o.ll, [3]);
    },
  },
  sociedad: {
    claves: [
      "v", "voz", "vozDesde", "vozVia", "vozSuelo", "bajoDias", "ultimoDesafio", "ultimoPedido", "ultimaParte", "temps", "cosas", "nextCosa", "agravios", "animo",
      "pend", "ronda", "bandos", "stats", "credos", "alejaE", "alejaDias", "ultimoCisma", "exigidos", "ritos", "ritoDias", "habla", "eraVista", "extranan",
      "consejoM", "ultimoPide", "rangoDicho",
    ],
    f: (r, o) => {
      // Lo suyo: bancal, pozo y nasa van por casilla; la pieza (3) por su id.
      for (const c of (o.cosas as O[]) ?? []) if (c && typeof c.t === "number" && c.t < 3) c.pos = r.i(c.pos);
      r.objs(o.ritos, ["pos"]);
      o.habla = r.i(o.habla);
    },
  },
  vista: {
    claves: ["v", "otros", "velar", "usos", "cola", "momento", "momentoDia", "seq", "tabla", "tablaN", "tablaDia", "objs", "objDia"],
    f: (r, o) => {
      r.filas(o.otros, [5]);
      r.lista(o.velar);
      r.filas(o.usos, [3]);
      r.filas(o.objs, [1]);
    },
  },

  // ---- Los tramos de las eras (2026-12-25, rama 6c3-remapeo): leídos en el serialize de cada módulo.
  barrios: {
    // barrios/index.ts: los barrios van por rectángulo (x, y: no cambian) y por id; obras [k, casilla, …] y cartas [carta, k, barrio, casilla, …].
    claves: ["v", "dados", "forma", "nextId", "firsts", "barrios", "obras", "cartas"],
    f: (r, o) => {
      r.filas(o.obras, [1], [], 17, "obras");
      r.filas(o.cartas, [3], [], 6, "cartas");
    },
  },
  carros: {
    // carros/index.ts: la despensa, los montones, los vehículos (casilla y destino), los caminos por casilla, las
    // casillas de los atascos, las propuestas y las vías. Su barrio (`barrioDe` de caminos.ts) no depende del ancho.
    claves: ["v", "ab", "dep", "mon", "veh", "next", "cam", "pend", "at", "atc", "prop", "hoy", "ayer", "hacer", "vias", "cr", "tr", "f", "nom", "dc", "ds"],
    f: (r, o) => {
      o.dep = r.i(o.dep);
      r.filas(o.mon, [0], [], 4, "mon");
      r.filas(o.veh, [2, 9], [], 17, "veh");
      r.filas(o.cam, [0]);
      r.filas(o.pend, [0]);
      r.filas(o.atc, [], [1]);
      r.filas(o.prop, [], [1]);
      r.filas(o.vias, [], [0]);
    },
  },
  crianza: {
    // criaturas/crianza.ts: la casa de cada criado (col. 8), corrales de a dos [z, casilla], el velario [casilla, …],
    // la casa pedida de la doma (col. 5), los trabajos de cuidar de a dos [casilla, id] y la carta de la cría [carta, casilla, persona].
    claves: ["f", "cr", "nm", "co", "ve", "dm", "ll", "jc", "ma", "pr", "ca", "cg"],
    f: (r, o) => {
      r.filas(o.cr, [8], [], 12, "cr");
      r.pasos(o.co, 1, 2);
      r.filas([o.ve], [0]);
      r.filas(o.dm, [5], [], 7, "dm");
      r.pasos(o.jc, 0, 2);
      r.filas([o.cg], [1]);
    },
  },
  defensa: {
    // defensa/index.ts (9b): obras, la boca, el campamento y el frente de cada hostil, la boca del choque en curso, las
    // bocas cerradas y el uso de las bocas. El camino de marcha no se guarda: sale de la boca y el borde.
    claves: [
      "f", "dif", "nivel", "armar", "guardia", "fuera", "dentro", "obras", "vistas", "hostiles", "choque", "muertes", "cautivos", "secuelas", "cerradas",
      "caidos", "uso", "usoDesde", "vetos", "victoria", "muertos", "vega", "sig", "hechas", "mh", "rotos",
    ],
    f: (r, o) => {
      r.objs(o.obras, ["pos"], [], ["id", "k", "pos", "e", "t", "card", "causa", "hp", "tranca", "n"], "obras.");
      r.objs(o.hostiles, ["boca", "camp", "frente"], [], [
        "id", "bando", "guerra", "nombre", "razon", "piedra", "mineral", "grupo", "comida", "fase", "t0", "tCamp", "tFase", "borde", "boca", "camp", "frente",
        "card", "postura", "diaChoque", "choques", "dias", "bajas", "llevan", "bestia", "cr", "pl", "dec", "tx", "gr", "n0", "ts", "cv", "nc", "qd",
        "jf", // la guerra, parte 7: el jefe con nombre (sin casillas)
        "fu", "cm", // la guerra, parte 6: la puerta que arde (casilla) y el túnel que les hundimos
      ], "hostiles.");
      // La guerra, parte 3: lo que cada hueste sabe (la boca que buscaba, las bocas vistas, su plan y sus decisiones).
      for (const h of (o.hostiles as O[]) ?? []) {
        creenciaCasillas(r, h.cr, "hostiles.cr.");
        r.obj(h.pl, ["obj"], [], ["plan", "obj", "t", "g"], "hostiles.pl.");
        decisionesCasillas(r, h.dec);
        // La guerra, parte 4: el túnel que cavan (casilla de arriba y la boca) y las bocas donde no se pudo.
        r.obj(h.cv, ["s", "b"], [], ["s", "b", "h", "c", "o"], "hostiles.cv.");
        // La guerra, parte 6: la puerta de madera que arde (la casilla de la boca).
        r.obj(h.fu, ["b"], [], ["b", "h"], "hostiles.fu.");
        r.lista(h.nc);
      }
      r.obj(o.choque, ["boca"], [], ["h", "lance", "max", "donde", "ag", "nos", "caidos", "golpes", "causas", "boca", "mods", "saltaron"], "choque.");
      r.objs(o.cerradas, ["pos"], [], ["pos", "hp", "max", "tile", "pd"], "cerradas.");
      r.filas(o.uso, [0]);
      // La guerra, parte 4: los muros golpeados [casilla, aguante] y los rotos que se levantan de nuevo.
      r.pasos(o.mh, 0, 2);
      r.lista(o.rotos);
    },
  },
  // La guerra, parte 3 (batalla/memoria.ts): lo que recuerda cada pueblo, con las casillas de las bocas que vieron.
  "guerra-memoria": {
    // La guerra, parte 7: `j`, el jefe que recuerda cada pueblo (nombre, carácter, derrotas, lecciones: sin casillas).
    claves: ["f", "m", "j"],
    f: (r, o) => {
      for (const [k, mp] of Object.entries((o.m as Record<string, O>) ?? {})) {
        r.claves(mp, ["t", "ent", "hab", "mir"], `m.${k}.`);
        r.objs(mp.ent, ["p"], [], ENTRADA_VISTA, `m.${k}.ent.`);
      }
    },
  },
  // Peleas, parte 7 (defensa/huellas.ts): [tick, casilla del frente, dónde, golpes, caídos, bajas, quién cedió].
  huellas: { claves: ["v", "h"], f: (r, o) => r.filas(o.h, [1]) },
  dioses: {
    // dioses/estado.ts: la casilla de cada ofensa, la de los efectos (la luz) y los altares profanados [casilla, tinta, hasta].
    claves: [
      "f", "dioses", "racha", "pend", "efectos", "actos", "nextId", "fuegoAyer", "muertos", "apartados", "vistas", "profanados", "feClanes", "hondo", "noche",
      "intemperie", "era", "stats", "nacidos",
    ],
    f: (r, o) => {
      for (const d of (o.dioses as O[]) ?? []) {
        r.claves(d, [
          "espiritu", "origen", "despierto", "dormido", "ofensas", "votos", "ultimoFavor", "ultimoMilagro", "tocado", "dio", "cobro", "pocos", "senal",
          "antojoAnio", "antojos", "avatar", "avatarHasta", "caida", "caidaDia", "templo", "suplica",
        ], "dioses.");
        r.objs(d.ofensas, ["casilla"], [], ["dios", "k", "causa", "dia", "avisoDia", "persona", "casilla", "orden", "id", "n", "arreglo", "card"], "dioses.ofensas.");
      }
      r.objs(o.efectos, ["i"], [], ["k", "dios", "hasta", "i", "e", "causa"], "efectos.");
      r.filas(o.profanados, [0]);
    },
  },
  "edades-rarezas": { claves: ["f", "nx", "ex", "pri", "vis", "sen", "pend", "cad", "hist", "ult", "reg"], f: rarezasEras },
  "industria-rarezas": { claves: ["f", "nx", "ex", "pri", "vis", "sen", "pend", "cad", "hist", "ult", "reg"], f: rarezasEras },
  fuerza: {
    // fuerza/index.ts: obras [k, casilla, …], trazos [k, casillas, hechas, ancla (casilla de agua), guarda] y centros [casilla, r, b].
    claves: ["v", "dados", "obras", "trazos", "centros", "firsts", "crecidaCard", "crecidaAviso", "crecidaLleva", "tormentaCard", "tormentaAviso"],
    f: (r, o) => {
      r.filas(o.obras, [1], [], 15, "obras");
      r.filas(o.trazos, [3], [1], 5, "trazos");
      r.filas(o.centros, [0], [], 3, "centros");
    },
  },
  gremios: {
    // gremios/index.ts: la torre del horno alto, los árboles del monte (el rectángulo va en x, y), la boca del muro con
    // almenas [estado, casilla], la carga [casillas], la nube [casilla, hasta] y el derrumbe [casillas, tick, carta].
    claves: ["v", "dados", "saben", "ayudas", "dicho", "firsts", "n", "alto", "monte", "gremios", "cartas", "almenas", "carga", "nube", "derrumbe", "oido"],
    f: (r, o) => {
      r.obj(o.alto, ["pos"], [], ["est", "pos", "desde", "horas", "hambre", "arboles0", "raleado"], "alto.");
      r.obj(o.monte, [], ["arboles"], ["x0", "y0", "x1", "y1", "arboles", "edades", "cortando", "ultima", "cortes"], "monte.");
      r.filas([o.almenas], [1]);
      r.lista(o.carga);
      r.filas([o.nube], [0]);
      r.filas([o.derrumbe], [], [0]);
    },
  },
  hondo: {
    // hondo/index.ts: las casillas ya aceptadas, las que esperan la carta [casilla, marca], las bocas de brasa y los crujidos [casilla, …].
    claves: ["v", "ab", "cap", "tib", "cr", "ok", "ask", "askCard", "bocas", "cruj"],
    f: (r, o) => {
      r.lista(o.ok);
      r.filas(o.ask, [0]);
      r.filas(o.bocas, [0]);
      r.filas(o.cruj, [0]);
    },
  },
  magia: {
    // magia/estado.ts: las marcas y las propuestas por casilla, los "Aquí no" [casilla, día] y, de MD4, la olla, las
    // charlas y los muertos que no se van [muerto, casilla, hasta]. Los lugares van por su índice en la lista de la semilla
    // (lugares.ts los mide con el tamaño de nacimiento: no se mueven).
    claves: ["f", "aj", "ab", "la", "ma", "lu", "pr", "vi", "na", "pd", "rd", "vd", "ef", "pm", "de", "id", "st", "m4"],
    f: (r, o) => {
      r.objs(o.ma, ["i"], [], ["k", "i", "c", "desgaste", "autor", "dia", "invertida", "id", "vuelta"], "ma.");
      r.objs(o.pr, ["i"], [], ["card", "k", "i", "autor"], "pr.");
      r.filas(o.na, [0]);
      const m4 = o.m4 as O | undefined;
      if (m4) {
        r.claves(m4, ["vasijas", "tomas", "ultimas", "piden", "mudados", "olla", "pedidos", "charlas", "hablaron", "noSeVan", "envejecio"], "m4.");
        r.obj(m4.olla, ["pos"], [], ["autor", "pos", "dia", "k"], "m4.olla.");
        r.objs(m4.charlas, ["pos"], [], ["card", "h", "m", "pos", "ops"], "m4.charlas.");
        r.filas(m4.noSeVan, [1]);
      }
    },
  },
  metal: {
    // metal/index.ts: las carboneras, el horno de fundir y la roca que humea [casilla, hasta].
    claves: [
      "f", "carb", "lenaD", "ling", "mit", "menaU", "grisU", "estU", "estC", "horno", "tanda", "escoria", "tandas", "arb0", "talado", "ralea", "carta",
      "cartaHasta", "gris", "roca", "cuentas", "dicho",
    ],
    f: (r, o) => {
      r.objs(o.carb, ["i"], [], ["i", "inicio", "cuidadaHasta", "lena", "carbonero", "negro"], "carb.");
      o.horno = r.i(o.horno);
      r.filas(o.roca, [0]);
    },
  },
  rayo: {
    // rayo/index.ts: cosas [k, casilla, barrio, g, prio, ancla (casilla de agua), da, on] y las fuentes de cada red. Los
    // barrios son los de 11d (su id) o, fuera de ellos, los de 64 × 64 desde BARRIO_64 (dependen del ancho).
    claves: ["v", "dados", "cosas", "cortes", "avisos", "tormentas", "envidia", "luz", "oscuro", "firsts", "stats", "ultimoSabotaje", "guardadoAntes", "redesF"],
    f: (r, o) => {
      const b = (v: unknown) => (typeof v === "number" && v >= BARRIO_64_RAYO ? BARRIO_64_RAYO + (r.b64(v - BARRIO_64_RAYO) as number) : v);
      r.filas(o.cosas, [1, 5], [], 8, "cosas");
      for (const c of (o.cosas as unknown[][]) ?? []) if (Array.isArray(c)) c[2] = b(c[2]);
      for (const k of ["cortes", "avisos", "oscuro"]) for (const f of (o[k] as unknown[][]) ?? []) if (Array.isArray(f)) f[0] = b(f[0]);
      if (Array.isArray(o.luz)) o.luz = o.luz.map(b);
      r.filas(o.redesF, [], [4]);
    },
  },
  sellado: {
    // sellado/index.ts: obras por casilla y cada cuarto por su casilla clave (al rehacer los cuartos, el estado sigue a la
    // clave vieja que caiga dentro de uno nuevo).
    claves: ["v", "dados", "obras", "cuartos", "desmayo", "firsts", "cardAire", "cardPlanta", "mejorAgua", "mejorAire"],
    f: (r, o) => {
      r.objs(o.obras, ["pos"], [], [
        "k", "pos", "hecha", "tarea", "dueno", "dia", "pct", "abierta", "quien", "fiesta", "horas", "avisada", "cultivo", "enfermo", "sana", "baja", "sube", "on",
        "guardia", "card", "vence", "arriesga",
      ], "obras.");
      r.filas(o.cuartos, [0]);
    },
  },
  sucio: {
    // sucio/index.ts: fuentes de humo y cuencas por casilla, chimeneas [casilla, barrio, hecha], filtros y jaulas, el gas
    // por tramo de 16 × 16 (el bloque) y las vetas que arden. Los barrios: con los de 11d, su id; sin ellos, los de 64 × 64.
    claves: ["v", "dados", "f", "c", "h", "ch", "fi", "ja", "g", "ve", "card", "cardB", "ped", "li", "agr"],
    f: (r, o) => {
      r.filas(o.f, [0]);
      r.filas(o.c, [0]);
      r.filas(o.ch, [0]);
      r.lista(o.fi);
      r.lista(o.ja);
      for (const g of (o.g as unknown[][]) ?? []) if (Array.isArray(g)) g[0] = r.b(g[0]);
      r.filas(o.ve, [0]);
      if (!r.hay.has("barrios")) {
        for (const k of ["h", "ped"]) for (const f of (o[k] as unknown[][]) ?? []) if (Array.isArray(f)) f[0] = r.b64(f[0]);
        for (const c of (o.ch as unknown[][]) ?? []) if (Array.isArray(c)) c[1] = r.b64(c[1]);
        o.cardB = r.b64(o.cardB);
      }
    },
  },
  vapor: {
    // vapor/index.ts: obras por casilla, las líneas [casillas, hechas] y las fumarolas.
    claves: ["v", "dados", "obras", "lineas", "horas", "fumarolas", "firsts", "hullaUsada", "hullaExtra", "coque", "humoDia"],
    f: (r, o) => {
      r.objs(o.obras, ["pos"], [], [
        "k", "pos", "est", "tarea", "dueno", "dia", "pct", "p", "agua", "carga", "fuego", "oxido", "oxAcc", "valv", "silbaH", "fogonero", "aprendiz", "ult",
        "ultSabe", "saca", "avisada", "cuidada", "acc", "sacadas", "marca", "tapada",
      ], "obras.");
      r.filas(o.lineas, [], [0]);
      r.lista(o.fumarolas);
    },
  },
  zonas: {
    // zonas/index.ts: las zonas van por rectángulo (x, y); los destinos, por una casilla del cuarto (la llave).
    claves: ["v", "n", "z", "d"],
    f: (r, o) => {
      r.filas(o.d, [1]);
    },
  },
};

/** La piedra (binario de stoneage.ts): hogueras y animales por casilla, en su lugar. */
function piedra(r: R, buf: ArrayBuffer): ArrayBuffer {
  const out = buf.slice(0);
  const dv = new DataView(out);
  const np = dv.getUint16(6, true);
  let o = 8 + 24 + np;
  const nh = dv.getUint16(o, true);
  o += 2;
  for (let h = 0; h < nh; h++, o += 8) dv.setInt32(o, r.i(dv.getInt32(o, true)) as number, true);
  const nf = dv.getUint16(o, true);
  o += 2;
  for (let k = 0; k < nf; k++, o += 17) dv.setInt32(o + 2, r.i(dv.getInt32(o + 2, true)) as number, true);
  return out;
}

/** Claves conocidas del estado vivo, por objeto registrado. */
const VIVO_CLAVES: Record<string, readonly string[]> = {
  acceso: ["since", "warned", "sample", "hasJobs", "reach", "alive"],
  asignacion: ["tick", "found", "probeCursor", "probeTick", "probeSpent", "one", "mask"],
  colonos: ["capacity", "count", "alive", "tier", "activity", "pos", "hunger", "fatigue", "job", "progress", "nameId", "tierVersion", "freeList"],
  cuadrilla: ["cap", "goal", "since", "fronts", "sites", "siteN", "siteK", "jobCursor", "workerCursor", "stats"],
  "eventos.director": ["traitScore", "traitTick", "believersPct", "dado", "capped"],
  "eventos.encargos": [],
  "eventos.metricas": ["v", "rosterAgent", "rosterPerson", "rosterN", "personAgent", "hungry", "bigRoomSeed", "lastTick", "mapVersion", "lastScan", "dirtyAll", "dirtyLevels", "lastSeq", "lvDug", "lvFarm", "lvStair", "lvExposed", "lvBest", "lvSeed", "bigVanoSeed", "lvVano", "lvVanoSeed"],
  huida: ["home", "fled", "cx", "cy", "minD"],
  mapa: ["size", "version", "changeLog", "changeSeq", "farmSeq", "waterSeq", "tileSeq", "w", "h", "d"],
  personas: [
    "pendingBirth", "pendingArrival", "lonelyTick", "lonelyN", "dugN", "dugDay", "openN", "openVer", "openSeq", "openPg", "openCursor", "lifeBlocked", "agentOf",
    "cellHead", "cellNext", "cellUsed", "cellUsedN", "cand", "bodies", "cultureReady", "goalWeights", "familyTick", "familyCache", "teachBuf",
  ],
  piedra: ["hide", "bone", "fuel", "tools", "cooked", "fauna", "policy", "hearthPos", "hearthFuel", "toolDur", "saidOutTick", "attackYear", "attacksYear", "woundsYear", "cargan", "sinSoplar", "nocheAntes", "soplan", "dN", "dAgent", "dX", "dY", "dZ"],
  recoleccion: ["found", "frozen"],
  sistemas: ["jobs", "extra", "farms", "farmsSurface", "farmsDry", "farmsSurfaceDry", "markSlice", "assignCursor", "forageJobs", "forageUrgent", "forageSaidTick"],
};

/** El estado vivo (vivo.ts): lo que va por casilla se renumera y lo que va por página o celda del mapa se rehace. */
function vivo(r: R, buf: ArrayBuffer): ArrayBuffer {
  const tree = liveTree(buf);
  for (const [n, o] of tree) {
    const conocidas = VIVO_CLAVES[n];
    if (!conocidas) r.falla(`vivo:${n}`);
    r.claves(o, conocidas, `vivo:${n}.`);
  }
  const g = (n: string) => tree.get(n) ?? {};
  r.tipado(g("acceso").sample);
  r.lista(g("acceso").alive);
  r.tipado(g("colonos").pos);
  const cu = g("cuadrilla");
  r.tipado(cu.goal);
  r.tipado(cu.sites);
  const met = g("eventos.metricas");
  met.bigRoomSeed = r.i(met.bigRoomSeed);
  r.tipado(met.lvSeed);
  // Autonomía, tramo 2: el mayor vano sin apoyo (una casilla suya, en total y por nivel); `lvVano` son tamaños.
  met.bigVanoSeed = r.i(met.bigVanoSeed);
  r.tipado(met.lvVanoSeed);
  // Las cuentas por nivel se vuelven a hacer sobre el mapa ancho.
  if ("dirtyAll" in met) met.dirtyAll = true;
  r.tipado(g("huida").home);
  const ma = g("mapa");
  ma.size = r.nuevo;
  ma.w = r.r.W;
  ma.h = r.r.H;
  r.tipado(ma.changeLog);
  const pe = g("personas");
  // La rejilla de vecinos y el recuento por páginas dependen del ancho: se rehacen enteros.
  if ("cellHead" in pe) {
    const { W, H, d } = r.r;
    pe.cellHead = new Int32Array(((W + 3) >> 2) * ((H + 3) >> 2) * d).fill(-1);
    pe.cellUsedN = 0;
  }
  if ("openPg" in pe) {
    pe.openPg = null;
    pe.openVer = -1;
    pe.openCursor = 0;
  }
  r.lista(pe.bodies);
  const pi = g("piedra");
  const fa = pi.fauna as O | undefined;
  if (fa) r.tipado(fa.pos);
  r.lista(pi.hearthPos);
  const cargan = pi.cargan as unknown[] | undefined;
  if (Array.isArray(cargan)) for (let k = 5; k < cargan.length; k += 7) cargan[k] = r.i(cargan[k]);
  r.lista(pi.sinSoplar);
  const re = g("recoleccion");
  re.found = r.i(re.found);
  const si = g("sistemas");
  const jobs = si.jobs as O | undefined;
  if (jobs) r.tipado(jobs.target);
  const ex = si.extra as O | undefined;
  if (ex) {
    for (const p of (ex.paths as unknown[]) ?? []) r.tipado(p);
    r.tipado(ex.pathGoal);
  }
  return liveTreeBytes(tree);
}

const BINARIOS: Record<string, (r: R, buf: ArrayBuffer) => ArrayBuffer> = { piedra, vivo };

/** El bloque "marco" lo rehace el marco al renacer (no pasa por aquí). */
export const LO_HACE_EL_MARCO = "marco";

/**
 * Renumera todos los bloques (los devuelve nuevos; no toca los de entrada). Lanza `NoSeMide` si algo no está en la
 * lista o todavía no se sabe renumerar.
 */
export function renumerarBloques(r: R, blobs: Record<string, ArrayBuffer>): Record<string, ArrayBuffer> {
  const out: Record<string, ArrayBuffer> = {};
  r.ciudad = ciudadActual(blobs["ciudades"]);
  r.hay = new Set(Object.keys(blobs));
  for (const name of Object.keys(blobs).sort()) {
    const buf = blobs[name];
    r.bloque = name;
    if (name === LO_HACE_EL_MARCO) continue;
    if (SIN_CASILLAS.includes(name)) {
      out[name] = buf;
      continue;
    }
    const bin = BINARIOS[name];
    if (bin) {
      out[name] = bin(r, buf);
      continue;
    }
    const def = JSON_BLOQUES[name];
    if (!def) r.falla("(bloque sin anotar)");
    const o = leerJson(buf) as O;
    if (def.claves.length) r.claves(o, def.claves);
    def.f(r, o);
    out[name] = bytesJson(o);
  }
  return out;
}

/** La ciudad mirada (la del mapa que crece), del bloque "ciudades" (0 sin él). */
function ciudadActual(buf: ArrayBuffer | undefined): number {
  if (!buf || buf.byteLength < 8) return 0;
  const dv = new DataView(buf);
  const n = dv.getUint32(4, true);
  try {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as { actual?: unknown };
    return Number.isInteger(o.actual) ? (o.actual as number) : 0;
  } catch {
    return 0;
  }
}

/** Los bloques que la lista conoce (para la prueba). */
export function bloquesConocidos(): string[] {
  return [...SIN_CASILLAS, ...Object.keys(JSON_BLOQUES), ...Object.keys(BINARIOS), LO_HACE_EL_MARCO].sort();
}
