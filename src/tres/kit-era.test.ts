/**
 * La guerra, parte 8, la vista: lo que lleva cada uno según la era de su lado, su papel y su tiro (kit-era.ts).
 */
import { describe, expect, it } from "vitest";
import { KArma, KCasco, KEscudo, kitDe, kitsDe } from "./kit-era";

const ESCUDOS = 0, LANZAS = 1, HONDEROS = 2, GOLPE = 3, ZAPADORES = 4, CUIDADORES = 5;
const MANO = 0, LANZA = 1, HONDA = 2;

describe("guerra, parte 8 (vista): el kit de cada era", () => {
  it("sin era o en la Piedra Viva no cambia nada: se ve el arma de verdad", () => {
    expect(kitDe(-1, 0, ESCUDOS, MANO, 0)).toBeNull();
    expect(kitDe(0, 1, LANZAS, LANZA, 3)).toBeNull();
  });

  it("el arma de tiro de cada era: honda hasta el Hierro, ballesta, arcabuz y después fusil", () => {
    const tiro = (e: number) => kitDe(e, 0, HONDEROS, HONDA, 0)!.arma;
    expect([1, 2, 3].map(tiro)).toEqual([KArma.Honda, KArma.Honda, KArma.Honda]);
    expect(tiro(4)).toBe(KArma.Ballesta);
    expect(tiro(5)).toBe(KArma.Arcabuz);
    expect([6, 7, 8].map(tiro)).toEqual([KArma.Fusil, KArma.Fusil, KArma.Fusil]);
    // El de ellos que tira (tiro 2 en una escuadra de escudos), igual.
    expect(kitDe(5, 1, ESCUDOS, HONDA, 7)!.arma).toBe(KArma.Arcabuz);
  });

  it("la lanza se vuelve pica en los Gremios y la Pólvora, y fusil con bayoneta en el Vapor", () => {
    expect(kitDe(2, 0, LANZAS, LANZA, 0)!.arma).toBe(KArma.Lanza);
    expect(kitDe(4, 0, LANZAS, LANZA, 0)!.arma).toBe(KArma.Pica);
    expect(kitDe(5, 1, ESCUDOS, LANZA, 0)!.arma).toBe(KArma.Pica);
    expect(kitDe(6, 0, LANZAS, LANZA, 0)!.arma).toBe(KArma.Fusil);
  });

  it("escudo solo con arma de una mano; el muro de escudos, la rodela de bronce, el escudo largo pintado del lado", () => {
    expect(kitDe(1, 0, ESCUDOS, MANO, 0)!.escudo).toBe(KEscudo.Grande);
    expect(kitDe(2, 0, ESCUDOS, MANO, 0)!.escudo).toBe(KEscudo.Rodela);
    const hierro = kitDe(3, 0, ESCUDOS, MANO, 0)!;
    expect(hierro.escudo).toBe(KEscudo.Largo);
    expect(hierro.escudoCol).toBe(-1); // el color del lado
    for (const k of [kitDe(4, 0, LANZAS, LANZA, 0)!, kitDe(5, 0, HONDEROS, HONDA, 0)!, kitDe(6, 0, ESCUDOS, MANO, 0)!, kitDe(3, 0, GOLPE, MANO, 0)!])
      expect(k.escudo).toBe(KEscudo.Nada);
  });

  it("en la misma escuadra de escudos unos llevan lanza y otros no (se alterna por la clave)", () => {
    expect(kitDe(3, 0, ESCUDOS, MANO, 2)!.arma).toBe(KArma.Espada);
    expect(kitDe(3, 0, ESCUDOS, MANO, 3)!.arma).toBe(KArma.Lanza);
    expect(kitDe(4, 1, ESCUDOS, MANO, 3)!.arma).toBe(KArma.Pica);
  });

  it("casco por era, peto con las placas y la armadura cerrada, la radio del cabo; zapadores con pico; cuidadores con lo suyo", () => {
    const cascos = [1, 2, 3, 4, 5, 6, 7, 8].map((e) => kitDe(e, 0, ESCUDOS, MANO, 0)!.casco);
    expect(cascos).toEqual([KCasco.Cuero, KCasco.Cresta, KCasco.Hierro, KCasco.Celada, KCasco.Morrion, KCasco.Plato, KCasco.Acero, KCasco.Cerrado]);
    expect(kitDe(3, 0, ESCUDOS, MANO, 0)!.peto).toBe(0);
    expect(kitDe(4, 0, ESCUDOS, MANO, 0)!.peto).toBeGreaterThan(0);
    expect(kitDe(4, 0, HONDEROS, HONDA, 0)!.peto).toBe(0); // el ballestero va ligero
    expect(kitDe(8, 0, HONDEROS, HONDA, 0)!.peto).toBeGreaterThan(0);
    expect(kitDe(7, 0, ESCUDOS + 8, MANO, 0)!.radio).toBe(true);
    expect(kitDe(6, 0, ESCUDOS + 8, MANO, 0)!.radio).toBe(false);
    expect(kitDe(7, 0, ESCUDOS, MANO, 0)!.radio).toBe(false);
    expect(kitDe(3, 0, ZAPADORES, MANO, 0)!.arma).toBe(KArma.Pico);
    expect(kitDe(3, 0, CUIDADORES, MANO, 0)!.arma).toBe(KArma.Real);
  });

  it("de la foto: cada lado con su era, por clave; sin `er` o sin `kit`, nada; la misma foto no se recalcula", () => {
    expect(kitsDe(undefined).size).toBe(0);
    expect(kitsDe({ kit: [1, 0, 0, 0] }).size).toBe(0);
    const foto = { er: [3, 5], kit: [4, 0, LANZAS, LANZA, -8, 1, ESCUDOS, HONDA, 9, 0, CUIDADORES, MANO] };
    const m = kitsDe(foto);
    expect(m.get(4)!.arma).toBe(KArma.Lanza);
    expect(m.get(4)!.era).toBe(3);
    expect(m.get(-8)!.arma).toBe(KArma.Arcabuz);
    expect(m.get(-8)!.lado).toBe(1);
    expect(kitsDe(foto)).toBe(m);
    // La Piedra Viva no pone kit (lo de antes).
    expect(kitsDe({ er: [0, 4], kit: [4, 0, LANZAS, LANZA, -8, 1, ESCUDOS, HONDA] }).has(4)).toBe(false);
  });
});
