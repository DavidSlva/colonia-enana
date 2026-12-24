/**
 * Del mundo al lugar: `siteAt` traduce una celda a SiteParams (sin generar el mapa local) y `evaluateSite`
 * la resume para el jugador en "Ventajas / Riesgos" (seis aspectos, 0..3), pensado para la pantalla chica:
 * pocas líneas, cada una con su causa en el mundo.
 */
import { Rng } from "../rng";
import { Biome, Geology, waterLevel, windLevel, type SiteParams } from "./site";
import { climateFor, pctOfPermille } from "../systems/clima";
import { faunaPlan, SPECIES, NUM_SPECIES_BASE } from "../systems/fauna";
import { Water, type World, type ClanDef } from "./gen";
import { hash3 } from "./noise";
import {
  ASPECTOS,
  VIENTO_NOMBRE,
  VIENTO_TEXTO,
  ASPECTO_TEXTO,
  ASPECTO_ICONO,
  ASPECTO_LABEL,
  BIOMA_LABEL,
  GEOLOGIA_LABEL,
  GEOLOGIA_TEXTO,
  TEXTO_PUDRE,
  TEXTO_SEQUIA,
  TEXTO_CONSERVA,
  TEXTO_CAVERNAS,
  TEXTO_CLAN_AMIGO,
  TEXTO_CLAN_BELICOSO,
  TEXTO_SOLO,
  SUGERENCIA_LABEL,
  type Aspecto,
} from "../../content/mundo";

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Distancia en celdas (Chebyshev): una celda ≈ un día de camino. */
export const cellDistance = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Distancia (celdas) desde la que un clan puede mandar visitas (world/index.ts). */
export const VISIT_RANGE = 12;

/** Clanes a menos de `radius` celdas, del más cercano al más lejano. */
export function clansNear(world: World, x: number, y: number, radius: number): ClanDef[] {
  return world.clans
    .filter((c) => cellDistance(c.x, c.y, x, y) <= radius)
    .sort((a, b) => cellDistance(a.x, a.y, x, y) - cellDistance(b.x, b.y, x, y) || a.id - b.id);
}

/** Niveles (z) de los estratos de cavernas de la celda (para un mapa de 10 niveles: 4–5, 6–7 y 8). */
function cavernDepthsAt(world: World, x: number, y: number): number[] {
  const n = world.caverns[y * world.w + x];
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push([4, 6, 8][k] + (k < 2 ? hash3(world.seed, x, y, 30 + k) & 1 : 0));
  return out;
}

/** ¿Se puede fundar aquí? No en el agua ni donde ya vive un clan. */
export function canSettle(world: World, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= world.w || y >= world.h) return false;
  const wt = world.water[y * world.w + x];
  if (wt === Water.Mar || wt === Water.Lago) return false;
  return !world.clans.some((c) => c.x === x && c.y === y);
}

/** ¿Hay agua dulce en la celda o al lado (río o lago)? */
function freshWaterAt(world: World, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
      const wt = world.water[ny * world.w + nx];
      if (wt === Water.Rio || wt === Water.Lago) return true;
    }
  return false;
}

/** Peligro 0..100: salvajismo, cavernas, clima duro y clanes belicosos a menos de 6 días. */
export function dangerAt(world: World, x: number, y: number): number {
  const i = y * world.w + x;
  const HARSH = [0, 0, 10, 10, 6, 6, 10];
  let d = (world.savagery[i] * 55) / 100 + world.caverns[i] * 6 + HARSH[world.biome[i]];
  for (const c of world.clans) {
    const dist = cellDistance(c.x, c.y, x, y);
    if (c.warlike && dist <= 6) d += (7 - dist) * 5;
  }
  return clamp(Math.floor(d), 0, 100);
}

/** Parámetros del lugar de la celda (x, y). No genera nada: el mapa local lo arma worldgen.ts. */
export function siteAt(world: World, x: number, y: number): SiteParams {
  const i = y * world.w + x;
  const name = world.regions[world.region[i]]?.name;
  return {
    seed: new Rng(world.seed, `sitio:${x},${y}`).nextU32(),
    biome: world.biome[i] as Biome,
    geology: world.geology[i] as Geology,
    temperature: world.temperature[i],
    rainfall: world.rainfall[i],
    elevation: world.elevation[i],
    cavernDepths: cavernDepthsAt(world, x, y),
    surfaceWater: freshWaterAt(world, x, y),
    life: world.life[i],
    danger: dangerAt(world, x, y),
    worldX: x,
    worldY: y,
    worldSeed: world.seed,
    placeName: name,
  };
}

/** Un aspecto evaluado: nivel 0..3 y su frase. `bueno`: este nivel es una ventaja (si no, un riesgo o neutro). */
export interface AspectNote {
  id: Aspecto;
  icon: string;
  label: string;
  level: number;
  text: string;
}

export interface SiteEval {
  x: number;
  y: number;
  /** "Bosque Callado" (la región) y, si hay, el río. */
  title: string;
  /** "Bosque · Roca metamórfica · 8 °C": una línea. */
  summary: string;
  /** Se puede fundar aquí; si no, `reason` dice por qué. */
  canSettle: boolean;
  reason?: string;
  /** Hasta 3 líneas de cada lado: lo que más pesa primero. */
  advantages: string[];
  risks: string[];
  /** Los seis aspectos, en orden fijo (para una fila de íconos con 0..3 puntos). */
  notes: AspectNote[];
  /** Nombre de la geología y qué significa al excavar. */
  rock: string;
  /** Fase 6b-3: el viento del lugar (`windLevel`, 0..3), el mismo número que usa el tiro de las chimeneas. */
  viento?: { level: number; nombre: string; text: string };
}

/**
 * Fieras que rondan la superficie a lo largo del año en el lugar (decisión "El lugar aprieta"), como en la partida
 * (stoneage.ts, llegadas): las que viven todo el año llegan hasta su tope; las de una estación (el garrón del
 * invierno), una o dos a la vez y solo esa parte del año. Es lo que mide el ⚔️ de la tarjeta.
 */
function beastPressure(site: SiteParams): number {
  const plan = faunaPlan(site, 0, 10);
  let p = 0;
  plan.caps.forEach((cap, sp) => {
    const d = SPECIES[sp];
    // Las criaturas fantásticas (C1) no cuentan aquí: el ⚔ de la tarjeta nombrará la Grande y su escalón (V5, C3);
    // así las sugerencias de lugar y la tarjeta quedan como antes.
    if (sp >= NUM_SPECIES_BASE || cap <= 0 || !d.dangerous || d.cave) return;
    const months = d.seasons.filter(Boolean).length;
    p += months === 4 ? cap : (Math.min(cap, 2) * months) / 4;
  });
  return p;
}

/** Milésimas de comida cruda que se pudren por día, en promedio del año (clima.ts). */
function spoilAverage(site: SiteParams): number {
  const sp = climateFor(site).spoilPermille;
  return Math.round(sp.reduce((a, b) => a + b, 0) / sp.length);
}

/** 🪨 y ⛏️ por geología (Sedimentaria, Ígnea, Metamórfica, Caliza). */
const PIEDRA_GEO = [1, 3, 2, 2];
const MINERAL_GEO = [1, 3, 2, 1];

/**
 * Niveles 0..3 de los seis aspectos de un lugar, a partir de sus parámetros. Agua, frío y peligro salen de las mismas
 * reglas que usa la partida (humedad de los huertos, clima, plan de fauna), para que la tarjeta diga lo que pasa.
 */
export function aspectLevels(site: SiteParams): Record<Aspecto, number> {
  const comida = site.life >= 70 ? 3 : site.life >= 45 ? 2 : site.life >= 25 ? 1 : 0;
  // Piedra y mineral salen solo de la geología, que es lo que decide el subsuelo en worldgen.ts (la altura y el bioma
  // solo cambian las rocas sueltas de la superficie). AUD4-08, medido en 84 lugares de 3 mundos (64×64×10): roca en
  // z = 1..3 sedimentaria 51–53 %, metamórfica 65–67 %, caliza 66–70 %, ígnea 83–84 %; casillas de mena (sin hulla)
  // sedimentaria 817–1083, caliza 1042–1163, metamórfica 1526–1890, ígnea 2351–2586.
  const piedra = PIEDRA_GEO[site.geology] ?? 2;
  const mineral = MINERAL_GEO[site.geology] ?? 2;
  const agua = waterLevel(site);
  // Las clases de clima.ts: frío (≤ 0), templado con invierno helado (≤ 15), invierno suave (≤ 21), sin invierno.
  const t = site.temperature;
  const frio = t <= 0 ? 3 : t <= 15 ? 2 : t <= 21 ? 1 : 0;
  const bp = beastPressure(site);
  const peligro = bp >= 3 ? 3 : bp >= 1.5 ? 2 : bp >= 0.5 ? 1 : 0;
  return { comida, piedra, mineral, agua, frio, peligro };
}

/** Evaluación legible de la celda para elegir dónde fundar. */
export function evaluateSite(world: World, x: number, y: number): SiteEval {
  const site = siteAt(world, x, y);
  const i = y * world.w + x;
  const region = world.regions[world.region[i]];
  const river = world.river[i] >= 0 && world.rivers[world.river[i]].name ? world.rivers[world.river[i]] : null;
  const ok = canSettle(world, x, y);
  const wt = world.water[i];
  if (wt === Water.Mar || wt === Water.Lago) {
    // Mar o lago: nada que evaluar para fundar (antes se resumía con el bioma de la tierra de debajo).
    const kind = wt === Water.Mar ? "Mar" : "Lago";
    return { x, y, title: region?.name ?? kind, summary: `${kind} · ${site.temperature} °C`, canSettle: false, reason: "Es agua: no se puede fundar aquí.", advantages: [], risks: [], notes: [], rock: "" };
  }
  const lv = aspectLevels(site);
  const notes: AspectNote[] = ASPECTOS.map((id) => ({ id, icon: ASPECTO_ICONO[id], label: ASPECTO_LABEL[id], level: lv[id], text: ASPECTO_TEXTO[id][lv[id]] }));
  // Ventajas: recursos en 2–3 y frío/peligro en 0. Riesgos: recursos en 0 (agua en 0–1: los huertos secos rinden
  // menos) y frío/peligro en 2–3.
  const adv: { s: number; t: string }[] = [];
  const risk: { s: number; t: string }[] = [];
  for (const nt of notes) {
    const bad = nt.id === "frio" || nt.id === "peligro";
    if (!bad && nt.level >= 2) adv.push({ s: nt.level, t: nt.text });
    if (!bad && nt.level === 0) risk.push({ s: 3, t: nt.text });
    if (nt.id === "agua" && nt.level === 1) risk.push({ s: 2, t: nt.text });
    if (bad && nt.level >= 2) risk.push({ s: nt.level, t: nt.text });
    if (bad && nt.level === 0) adv.push({ s: 1, t: nt.text });
  }
  // La comida guardada: se pudre rápido con calor y humedad (≥ 3 % por día) o la helada la conserva medio año. La
  // sequía del verano y lo que se pudre van primero entre los riesgos (REV4-03, REV4-06): son lo que más pesa al jugar
  // (en la selva se pudre casi toda la comida; en el desierto el primer verano mata sin huerto junto al agua).
  const clim = climateFor(site);
  if (clim.drought) risk.push({ s: 5, t: TEXTO_SEQUIA });
  const spoil = spoilAverage(site);
  if (spoil >= 30) risk.push({ s: 4, t: TEXTO_PUDRE(pctOfPermille(spoil)) });
  if (clim.cold.filter(Boolean).length >= 2) adv.push({ s: 1, t: TEXTO_CONSERVA });
  if (site.cavernDepths.length) (lv.peligro >= 2 ? risk : adv).push({ s: 1, t: TEXTO_CAVERNAS(site.cavernDepths.length) });
  const near = clansNear(world, x, y, 6).filter((c) => c.x !== x || c.y !== y);
  const warlike = near.find((c) => c.warlike);
  const friend = near.find((c) => !c.warlike);
  if (warlike) risk.push({ s: 2, t: TEXTO_CLAN_BELICOSO(warlike.name) });
  if (friend) adv.push({ s: 2, t: TEXTO_CLAN_AMIGO(friend.name, world.regions[world.region[friend.y * world.w + friend.x]].name) });
  // "Ningún clan cerca" con el radio de las visitas (REV4-10): si no hay ninguno a VISIT_RANGE, no viene nadie.
  if (!clansNear(world, x, y, VISIT_RANGE).some((c) => c.x !== x || c.y !== y)) risk.push({ s: 1, t: TEXTO_SOLO });
  const top = (l: { s: number; t: string }[]) =>
    l
      .map((e, k) => ({ ...e, k }))
      .sort((a, b) => b.s - a.s || a.k - b.k)
      .slice(0, 3)
      .map((e) => e.t);
  return {
    x,
    y,
    title: river ? `${region.name}, junto al ${river.name}` : region.name,
    summary: `${BIOMA_LABEL[site.biome]} · ${GEOLOGIA_LABEL[site.geology]} · ${site.temperature} °C`,
    canSettle: ok,
    reason: ok ? undefined : "Aquí ya vive un clan.",
    advantages: top(adv),
    risks: top(risk),
    notes,
    rock: `${GEOLOGIA_LABEL[site.geology]}: ${GEOLOGIA_TEXTO[site.geology]}`,
    viento: { level: windLevel(site), nombre: VIENTO_NOMBRE[windLevel(site)], text: VIENTO_TEXTO[windLevel(site)] },
  };
}

export interface SiteSuggestion {
  x: number;
  y: number;
  kind: keyof typeof SUGERENCIA_LABEL;
  label: string;
}

/**
 * Tres lugares sugeridos para no tener que revisar el mapa celda por celda: uno tranquilo (comida y agua,
 * poco peligro), uno rico en la roca (mineral y piedra) y un desafío (frío o peligro, con algo que ganar).
 */
export function suggestSites(world: World): SiteSuggestion[] {
  const out: SiteSuggestion[] = [];
  // REV4-09: el desafío alterna según la semilla entre frío, seco y salvaje (antes casi siempre era frío).
  const reto = hash3(world.seed, 0, 0, 41) % 3;
  const score: Record<SiteSuggestion["kind"], (l: Record<Aspecto, number>, s: SiteParams) => number> = {
    tranquilo: (l) => l.comida * 3 + l.agua * 2 + l.piedra - l.peligro * 3 - l.frio * 2,
    rico: (l) => l.mineral * 4 + l.piedra * 2 + l.agua - l.peligro,
    duro: (l, s) =>
      reto === 0
        ? l.frio * 2 + l.peligro * 2 + l.mineral * 2 - (l.comida === 0 ? 3 : 0)
        : reto === 1
          ? (s.rainfall < 25 ? 8 : 0) + l.mineral + l.piedra - l.frio * 2
          : l.peligro * 3 + l.comida + l.mineral - l.frio * 2,
  };
  for (const kind of ["tranquilo", "rico", "duro"] as const) {
    let best = -1;
    let bs = -Infinity;
    for (let y = 0; y < world.h; y++)
      for (let x = 0; x < world.w; x++) {
        if (!canSettle(world, x, y)) continue;
        if (out.some((o) => cellDistance(o.x, o.y, x, y) < 6)) continue;
        // REV4-09: un lugar tranquilo no tiene un clan belicoso a menos de 6 días.
        if (kind === "tranquilo" && world.clans.some((c) => c.warlike && cellDistance(c.x, c.y, x, y) < 6)) continue;
        const site = siteAt(world, x, y);
        const s = score[kind](aspectLevels(site), site) * 64 + (hash3(world.seed, x, y, 40) & 63);
        if (s > bs) {
          bs = s;
          best = y * world.w + x;
        }
      }
    if (best >= 0) out.push({ x: best % world.w, y: (best / world.w) | 0, kind, label: SUGERENCIA_LABEL[kind] });
  }
  return out;
}
