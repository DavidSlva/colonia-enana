/**
 * Fase 6c-3, tajada 3 ("tomar tierra"): la lista de lo que guarda casillas, bloque por bloque (decisión "Fase 6c-3,
 * tajada 3" en docs/decisiones.md, punto 5). Cada entrada renumera su bloque en el lugar con los ayudantes de
 * `Renumera` (remapeo.ts) y vigila lo que no conoce:
 *
 *  - un bloque que no está en la lista (ni en `SIN_CASILLAS`) no deja tomar tierra;
 *  - en los bloques con casillas, una clave de arriba que la entrada no nombra tampoco (alguien agregó un campo: que lo
 *    anote aquí, con sus casillas si las tiene);
 *  - lo que la lista aún no sabe renumerar (un incendio en curso, un mal con brotes…) se pide vacío: mientras esté, la
 *    tierra espera al alba siguiente.
 *
 * Quien agregue un bloque o un campo con casillas lo agrega aquí; `remapeo.test.ts` corre una partida armada y falla si
 * algo de lo guardado no está en la lista.
 */
import { bytesJson, leerJson, type Renumera } from "./remapeo";
import { liveTree, liveTreeBytes } from "../vivo";

type R = Renumera;
type O = Record<string, unknown>;

/** Bloques que no guardan casillas (el guardián los deja pasar tal cual). */
export const SIN_CASILLAS: readonly string[] = [
  "cronica", "eventos", "idioma", "saber", "sitio", "tradicion", "personas", "sistemas", "ciudades",
  // El mundo y lo de fuera: celdas del mundo, clanes y años, nunca casillas del mapa local.
  "mundo", "historia", "historia-sabe", "exterior", "guerra", "campana", "comercio-rutas",
];

/** Pide que el campo esté vacío (lista vacía, null, ausente o −1). */
function vacio(r: R, o: O, k: string): void {
  const v = o[k];
  if (v === undefined || v === null || v === -1) return;
  if (Array.isArray(v) && v.length === 0) return;
  r.falla(k);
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
  caos: {
    claves: ["f", "ar", "ce", "inc", "vi", "fu", "ro", "rn", "hd", "ol", "ul", "be", "rc", "ru", "su", "sc", "se", "sd"],
    f: (r, o) => {
      // Un incendio en curso lleva su frente y su humo por casilla: se espera a que se apague.
      vacio(r, o, "inc");
      r.paresPlanos(o.ar);
      r.paresPlanos(o.ce);
      r.paresPlanos(o.ol);
    },
  },
  cava: {
    claves: ["v", "salas", "marcadas", "vetadas", "asiNo", "hitos", "dichos", "nextId", "mudaDia", "arriba", "fuera", "fueraAyer", "enComedor", "intentos"],
    f: (r, o) => {
      r.filas(o.salas, [], [10], 11, "salas");
      r.lista(o.marcadas);
      r.filas(o.vetadas, [0]);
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
    claves: ["f", "g", "nv", "nac", "of", "li", "ra", "caz", "mu", "hm", "lm", "rn", "en", "ca"],
    f: (r, o) => {
      // La Grande en el mapa lleva su camino casilla por casilla: se espera a que se vaya.
      vacio(r, o, "en");
      const ra = o.ra as unknown[];
      if (Array.isArray(ra)) for (let k = 0; k < ra.length; k += 4) ra[k] = r.i(ra[k]);
      const caz = o.caz as unknown[];
      if (Array.isArray(caz)) for (let k = 1; k < caz.length; k += 2) caz[k] = r.i(caz[k]);
      r.lista(o.mu);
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
    claves: ["v", "p", "mm", "mu", "pu", "lo", "gr", "dp", "dm", "ds"],
    f: (r, o) => {
      r.filas(o.mm, [0]);
      r.lista(o.mu);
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
      "humedoDia", "abrigoDia", "dotacion", "arm",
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
      "hogNoches", "hogDia", "primera",
    ],
    f: (r, o) => {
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
      vacio(r, o, "g");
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
  "eventos.metricas": ["v", "rosterAgent", "rosterPerson", "rosterN", "personAgent", "hungry", "bigRoomSeed", "lastTick", "mapVersion", "lastScan", "dirtyAll", "dirtyLevels", "lastSeq", "lvDug", "lvFarm", "lvStair", "lvExposed", "lvBest", "lvSeed"],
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
