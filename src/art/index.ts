/**
 * Arte procedural de Colonia Enana. Todo se genera en código a partir de paletas y semillas: no hay archivos de imagen.
 * Guía de estilo y plan de integración: docs/experiencia/visual.md. Vista previa: art.html.
 *
 * Uso típico en el dibujante:
 *   const atlas = buildAtlas(12, terrainPalette({ z, maxZ: d - 1, season }));
 *   const k = kindOf(tile, z), m = tileMask(tileAt, x, y, z), v = k === Kind.Water ? frame % VARIANTS : variantOf(x, y, z);
 *   const r = atlas.rect(k, m, v); ctx.drawImage(atlas.canvas, r.x, r.y, r.w, r.h, dx, dy, size, size);
 *   const sheet = dwarves.get(seed); const f = sheet.rect(activity, frame, drafted); ...
 */
export * from "./color";
export * from "./palette";
export { Sprite, hash4, rng, valueNoise } from "./sprite";
export { N, E, S, W, VARIANTS, kindOf, autoMask, tileMask, variantOf, faceHeight, paintTile } from "./tiles";
export {
  DWARF_SIZE, HatStyle, BeardStyle, type DwarfLook, type DwarfOptions, dwarfLook, dwarfSprite, Hand, HAND_COUNT, HAND_NAMES, HAND_FRAMES,
} from "./dwarf";
export { CREATURE_SIZE, CREATURE_KINDS, creatureSprite } from "./creatures";
export { ICON_SIZE, ICON_NAMES, type IconName, iconSprite, moodIcon, MARK_NAMES, type MarkName, markSprite } from "./icons";
export {
  type AnyCanvas, type Rect, type TileAtlas, type IconAtlas, type DwarfSheet,
  createCanvas, watchCanvas, canvasEpoch, markCanvasesLost, canvasBlank, putSprite, toImageData, spriteCanvas, buildAtlas, buildIconAtlas, dwarfSheet, DwarfCache, SHEET_ACTIVITIES,
} from "./atlas";
export { MATERIAL_TINT, MATERIAL_TINT_AMOUNT, tintSprite, paintMaterialTile, materialColor, drawnMaterial } from "./materials";
export {
  WORLD_CELL, WorldKind, WORLD_KINDS, WORLD_VARIANTS, WORLD_BANDS, worldCellSprite, worldKindColor, buildWorldTiles, type WorldTiles,
  type WorldIconName, WORLD_ICON_SIZE, worldIconSprite,
} from "./world";
export {
  HUERTO_SIZE, camaSprite, cultivoSprite, malezaSprite, mohoSprite, mosquillaSprite, huertoIconSprite, huertoIconOf, semilleroSprite,
  HUERTO_ICON_NAMES, type HuertoIcon,
} from "./huerto";
