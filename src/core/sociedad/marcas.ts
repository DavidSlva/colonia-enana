/**
 * Fase 7, tramo 2: las marcas de la sociedad en el mapa (`Sociedad.nivel`, de a cuatro: tipo, x, y, dato). Aparte para
 * que la pantalla (src/client/sociedad-draw.ts) las lea sin traer el núcleo.
 *  - MK_HABLA: la piedra del habla; dato 0 respaldo bajo, 1 medio, 2 alto, 3 se disputa la voz.
 *  - MK_RITO: el lugar del rito; dato = credo (0 doctrina, 1 apartado) + 2 si es templo.
 *  - MK_DISPUTA: lo que se pleitea.
 *  - MK_TURNO: los turnos de la ronda junto a un pozo; dato = el turno de hoy (0..2).
 *  - MK_LEYES (tramo 3): la piedra de las leyes; dato = cuántas leyes (1..6) + 8 si es la ley escrita.
 */
export const MK_HABLA = 1, MK_RITO = 2, MK_DISPUTA = 3, MK_TURNO = 4, MK_LEYES = 5;
