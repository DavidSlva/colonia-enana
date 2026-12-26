// Los paneles que no se ven al arrancar, juntos en una parte que main.ts carga con import() (`paneles` en main.ts) y
// precarga en reposo. Regla (CLAUDE.md, Desarrollo): lo que no se ve al arrancar se carga con import(); lo que dibuja
// el primer cuadro (barra, chips, Pendientes, avisos) va en los `*-hud.ts`, que quedan en el bundle principal.
export { renderSociedad } from "./sociedad-ui";
export { renderPueblo } from "./pueblo-ui";
export {
  indiceHtml, relatoHtml, registroHtml, mitosHtml, biografiaHtml, consultaDe, juntarPagina, pedidoRegistro, mismoFiltro, parseMarcador, firstVisible,
  resumenLineas, refFromTap, FILTRO_INICIAL,
} from "./cronica-ui";
export { Sheet, renderColonistList, renderPriorities, renderCard } from "./people-ui";
export { renderTradition, renderPantheon, lifeStoreHtml } from "./lore-ui";
export { renderGrave, graveRows, chapterSummary } from "./grave-ui";
export { placeStoreHtml } from "./world-ui";
export { renderAnimalCard, renderHearthCard, renderStore } from "./stone-ui"; // bundle-1: las tarjetas de la fase 3
export { tileCardHtml, dangerStoreHtml, cavernCardHtml } from "./place-ui";
export { renderTrato, tratoStoreHtml, bindTratoStore, piedraCardHtml } from "./trato-ui";
export { autonomiaHtml, tallerHtml, cuartoHtml } from "./obras-ui";
export { faltaHtml, faltaClic } from "./falta-ui"; // Autonomía, tramo 4: la hoja "Lo que falta"
export { saberPanelHtml, candidatesHtml, learnersHtml, learnerOptions, teacherOf } from "./saber-ui";
export { eraPanelHtml, eraMomentHtml } from "./eras-ui";
export { hechoStoreHtml, bindHechoStore } from "./hecho-ui";
export { renderDioses, tituloDioses } from "./dioses-ui"; // "Magia y dioses", MD1: el panel 🗿 con los dioses
export { bestiarioHtml, tarjetaCriaturaHtml, grandeHtml, sabeDe, crianzaHtml } from "./criaturas-ui"; // 8e (C6): Bestiario y tarjeta de criatura
export { defensaHtml } from "./defensa-ui";
export { crianzaMasHtml } from "./criaturas-ui"; // 8e (C2, vista): dueño, hambre, doma, Armar velario y la galería de la brasilla
export { guerraHtml, choqueHtml } from "./guerra-ui"; // Fase 9, tramo 9f: panel ⚔ Guerra y paz y el aviso del choque
export { heridosHtml, cuartoCurarHtml } from "./enfermeria-ui"; // Enfermería E5: la lista de heridos y el cuarto de curar
export { caidaHtml } from "./caida-ui"; // La colonia que cae: la pantalla de la caída
export { edadesTarjetaHtml, enlazarEdades } from "./edades-ui"; // 10i: la obra de fuerza, el camino, los vehículos y el mercado en la tarjeta de casilla
export { industriaTarjetaHtml, enlazarIndustria, abrirLenteCiudad, refrescarLente, usoDelTrazo } from "./industria-ui"; // 11j: la obra de las eras 7 a 9 en la tarjeta y la lente de la ciudad
