/**
 * Fase 10, tramo 10a: el horno de fundir, el fuelle, el molde y la escoria (fichas B5 a B7 de docs/diseno.md).
 *
 * El horno se propone con una carta (echa mucho humo: la colonia pregunta). Una tanda pide mena, leña dormida (y
 * estaño para el bronce), quien sepa fundir y quien pise el fuelle; dura TANDA_H horas echando humo al cuarto, y sale
 * con sus lingotes y un montón más de escoria. El molde junto al agua puede estar mojado y la colada salta (la señal
 * está en su tarjeta antes). Sin estaño, quien sabe "Cobre que huele a ajo" funde la veta gris: humo blanco, y sin
 * tiro, tiemblan las manos.
 */
import type { MetalModule, MetalTanda } from "./index";
import { TICKS_PER_DAY } from "../calendar";
import { TICKS_POR_HORA } from "../guerra/api";
import { Tile } from "../map";
import { vistaOf, OBJ_HORNO_FUNDIR, OBJ_FUELLE, OBJ_MOLDE, OBJ_ESCORIAL, type Objeto } from "../systems/vista";
import { aireOf, HUMO_MOLESTA } from "../systems/aire";
import { JOB_FUNDIR, JOB_SOPLAR } from "../systems/worktypes";
import {
  METAL, TANDA_MENA, TANDA_LENA_DORMIDA, TANDA_ESTANO, TANDA_LINGOTES, TANDA_H, LINGOTES_QUIERE, HUMO_FUNDIR, MOLDE_AGUA,
  MOLDE_SALTA_PM, HUMO_BLANCO_TEMBLOR, FUNDICION_NO_DIAS,
} from "../../content/metal";

const HORA = TICKS_POR_HORA;
const NOMBRE: Record<MetalTanda, string> = { cobre: "cobre", bronce: "bronce", bronce_gris: "bronce gris" };

/** ¿Hay agua a MOLDE_AGUA casillas o menos de la casilla (mismo nivel)? El molde ahí no se seca. */
export function moldeMojado(mo: MetalModule, i: number): boolean {
  const m = mo.sim.map;
  const plane = m.w * m.h;
  const z = Math.floor(i / plane), x = i % m.w, y = Math.floor((i % plane) / m.w);
  for (let yy = Math.max(0, y - MOLDE_AGUA); yy <= Math.min(m.h - 1, y + MOLDE_AGUA); yy++)
    for (let xx = Math.max(0, x - MOLDE_AGUA); xx <= Math.min(m.w - 1, x + MOLDE_AGUA); xx++) if (m.tiles[z * plane + yy * m.w + xx] === Tile.Water) return true;
  return false;
}

/** Qué metal saldría hoy de una tanda, o null (y por qué no, en `falta`). */
function queFundir(mo: MetalModule): { metal: MetalTanda | null; falta: string } {
  const F = METAL.fundicion;
  if (mo.lenaDormida < TANDA_LENA_DORMIDA) return { metal: null, falta: F.faltaLena(mo.lenaDormida, TANDA_LENA_DORMIDA) };
  if (mo.sabe("bronce") && mo.mena() >= TANDA_MENA && mo.estano() >= TANDA_ESTANO && mo.objeto(OBJ_MOLDE)) return { metal: "bronce", falta: "" };
  if (mo.sabe("bronce_gris") && mo.menaGris() >= TANDA_MENA && mo.estano() < TANDA_ESTANO) return { metal: "bronce_gris", falta: "" };
  if (mo.mena() >= TANDA_MENA) return { metal: "cobre", falta: "" };
  return { metal: null, falta: F.faltaMena(mo.mena(), TANDA_MENA) };
}

/** Pone el horno (y el fuelle y el molde a su lado). */
function levantarHorno(mo: MetalModule): void {
  const vi = vistaOf(mo.sim);
  if (!vi) return;
  const h = vi.objeto(OBJ_HORNO_FUNDIR) ?? vi.ponerCerca(OBJ_HORNO_FUNDIR, 4, 8, true);
  if (!h) return;
  mo.horno = h.pos;
  if (!vi.objeto(OBJ_FUELLE)) vi.ponerCerca(OBJ_FUELLE, 1, 2, false, h.pos);
  if (mo.sabe("colada") && !vi.objeto(OBJ_MOLDE)) vi.ponerCerca(OBJ_MOLDE, 1, 2, false, h.pos);
  mo.version++;
}

export function fundirElegir(mo: MetalModule, option: number): void {
  mo.carta = -1;
  if (option === 0) levantarHorno(mo);
  else mo.cartaHasta = mo.sim.tick + FUNDICION_NO_DIAS * TICKS_PER_DAY;
  mo.version++;
}

/** La carta de la fundición: el horno echa mucho humo, así que se pregunta (con su porqué). */
function proponerHorno(mo: MetalModule): void {
  const sim = mo.sim;
  if (mo.carta >= 0 && !sim.cards.some((c) => c.id === mo.carta)) mo.carta = -1; // se fue sola
  if (mo.carta >= 0 || sim.tick < mo.cartaHasta) return;
  if (mo.mena() < TANDA_MENA && mo.menaGris() < TANDA_MENA) return;
  const ps = mo.portadores("fundicion");
  if (!ps.length) return;
  const C = METAL.fundicion.carta;
  const vi = vistaOf(sim);
  const cerca = vi ? vi.hogueraVieja() : -1;
  mo.carta = sim.addCard({ title: C.titulo, text: C.texto(mo.nombre(ps[0])), options: [...C.opciones], gravity: "neutra", personId: ps[0], cause: C.porque, source: "metal:fundicion", lugar: cerca >= 0 ? cerca : undefined, auto: 0 });
  mo.version++;
}

export function fundirHora(mo: MetalModule): void {
  const sim = mo.sim;
  if (!mo.sabe("fundicion")) return;
  const vi = vistaOf(sim);
  if (!vi) return;
  if (mo.horno >= 0 && vi.objetoEn(mo.horno)?.t !== OBJ_HORNO_FUNDIR) {
    mo.horno = -1; // lo quitaron
    mo.tanda = null;
    mo.version++;
  }
  if (mo.horno < 0) {
    proponerHorno(mo);
    return;
  }
  const horno = vi.objetoEn(mo.horno)!;
  if (mo.sabe("colada") && !vi.objeto(OBJ_MOLDE)) vi.ponerCerca(OBJ_MOLDE, 1, 2, false, mo.horno);
  const fuelle = vi.objeto(OBJ_FUELLE);
  const now = sim.tick;
  const jobs = mo.st.jobs;
  let t = mo.tanda;
  if (!t) {
    if (mo.lingotesTotal() >= LINGOTES_QUIERE) return;
    const q = queFundir(mo);
    if (!q.metal) return;
    t = mo.tanda = { metal: q.metal, quien: -1, sopla: -1, inicio: -1, fin: -1 };
    mo.version++;
  }
  if (t.inicio < 0) {
    // Espera a quien funde y a quien sopla.
    if (t.quien < 0 && jobs.jobAt[mo.horno] < 0) jobs.create(mo.horno, JOB_FUNDIR);
    if (fuelle && t.sopla < 0 && jobs.jobAt[fuelle.pos] < 0) jobs.create(fuelle.pos, JOB_SOPLAR);
    if (t.quien < 0 || (fuelle && t.sopla < 0)) return;
    // Lo que se gasta (puede haberse ido en otra cosa mientras se esperaba).
    const q = queFundir(mo);
    if (q.metal !== t.metal) {
      mo.tanda = null;
      mo.version++;
      return;
    }
    mo.lenaDormida -= TANDA_LENA_DORMIDA;
    if (t.metal === "bronce_gris") mo.grisUsada += TANDA_MENA;
    else mo.menaUsada += TANDA_MENA;
    if (t.metal === "bronce") mo.estanoUsado += TANDA_ESTANO;
    t.inicio = now;
    t.fin = now + TANDA_H * HORA;
    vi.ponerN(horno, 1);
    if (fuelle) vi.ponerN(fuelle, 1);
    if (t.metal === "bronce_gris" && mo.unaVez("veta_gris")) {
      sim.say(METAL.fundicion.humoBlanco);
      mo.publicar("veta_gris:abierta", t.quien, mo.horno, METAL.fundicion.humoBlanco);
    }
    mo.version++;
    return;
  }
  // Fundiendo: el humo del cuarto.
  const humo = aireOf(sim)?.humoEn(mo.horno) ?? 0;
  if (humo >= HUMO_MOLESTA && mo.unaVez(`humo:${t.inicio}`)) {
    if (mo.unaVez("humo_aviso")) sim.say(METAL.fundicion.humoAviso("el cuarto"));
    mo.publicar("fundicion:humo", t.quien, mo.horno, METAL.fundicion.humo(humo));
  }
  if (now < t.fin) return;
  terminarTanda(mo, horno, fuelle, humo);
}

function terminarTanda(mo: MetalModule, horno: Objeto, fuelle: Objeto | undefined, humo: number): void {
  const sim = mo.sim;
  const vi = vistaOf(sim)!;
  const t = mo.tanda!;
  let sale = TANDA_LINGOTES;
  // El bronce se cuela en el molde: junto al agua, mojado, la colada puede saltar (la tarjeta del molde lo dice antes).
  const molde = vi.objeto(OBJ_MOLDE);
  if (t.metal === "bronce" && molde && moldeMojado(mo, molde.pos) && mo.rng("metal").int(1000) < MOLDE_SALTA_PM) {
    sale--;
    const msg = METAL.fundicion.moldeMojado(mo.nombre(t.quien));
    sim.say(msg);
    sim.people?.addThought(t.quien, "quemo_colada");
    mo.publicar("colada:molde_mojado", t.quien, molde.pos, METAL.fundicion.moldeMojadoPorque);
  }
  mo.lingotes[t.metal] += sale;
  mo.tandas++;
  mo.escoria++;
  const esc = vi.objeto(OBJ_ESCORIAL) ?? vi.ponerCerca(OBJ_ESCORIAL, 2, 4, false, horno.pos);
  if (esc) vi.ponerN(esc, Math.min(99, mo.escoria));
  vi.ponerN(horno, 0);
  if (fuelle) vi.ponerN(fuelle, 0);
  sim.say(METAL.fundicion.listo(sale, NOMBRE[t.metal], mo.nombre(t.quien)));
  if (mo.unaVez("primer_cobre")) {
    mo.cronica("fundicion:primera", METAL.fundicion.cronicaPrimera(mo.nombreCompleto(t.quien)), t.quien, 2);
    sim.people?.addThought(t.quien, "vio_correr_cobre");
    if (t.sopla >= 0 && t.sopla !== t.quien) sim.people?.addThought(t.sopla, "vio_correr_cobre");
  }
  mo.primeraVez("fundicion", t.quien, horno.pos);
  if (t.metal === "bronce") {
    if (mo.unaVez("primer_bronce")) mo.cronica("bronce:primero", METAL.fundicion.cronicaBronce(mo.nombreCompleto(t.quien)), t.quien, 2);
    mo.primeraVez("bronce", t.quien, molde?.pos ?? horno.pos);
  }
  // El humo blanco sin tiro: a quien lo funde muchas veces le tiemblan las manos.
  if (t.metal === "bronce_gris" && humo >= HUMO_MOLESTA) {
    const n = (mo.gris.get(t.quien) ?? 0) + 1;
    mo.gris.set(t.quien, n);
    if (n === HUMO_BLANCO_TEMBLOR) {
      sim.say(METAL.fundicion.temblor(mo.nombre(t.quien)));
      sim.people?.addThought(t.quien, "manos_tiemblan");
    }
  }
  mo.tanda = null;
  mo.version++;
}

/** Terminó el trabajo del horno: quien sabe fundir queda a cargo; quien no, ayuda y aprende (taller). */
export function fundirTerminar(mo: MetalModule, t: number, a: number): void {
  const tanda = mo.tanda;
  if (!tanda || t !== mo.horno || tanda.inicio >= 0) return;
  const p = mo.sim.agents.nameId[a];
  if (mo.conoce(p, "fundicion")) tanda.quien = p;
  else mo.saber()?.ayudar(p, "fundicion", mo.portadores("fundicion")[0] ?? -1);
  mo.version++;
}

/** Terminó el trabajo del fuelle: quien lo pisa queda soplando, y aprende de quien funde. */
export function soplarTerminar(mo: MetalModule, _t: number, a: number): void {
  const tanda = mo.tanda;
  if (!tanda || tanda.inicio >= 0 || tanda.sopla >= 0) return;
  const p = mo.sim.agents.nameId[a];
  tanda.sopla = p;
  const s = mo.saber();
  if (s && tanda.quien >= 0 && tanda.quien !== p && !mo.conoce(p, "fundicion")) s.ayudar(p, "fundicion", tanda.quien);
  if (s && !mo.conoce(p, "fuelle")) s.ayudar(p, "fuelle", mo.portadores("fuelle")[0] ?? -1);
  mo.version++;
}

export function fundirHumo(mo: MetalModule, out: [number, number][]): void {
  if (mo.tanda && mo.tanda.inicio >= 0 && mo.horno >= 0) out.push([mo.horno, HUMO_FUNDIR]);
}

export function fundirTarjeta(mo: MetalModule, o: Objeto): { titulo: string; texto: string } {
  const F = METAL.fundicion;
  const sim = mo.sim;
  if (o.t === OBJ_FUELLE) {
    const s = mo.tanda && mo.tanda.inicio >= 0 && mo.tanda.sopla >= 0 ? mo.nombre(mo.tanda.sopla) : "";
    return { titulo: METAL.fuelle.titulo, texto: METAL.fuelle.texto(s) };
  }
  if (o.t === OBJ_MOLDE) return { titulo: METAL.molde.titulo, texto: METAL.molde.texto(moldeMojado(mo, o.pos)) };
  if (o.t === OBJ_ESCORIAL) return { titulo: METAL.escorial.titulo, texto: METAL.escorial.texto(mo.escoria) };
  if (!mo.sabe("fundicion")) return { titulo: F.titulo, texto: F.olvidada };
  const guardado = F.guardado(mo.lingotes.cobre, mo.lingotes.bronce, mo.lingotes.bronce_gris, mo.estano(), mo.mena());
  const t = mo.tanda;
  let txt: string;
  if (t && t.inicio >= 0) {
    const h = Math.max(0, Math.ceil((t.fin - sim.tick) / HORA));
    txt = `${F.funde(NOMBRE[t.metal], h, mo.nombre(t.quien), t.sopla >= 0 ? mo.nombre(t.sopla) : "")} ${F.humo(aireOf(sim)?.humoEn(o.pos) ?? 0)}`;
  } else if (t) {
    const falta = t.quien < 0 ? F.faltaFundidor : F.faltaSoplador;
    txt = F.pide(NOMBRE[t.metal], falta);
  } else {
    const q = queFundir(mo);
    txt = F.espera(mo.lingotesTotal() >= LINGOTES_QUIERE ? F.deSobra : q.falta || F.faltaMena(mo.mena(), TANDA_MENA));
  }
  const esc = mo.escoria ? ` ${F.escoria(mo.escoria)}` : "";
  return { titulo: F.titulo, texto: `${txt} ${guardado}${esc}` };
}
