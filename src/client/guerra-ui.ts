/**
 * Fase 9, tramo 9f: la pantalla de la guerra ("Fase 9: guerra y diplomacia" de docs/diseno.md, "Con el dedo" y la
 * ficha "9f · El choque de un vistazo"). Se carga con import() desde paneles.ts.
 *  - `guerraHtml(g)`: el panel ⚔ Guerra y paz (Menú → ⚔ Guerra y paz; hoja inferior en el celular, columna en PC). Por
 *    clan, la cara, las ganas con su tramo y sus tres causas ("¿Por qué?"); la guerra si la hay (razón, objetivo, peso
 *    de cada lado, choques) con Pedir la paz y Comprar la paz; treguas y prendas; y abajo la guardia con el botón al
 *    panel 🛡 Defensa. Los botones dicen su acción con `data-guerra` y `data-clan`; main.ts manda `{type: "guerra"}`.
 *    Ofrecer una prenda (un joven se va años) pide un segundo toque.
 *  - `choqueHtml(c)`: el aviso del choque arriba de la vista, para leerlo de un vistazo en el teléfono: dónde y en qué
 *    lance va, quién es quién con las mismas formas que en 3D (◯ dorado los nuestros, ◇ rojo ellos), cuántos quedan de
 *    pie y cuántos cayeron de cada lado, el aguante de cada lado en una barra, quién cayó en el último lance y por qué,
 *    y "¿Por qué?" con las causas (fuerza, lugar, trampas, armas). "Ver" lleva el centro de la vista al frente (pedido
 *    explícito: la cámara nunca se mueve sola).
 */
import type { GuerraView, Objetivo, TramoGanas } from "../core/guerra/api";
import type { ChoqueVista } from "../core/protocol";
import { formatDate } from "../core/calendar";
import { esc } from "./colony-ui";

const TRAMO: Record<TramoGanas, string> = { calma: "en calma", recelo: "nos miran raro", afilan: "afilan hachas", puerta: "en guerra" };
const OBJETIVO: Record<Objetivo, string> = {
  cobrar: "cobrarse lo que dicen que les debemos",
  escarmentar: "escarmentarnos",
  tomar: "tomar lo nuestro",
  liberar: "liberar a los suyos",
  tributo: "sacarnos tributo",
  someter: "someternos",
  socorrer: "socorrer a un aliado",
  comer: "comer",
  guarida: "hacer aquí su guarida",
  tomar_ciudad: "tomar una ciudad",
};
const DONDE: Record<ChoqueVista["donde"], string> = { campo: "en el campo", boca: "en la boca", puerta: "en la puerta" };
const GRADO: Record<"leve" | "grave" | "muerte", string> = { leve: "golpe leve", grave: "cae herido", muerte: "herida de muerte" };
const NIVEL = { pocos: "Pocos", justo: "Lo justo", muchos: "Muchos" } as const;

const barra = (pct: number, clase: string) => `<i class="gu-barra ${clase}" role="img" aria-label="${pct} de 100"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></i>`;

export function guerraHtml(g: GuerraView | null | undefined, ahora = 0): string {
  if (!g || (!g.clanes.length && !g.guerras.length && !g.treguas.length && !g.prendas.length))
    return `<p>Con los vecinos hay calma: nadie tiene ganas de pelear con nosotros.</p><p class="hint">Si alguno empieza a mirarnos raro, aquí verás quién, cuánto y por qué.</p>${guardiaHtml(g)}`;
  const h: string[] = [];
  const enGuerra = new Set(g.guerras.map((w) => (w.contra.k === "clan" ? w.contra.clan : -1)));
  if (g.postura) h.push(`<p class="gu-alerta">⚠ ${esc(g.postura.quienes)} a la puerta: ${g.postura.cuantos}. Decide en su carta.</p>`);
  if (g.guerras.length) {
    h.push(`<h3>⚔ En guerra</h3>`);
    for (const w of g.guerras) {
      const c = w.contra.k === "clan" ? w.contra.clan : -1;
      const [nos, ellos] = w.peso;
      h.push(`<div class="gu-guerra"><p><b>Con ${esc(w.nombre)}</b> <small>desde el ${esc(formatDate(w.desde).replace(/^Día/, "día"))}</small></p>`
        + `<p class="gu-razon">«${esc(w.razon)}». Quieren ${esc(OBJETIVO[w.objetivo] ?? w.objetivo)}.</p>`
        + `<p class="gu-peso">Peso de la guerra${w.choques ? ` (${w.choques} choque${w.choques === 1 ? "" : "s"})` : ""}:</p>`
        + `<p class="ch-lado nos"><i class="ch-forma" aria-hidden="true">◯</i><b>Nosotros</b> ${barra(nos, "nos")}<small>${nos} de 100</small></p>`
        + `<p class="ch-lado ellos"><i class="ch-forma" aria-hidden="true">◇</i><b>Ellos</b> ${barra(ellos, "ellos")}<small>${ellos} de 100</small></p>`
        + `<p class="hint">Con más peso, un lado se cansa y acepta la paz.</p>`
        + (c >= 0 ? `<div class="gu-acc"><button type="button" data-guerra="paz" data-clan="${c}">🕊 Pedir la paz<small>Con los términos de hoy; la aceptan si van perdiendo o están cansados.</small></button>`
          + `<button type="button" data-guerra="comprar" data-clan="${c}">🎁 Comprar la paz<small>Un regalo grande de piedra y mineral les baja las ganas.</small></button></div>` : "")
        + `</div>`);
    }
  }
  const vecinos = g.clanes.filter((c) => !(c.bando.k === "clan" && enGuerra.has(c.bando.clan)));
  if (vecinos.length) {
    h.push(`<h3>Los vecinos</h3><ul class="gu-clanes">`);
    for (const c of vecinos) {
      const id = c.bando.k === "clan" ? c.bando.clan : -1;
      const causas = c.causas.slice(0, 3).map((x) => `<li>${x.p > 0 ? "▲" : "▼"} ${esc(x.frase)} <small>${x.p > 0 ? "+" : ""}${x.p}</small></li>`).join("");
      h.push(`<li class="gu-clan t-${c.tramo}"><p><b>${esc(c.nombre)}</b>: ${esc(TRAMO[c.tramo])} ${barra(c.ganas, "ganas")} <small>${c.ganas} de 100</small></p>`
        + (causas || c.tramo === "calma" ? `<details><summary>¿Por qué?</summary>${causas ? `<ul class="gu-causas">${causas}</ul>` : ""}`
          + (id >= 0 && c.tramo === "calma" ? `<div class="gu-acc"><button type="button" data-guerra="boda" data-clan="${id}">💍 Ofrecer una boda<small>Une los linajes; pide confianza y una era con bodas.</small></button></div>` : "")
          + `</details>` : "")
        + (id >= 0 && c.tramo !== "calma" ? `<div class="gu-acc"><button type="button" data-guerra="comprar" data-clan="${id}">🎁 Mandar un regalo<small>Piedra y mineral: les bajan las ganas.</small></button>`
          + `<button type="button" data-guerra="prenda" data-clan="${id}" data-confirma="1">🤝 Ofrecer una prenda<small>Un joven nuestro va a vivir con ellos unos años.</small></button></div>` : "")
        + `</li>`);
    }
    h.push(`</ul>`);
  }
  if (g.treguas.length || g.prendas.length) {
    h.push(`<h3>Treguas y prendas</h3><ul class="gu-lista">`);
    for (const t of g.treguas) h.push(`<li>🕊 Tregua con ${esc(t.nombre)} hasta el ${esc(fecha(t.hasta, ahora))}.</li>`);
    for (const p of g.prendas)
      h.push(p.nuestra
        ? `<li>🤝 ${esc(p.nombre)} vive con ${esc(nombreDe(g, p.con))} hasta el ${esc(fecha(p.hasta, ahora))}.</li>`
        : `<li>🤝 ${esc(p.nombre)}, de ${esc(nombreDe(g, p.con))}, vive con nosotros hasta el ${esc(fecha(p.hasta, ahora))}. Su faja es de su pueblo.</li>`);
    h.push(`</ul>`);
  }
  h.push(guardiaHtml(g));
  return h.join("");
}

function guardiaHtml(g: GuerraView | null | undefined): string {
  const gu = g?.guardia;
  const linea = gu ? `Guardia: ${NIVEL[gu.nivel]} (${gu.n})${gu.armarATodos ? ", todos armados" : ""}${gu.costo ? `. ${esc(gu.costo.charAt(0).toUpperCase() + gu.costo.slice(1))}` : ""}.` : "";
  return `<h3>La guardia</h3>${linea ? `<p>${linea}</p>` : ""}<div class="gu-acc"><button type="button" data-guerra="defensa">🛡 Defensa<small>Cuántos hacen guardia, armar a todos y las obras de defensa.</small></button></div>`;
}

const fecha = (t: number, _ahora: number) => formatDate(t).replace(/^Día/, "día");
function nombreDe(g: GuerraView, b: GuerraView["prendas"][number]["con"]): string {
  if (b.k !== "clan") return "ellos";
  return g.clanes.find((c) => c.bando.k === "clan" && c.bando.clan === b.clan)?.nombre ?? g.guerras.find((w) => w.contra.k === "clan" && w.contra.clan === b.clan)?.nombre ?? "su clan";
}

/** El aviso del choque (arriba de la vista). `porque`: con las causas abiertas. */
export function choqueHtml(c: ChoqueVista, porque = false): string {
  const nos = c.nos.length - c.caidos.length;
  const ellos = c.ellos.bestia ? c.ellos.nombre : c.ellos.nombre.replace(/^los /i, "Los ");
  const nuestros = c.golpes.filter((g) => g.bando === 0);
  const suyos = c.golpes.filter((g) => g.bando === 1 && g.grado !== "leve").length;
  const peor = nuestros.slice().sort((a, b) => rango(b.grado) - rango(a.grado))[0];
  let ultimo = "";
  if (peor) ultimo = `${esc(peor.nombre.split(" ")[0])}: ${GRADO[peor.grado]}${peor.de ? `, por ${esc(peor.de)}` : ""}${nuestros.length > 1 ? ` y ${nuestros.length - 1} golpe${nuestros.length > 2 ? "s" : ""} más` : ""}.`;
  if (suyos) ultimo += `${ultimo ? " " : ""}Caen ${suyos} de ellos.`;
  if (!ultimo) ultimo = c.lance ? "Nadie cayó en este lance." : "Se miran: empieza el choque.";
  return `<div class="ch-cab"><span class="ch-tit"><b>⚔ Choque ${DONDE[c.donde]}</b><small>lance ${c.lance} de ${c.max}</small></span>`
    + `<span class="ch-bot"><button type="button" data-choque="porque" aria-expanded="${porque}">¿Por qué?</button><button type="button" data-choque="ver" data-x="${c.frente[0]}" data-y="${c.frente[1]}" data-z="${c.frente[2]}">Ver</button></span></div>`
    + `<p class="ch-lado nos"><i class="ch-forma" aria-hidden="true">◯</i><b>Nosotros</b> ${barra(c.aguante[0], "nos")}<small>${nos} de pie${c.caidos.length ? `, ${c.caidos.length} caído${c.caidos.length === 1 ? "" : "s"}` : ""}</small></p>`
    + `<p class="ch-lado ellos"><i class="ch-forma" aria-hidden="true">◇</i><b>${esc(ellos)}</b> ${barra(c.aguante[1], "ellos")}<small>${c.ellos.n} de pie${c.ellos.bajas ? `, ${c.ellos.bajas} caído${c.ellos.bajas === 1 ? "" : "s"}` : ""}</small></p>`
    + `<p class="ch-ult">${ultimo}</p>`
    + (porque ? `<ul class="ch-causas">${(c.causas.length ? c.causas : ["Todavía no chocaron: la fuerza de cada lado se dice en el primer lance."]).map((x) => `<li>${esc(x)}</li>`).join("")}<li>La barra es el aguante: el lado que llega al final cede.</li></ul>` : "");
}
const rango = (g: "leve" | "grave" | "muerte") => (g === "muerte" ? 2 : g === "grave" ? 1 : 0);
