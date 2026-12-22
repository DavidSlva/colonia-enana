/**
 * Fase 6g, tramo 3 (E5 a E8): los oficios que no pasan por la talla. Curtir en la tina (lejos de las camas, por el
 * olor), hilar con el huso en los ratos libres, tejer en el telar de pesas (mantas para las camas) y hacer muebles de
 * madera para los cuartos (suben su calidad por `mueblesHook` de obras.ts). Más la carta del artesano que pide piedra
 * buena (regla 13). Todo va en la pasada del día de la elaboración (una vez por día, sin azar: nada mueve los flujos de
 * la calidad ni de la comida) y su estado en el bloque "elaboracion" (FORMAT 4).
 *
 * Lo que se gasta es lo que sobra: pieles desde tres más las que se guardan para los mayores (`pielPiso`; queda una
 * para el odre), leña desde 30 haces (la hoguera tiene
 * prioridad), y nada de piedra ni de comida.
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { stoneAgeOf } from "../systems/stoneage";
import { obrasOf, ObraEstado } from "../systems/obras";
import { ObraTipo } from "../../content/obras";
import { vistaOf, OBJ_TINA, OBJ_TELAR, OBJ_MUEBLE, OBJ_BANCO, type Objeto } from "../systems/vista";
import { SKILL_ARTESANIA as ARTESANIA } from "../systems/worktypes";
import { FORMAS, Forma, MAT_MADERA, MAT_CUERO, MAT_TELA, MATERIALES, MATERIALES as MATS, MUEBLES, OFICIOS } from "../../content/formas";
import { gradoDe6 } from "./calidad";
import { FLAG_CURTE, FLAG_ABARCAS, FLAG_TELA } from "../protocol";
import { MUEBLE, firstName, type Elaboracion } from ".";

/** Días en la tina; pieles desde las que se curte (queda una); leña que sobra; tope de ovillos, de telas y muebles. */
export const TINA_DIAS = 4, TINA_DESDE = 3, LENA_SOBRA = 30, HILO_MAX = 40, TELA_OVILLOS = 4, MUEBLES_MAX = 12;
/** Cada cuántos días sale un mueble, cuánta leña lleva, y el radio del olor de la tina. */
export const MUEBLE_DIAS = 3, MUEBLE_LENA = 3, OLOR_R = 4;
/** Artesanía desde la que se pide piedra buena (carta) y cuánto se espera si se dice que no. */
export const CARTA_MAT_NIVEL = 8, CARTA_MAT_NO = TICKS_PER_DAY * 112;
/** Telas de repuesto que se tejen además de una manta por cama (arreglos f7: no se tejen mantas de más). */
export const TELA_REPUESTO = 2;
/** Hitos de los oficios (bits de `ofHitos`). */
const H_CUERO = 1, H_HILO = 2, H_TELA = 4, H_MESA = 8;

/** El estado de los oficios (vive en Elaboracion y se guarda con su bloque). */
export class EstadoOficios {
  tinaN = 0;
  tinaHasta = 0;
  cuero = 0;
  hilo = 0;
  tela = 0;
  mantas = 0;
  /** Quién hiló, tejió o hizo un mueble hoy (para la ficha y la tarjeta); -1 nadie. */
  hila = -1;
  teje = -1;
  carpintero = -1;
  muebleDias = 0;
  hechos = 0;
  ofHitos = 0;
  cartaMat = -1;
  cartaPid = -1;
  cartaNo = new Map<number, number>();
  /** Ficha G32: quien cuida la tina mientras hay pieles adentro (lleva el delantal); -1 nadie. */
  curte = -1;

  toJSON(): number[] {
    return [this.tinaN, this.tinaHasta, this.cuero, this.hilo, this.tela, this.mantas, this.hila, this.teje, this.carpintero, this.muebleDias, this.hechos, this.ofHitos, this.cartaMat, this.cartaPid, this.curte];
  }
  fromJSON(v: unknown, no: unknown): void {
    const a = Array.isArray(v) ? v : [];
    const n = (i: number, d = 0) => (Number.isInteger(a[i]) ? (a[i] as number) : d);
    this.tinaN = n(0);
    this.tinaHasta = n(1);
    this.cuero = n(2);
    this.hilo = n(3);
    this.tela = n(4);
    this.mantas = n(5);
    this.hila = n(6, -1);
    this.teje = n(7, -1);
    this.carpintero = n(8, -1);
    this.muebleDias = n(9);
    this.hechos = n(10);
    this.ofHitos = n(11);
    this.cartaMat = n(12, -1);
    this.cartaPid = n(13, -1);
    this.curte = n(14, -1);
    this.cartaNo.clear();
    if (Array.isArray(no)) for (const r of no) if (Array.isArray(r) && r.length >= 2) this.cartaNo.set(r[0] | 0, r[1] | 0);
  }
  noJSON(): number[][] {
    return [...this.cartaNo.entries()].sort((x, y) => x[0] - y[0]);
  }
}

/** Adultos vivos y detallados, en orden de ranura. */
function adultos(sim: Sim): number[] {
  const ag = sim.agents;
  const pp = sim.people;
  const out: number[] = [];
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
    if (pp?.lifeStage && pp.lifeStage(ag.nameId[a]) === 0) continue;
    out.push(a);
  }
  return out;
}

/** El de más artesanía (desempate por ranura), o -1. */
function mejorArtesano(sim: Sim, ads: number[]): number {
  const pp = sim.people;
  let best = -1, bn = -1;
  for (const a of ads) {
    const n = pp ? pp.skillLevel(sim.agents.nameId[a], ARTESANIA) : 0;
    if (n > bn) {
      bn = n;
      best = a;
    }
  }
  return best;
}

/** Quien descansa hoy (Idle), rotando con el día para que no sea siempre el mismo; si nadie, -1. */
function ocioso(sim: Sim, ads: number[], day: number): number {
  if (!ads.length) return -1;
  for (let j = 0; j < ads.length; j++) {
    const a = ads[(day + j) % ads.length];
    if (sim.agents.activity[a] === Activity.Idle) return a;
  }
  return -1;
}

const lejos = (sim: Sim, p: number, q: number, r: number): boolean => {
  const m = sim.map;
  return m.zOf(p) !== m.zOf(q) || Math.max(Math.abs(m.xOf(p) - m.xOf(q)), Math.abs(m.yOf(p) - m.yOf(q))) > r;
};

/** La pasada del día de los oficios (E5 a E8 y la carta de piedra buena). */
export function oficiosDia(e: Elaboracion): void {
  const sim = e.sim;
  const o = e.of;
  const sa = stoneAgeOf(sim);
  const vi = vistaOf(sim);
  if (!sa || !vi) return;
  const day = Math.floor(sim.tick / TICKS_PER_DAY);
  const ads = adultos(sim);
  const best = mejorArtesano(sim, ads);
  const bestPid = best >= 0 ? sim.agents.nameId[best] : -1;
  o.hila = o.teje = o.carpintero = -1;
  // E5 · la tina.
  if (e.sabe("cuero")) {
    // Las pieles que se guardan para los mayores donde hiela (pielPiso) no van a la tina.
    const piso = e.pielPiso();
    let tina: Objeto | null = vi.objeto(OBJ_TINA) ?? null;
    if (!tina && sa.hide >= TINA_DESDE + piso) tina = vi.ponerCerca(OBJ_TINA, 6, 10, false);
    if (tina) {
      if (o.tinaN > 0 && sim.tick >= o.tinaHasta) {
        o.cuero += o.tinaN;
        o.tinaN = 0;
        // Ficha G32: saca el cuero quien cuidó la tina (si sigue entre los adultos); si no, el de más artesanía.
        const quien = o.curte >= 0 && ads.some((x) => sim.agents.nameId[x] === o.curte) ? o.curte : bestPid;
        o.curte = -1;
        if (!(o.ofHitos & H_CUERO) && quien >= 0) {
          o.ofHitos |= H_CUERO;
          vistaOf(sim)?.momentoOtro("cuero", "Primer cuero curtido", OFICIOS.momentoCuero(firstName(sim, quien)), quien, tina.pos);
          sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: quien, s: "pieza:oficio:cuero", x: OFICIOS.cronicaCuero(sim.names[quien] ?? "Alguien") });
        }
      } else if (o.tinaN === 0 && sa.hide >= TINA_DESDE + piso) {
        const n = Math.min(3, sa.hide - 1 - piso);
        sa.hide -= n;
        o.tinaN = n;
        o.tinaHasta = sim.tick + TINA_DIAS * TICKS_PER_DAY;
        // Ficha G32: la cuida quien descansa hoy (corrido un puesto del huso) o el de más artesanía; lleva el delantal.
        const c = ocioso(sim, ads, day + 1);
        o.curte = c >= 0 ? sim.agents.nameId[c] : bestPid;
      }
      vi.ponerN(tina, o.tinaN);
      // El olor: quien duerme cerca de la tina lo siente (un radio fijo, mirado una vez por día).
      const ob = obrasOf(sim);
      if (ob)
        for (const a of ads) {
          const c = ob.camaDe(a);
          if (c >= 0 && !lejos(sim, c, tina.pos, OLOR_R)) sim.people?.addThought(sim.agents.nameId[a], "olor_tina");
        }
    }
  }
  // E6 · el huso, en los ratos libres (de la fibra que sobra: un haz da dos ovillos).
  if (e.sabe("hilo") && sa.fuel > LENA_SOBRA && o.hilo < HILO_MAX) {
    const a = ocioso(sim, ads, day);
    if (a >= 0) {
      sa.fuel--;
      o.hilo += 2;
      o.hila = sim.agents.nameId[a];
      if (!(o.ofHitos & H_HILO)) {
        o.ofHitos |= H_HILO;
        vistaOf(sim)?.momentoOtro("hilo", "Primer ovillo", OFICIOS.momentoHilo(firstName(sim, o.hila)), o.hila, sim.agents.pos[a]);
      }
    }
  }
  // E7 · el telar de pesas: cuatro ovillos, una tela; la tela va a las camas como manta.
  if (e.sabe("tela")) {
    let telar: Objeto | null = vi.objeto(OBJ_TELAR) ?? null;
    if (!telar && o.hilo >= TELA_OVILLOS) telar = vi.ponerCerca(OBJ_TELAR, 2, 5, true);
    let tejio = 0;
    // Se teje para las camas que faltan y una o dos de repuesto, no más (las de una cama quitada vuelven aquí).
    const camasHoy = obrasOf(sim)?.lugaresDormir() ?? 0;
    if (telar && o.hilo >= TELA_OVILLOS && best >= 0 && o.tela + o.mantas < camasHoy + TELA_REPUESTO) {
      o.hilo -= TELA_OVILLOS;
      o.tela++;
      o.teje = bestPid;
      tejio = 1;
      if (!(o.ofHitos & H_TELA)) {
        o.ofHitos |= H_TELA;
        vistaOf(sim)?.momentoOtro("tela", "Primera tela", OFICIOS.momentoTela(firstName(sim, bestPid)), bestPid, telar.pos);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: bestPid, s: "pieza:oficio:tela", x: OFICIOS.cronicaTela(sim.names[bestPid] ?? "Alguien") });
      }
    }
    if (telar) vi.ponerN(telar, tejio);
    const camas = camasHoy;
    if (o.tela > 0 && o.mantas < camas) {
      o.tela--;
      o.mantas++;
    }
  }
  // E8 · un mueble cada tres días para el primer cuarto con camas que no tiene ninguno cerca.
  if (e.sabe("muebles_madera") && sa.fuel > LENA_SOBRA + MUEBLE_LENA && ++o.muebleDias >= MUEBLE_DIAS) {
    o.muebleDias = 0;
    hacerMueble(e, ads, day);
  }
  // Regla 13: la carta del artesano que pide piedra buena (una por persona y por año; Sí sola).
  cartaMaterial(e, ads);
}

/** Cuántos muebles hay en el mapa. */
function mueblesEnMapa(e: Elaboracion): number {
  let n = 0;
  for (let k = 0; k < e.n; k++) if (e.holder[k] === MUEBLE && e.forma[k] >= Forma.Mesa) n++;
  return n;
}

export function hacerMueble(e: Elaboracion, ads: number[], day: number): void {
  const sim = e.sim;
  const vi = vistaOf(sim);
  const ob = obrasOf(sim);
  const sa = stoneAgeOf(sim);
  if (!vi || !ob || !sa || mueblesEnMapa(e) >= MUEBLES_MAX) return;
  // El cuarto: la cama de alguien sin mueble a tres casillas.
  let cama = -1;
  for (const a of ads) {
    const c = ob.camaDe(a);
    if (c < 0) continue;
    let tiene = false;
    for (let k = 0; k < e.n && !tiene; k++) if (e.holder[k] === MUEBLE && e.forma[k] >= Forma.Mesa && e.sitio[k] >= 0 && !lejos(sim, c, e.sitio[k], 3)) tiene = true;
    if (!tiene) {
      cama = c;
      break;
    }
  }
  if (cama < 0) return;
  // El carpintero: quien descansa hoy con más artesanía (si nadie descansa, se espera).
  let a = -1, an = -1;
  for (const x of ads) {
    if (sim.agents.activity[x] !== Activity.Idle) continue;
    const n = sim.people ? sim.people.skillLevel(sim.agents.nameId[x], ARTESANIA) : 0;
    if (n > an) {
      an = n;
      a = x;
    }
  }
  if (a < 0) a = ocioso(sim, ads, day);
  if (a < 0) return;
  const pos = vi.ponerCerca(OBJ_MUEBLE, 1, 3, true, cama);
  if (!pos) return;
  const pid = sim.agents.nameId[a];
  const f = MUEBLES[e.of.hechos % MUEBLES.length];
  sa.fuel -= MUEBLE_LENA;
  // Los puntos de siempre (regla 5): en el cuarto, sin taller (lugar −2) y con la azuela de piedra (0).
  const pts = e.puntos(pid, 0, -2, MATS[MAT_MADERA].puntos, FORMAS[f].fam);
  const g = gradoDe6(pts);
  const k = e.nueva(f, MAT_MADERA, g, pts, pid, 0, -1);
  e.holder[k] = MUEBLE;
  e.sitio[k] = pos.pos;
  vi.ponerN(pos, f * 8 + g);
  e.of.hechos++;
  e.of.carpintero = pid;
  e.sumarCostumbre(pid, FORMAS[f].fam);
  if (f === Forma.Mesa && !(e.of.ofHitos & H_MESA)) {
    e.of.ofHitos |= H_MESA;
    vi.momentoOtro("mesa", "Primera mesa", OFICIOS.momentoMesa(firstName(sim, pid)), pid, pos.pos);
  }
  e.hito(k, a, pos.pos);
  e.version++;
}

/** Regla 13: quien tiene oficio (artesanía 8 o más) y talla con piedra común pide la buena cuando sale (carta). */
function cartaMaterial(e: Elaboracion, ads: number[]): void {
  const sim = e.sim;
  const o = e.of;
  if (o.cartaMat >= 0) {
    if (!sim.cards.some((c) => c.id === o.cartaMat)) o.cartaMat = -1;
    return;
  }
  // ¿Salió alguna piedra escogida?
  let rara = -1;
  for (let i = 0; i < MATERIALES.length; i++) if (MATERIALES[i].escogido && (sim.mined[MATERIALES[i].mat] ?? 0) > 0) { rara = i; break; }
  if (rara < 0 || !sim.people) return;
  for (const a of ads) {
    const pid = sim.agents.nameId[a];
    const n = sim.people.skillLevel(pid, ARTESANIA);
    if (n < CARTA_MAT_NIVEL || sim.tick < (o.cartaNo.get(pid) ?? 0)) continue;
    const who = firstName(sim, pid);
    o.cartaPid = pid;
    o.cartaMat = sim.addCard({
      title: OFICIOS.cartaMaterial(who),
      text: OFICIOS.cartaMaterialTexto(who, MATERIALES[rara].nombre),
      options: OFICIOS.cartaMaterialOpciones.slice(),
      personId: pid,
      gravity: "buena",
      cause: OFICIOS.cartaMaterialCausa(who, n),
      source: "elab:material",
      auto: 0,
    });
    // Se pide una vez por año, se diga lo que se diga.
    o.cartaNo.set(pid, sim.tick + CARTA_MAT_NO);
    return;
  }
}

/** La respuesta a la carta de piedra buena: un encargo para esa persona con lo mejor que haya. */
export function responderMaterial(e: Elaboracion, option: number): void {
  const sim = e.sim;
  const o = e.of;
  o.cartaMat = -1;
  const pid = o.cartaPid;
  o.cartaPid = -1;
  if (pid < 0 || e.agenteDe(pid) < 0) return;
  const who = firstName(sim, pid);
  if (option === 0) {
    e.encargar(Forma.Pico, -1, pid, true);
    sim.say(OFICIOS.cartaMaterialSi(who, "piedra buena"));
  } else sim.say(OFICIOS.cartaMaterialNo(who));
  e.version++;
}

/**
 * Arreglos f7: la manta de una cama que se quita o se derrumba vuelve a la pila de telas (si no, quedaban más mantas
 * que camas y el telar seguía). Va en `sim.settleHooks` (al final de cada tick y tras cada orden): no hace falta un
 * gancho en obras.ts y leer la partida no la cambia. Barato: solo mira las camas si hay mantas.
 */
export function cuadrarMantas(e: Elaboracion): void {
  const o = e.of;
  if (o.mantas <= 0) return;
  const camas = obrasOf(e.sim)?.lugaresDormir() ?? 0;
  if (o.mantas <= camas) return;
  o.tela += o.mantas - camas;
  o.mantas = camas;
  e.version++;
}

/** Tipos de `oficiosNivel` (siguen a los objetos de vista.ts; el dibujo va en client/hecho-aparte.ts). */
export const OFI_MANTA = 17, OFI_TABLAS = 18;

/**
 * Arreglos f7 (ficha G31): lo de los oficios que se dibuja en el nivel z, de a tres (x, y, tipo): la manta sobre cada
 * cama que la tiene (las primeras camas hechas, en el orden de las obras: fijo) y las tablas secándose junto al banco
 * mientras se junta el próximo mueble. Solo lee.
 */
export function oficiosNivel(e: Elaboracion, z: number): Int16Array {
  const sim = e.sim;
  const m = sim.map;
  const out: number[] = [];
  const o = e.of;
  const ob = obrasOf(sim);
  if (ob && o.mantas > 0) {
    let n = o.mantas;
    for (const c of ob.obras) {
      if (n <= 0) break;
      if (c.estado !== ObraEstado.Hecha || (c.tipo !== ObraTipo.Jergon && c.tipo !== ObraTipo.Nicho)) continue;
      n--;
      if (m.zOf(c.pos) === z) out.push(m.xOf(c.pos), m.yOf(c.pos), OFI_MANTA);
    }
  }
  if (o.muebleDias > 0 && e.sabe("muebles_madera")) {
    const b = vistaOf(sim)?.objeto(OBJ_BANCO);
    if (b && m.zOf(b.pos) === z) out.push(m.xOf(b.pos), m.yOf(b.pos), OFI_TABLAS);
  }
  return Int16Array.from(out);
}

/** Lo que suman los muebles y las mantas a la calidad de un cuarto (gancho de obras.ts). */
export function mueblesDe(e: Elaboracion, tiles: Int32Array, camas: number): [number, string][] | null {
  const sim = e.sim;
  const vi = vistaOf(sim);
  let out: [number, string][] | null = null;
  if (vi && e.n > 0) {
    const nombres: string[] = [];
    for (let j = 0; j < tiles.length; j++) {
      const obj: Objeto | undefined | null = vi.objetoEn(tiles[j]);
      if (!obj || obj.t !== OBJ_MUEBLE) continue;
      const f = obj.n >> 3;
      const nm = FORMAS[f]?.nombre;
      if (nm && !nombres.includes(nm)) nombres.push(nm);
    }
    if (nombres.length) (out ??= []).push([Math.min(2, nombres.length), OFICIOS.calidadMuebles(nombres.slice(0, 2).join(" y "))]);
  }
  if (camas > 0 && e.of.mantas > 0) {
    const total = obrasOf(sim)?.lugaresDormir() ?? 0;
    if (total > 0 && e.of.mantas >= total) (out ??= []).push([1, OFICIOS.calidadMantas]);
  }
  return out;
}

/**
 * Ficha G32: lo que lleva puesto el colono `a` (persona `pid`) que se dibuja, en bits de A_FLAGS: el delantal de quien
 * cuida la tina mientras hay pieles adentro, las abarcas del abrigo de cuero curtido y el abrigo de tela. Solo lee.
 */
export function vestido(e: Elaboracion, a: number, pid: number): number {
  let f = 0;
  if (e.of.curte === pid && e.of.tinaN > 0) f |= FLAG_CURTE;
  const r = a < e.ropa.length ? e.ropa[a] : -1;
  if (r >= 0) f |= e.mat[r] === MAT_CUERO ? FLAG_ABARCAS : e.mat[r] === MAT_TELA ? FLAG_TELA : 0;
  return f;
}
