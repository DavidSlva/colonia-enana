// Textos del comercio que usa main.ts (bundle principal): la piedra del trato y "Lo que nunca se da". Aparte de
// comercio.ts, que trae formas.ts y va con los paneles y el núcleo (bundle-1, 2026-12-26). comercio.ts los reexporta.

export const PIEDRA = {
  titulo: "La piedra del trato",
  /** Fantasma: todavía no la levantaron. */
  fantasma: (clan: string | null) => (clan ? `Se acercan forasteros: aquí recibirán a los ${clan}.` : "Se acercan forasteros: aquí los recibirán."),
  hecha: "Aquí se hacen los tratos. Los forasteros acampan al lado y no entran.",
  porque: "Está a la vista de la boca, del lado de donde vienen los clanes, en suelo libre y lejos del fuego y los huertos.",
  levantada: (quien: string) => `${quien} levantó la piedra del trato.`,
  movida: "La piedra del trato se movió.",
  noaqui: "La piedra del trato se fue a otro lado; aquí no la pondrán.",
  noSirve: "Ahí no puede ir la piedra del trato: hace falta suelo libre en la superficie, con lugar alrededor.",
  reubicada: "La piedra del trato quedó tapada: la pusieron en otro lado.",
  cronica: (nombre: string, gloss: string) => `La colonia puso una piedra plana en la ladera para recibir a los de afuera: la llamaron ${nombre} («${gloss}»).`,
  momento: { nombre: "La piedra del trato", tira: (clan: string) => `Los ${clan} tienden sus mantas junto a la piedra` },
};

export const NUNCA = {
  titulo: "Lo que nunca se da",
  hint: "La colonia aparta sola lo que sobra sobre la reserva. Toca una cosa para que nunca entre en un trato.",
  puesto: (t: string) => `🔒 ${t}: nunca entra en un trato.`,
  quitado: (t: string) => `${t} puede volver a darse si sobra.`,
};
