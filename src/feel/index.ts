/**
 * Sensación de juego: un solo punto de entrada.
 *
 *   import { feedback, SnapshotWatcher } from "./feel";
 *   feedback.start();                       // al cargar (desbloquea audio en el primer toque)
 *   feedback.emit("ui.tap", {});            // en cada botón
 *   const watch = new SnapshotWatcher((t, p) => feedback.emit(t, p));
 *   watch.update(snapshot);                 // con cada instantánea del worker
 *   feedback.setView({ x, y, z, halfW, halfH }); feedback.update(dt); feedback.fx.drawCanvas2D(...)
 */
export { feedback, Feedback, EVENTS, EVENT_TYPES, materialOfTile, type FeedbackEvents, type FeedbackType, type View, type Material } from "./feedback";
export { SnapshotWatcher, cardTone, newLogLines } from "./snapshot-events";
export { haptics, Haptics, HAPTIC_PATTERNS, type HapticId } from "./haptics";
export { fx, Fx, type ParticleKind } from "./fx";
export { ease, Tweens, Shake, damp, lerp, clamp01, type Ease } from "./tween";
export { settings, SettingsStore, DEFAULT_SETTINGS, type FeelSettings } from "./settings";
