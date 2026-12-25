/**
 * Para las pruebas de guardado: convierte el bloque de personas de hoy (formato 4, con la pesca en las columnas por
 * oficio) en uno de formato 3, como lo guardaba una partida de antes de que la pesca fuera oficio (decisión "La pesca
 * por su cuenta"): las columnas skill, xp, passion y used pierden el último dato de cada persona.
 */
import { SAVED_COLUMNS } from "../people/people";
import { SKILLS, SKILLS_BASE } from "../people/api";

const TAM: Record<string, number> = { skill: 1, xp: 4, passion: 1, used: 4 };

export function personasFormato3(buf: ArrayBuffer): ArrayBuffer {
  const dv = new DataView(buf);
  const count = dv.getUint32(8, true);
  const partes: Uint8Array[] = [new Uint8Array(buf.slice(0, 24))];
  let o = 24;
  for (const name of SAVED_COLUMNS) {
    const bytes = dv.getUint32(o, true);
    let datos = new Uint8Array(buf, o + 4, bytes);
    const t = TAM[name];
    if (t) {
      const out = new Uint8Array(count * SKILLS_BASE * t);
      for (let p = 0; p < count; p++) out.set(datos.subarray(p * SKILLS.length * t, (p * SKILLS.length + SKILLS_BASE) * t), p * SKILLS_BASE * t);
      datos = out;
    }
    const cab = new Uint8Array(4);
    new DataView(cab.buffer).setUint32(0, datos.length, true);
    partes.push(cab, datos, new Uint8Array(((datos.length + 3) & ~3) - datos.length));
    o += 4 + ((bytes + 3) & ~3);
  }
  const total = partes.reduce((n, p) => n + p.length, 0);
  const res = new Uint8Array(total);
  let k = 0;
  for (const p of partes) {
    res.set(p, k);
    k += p.length;
  }
  new DataView(res.buffer).setUint32(4, 3, true);
  return res.buffer;
}
