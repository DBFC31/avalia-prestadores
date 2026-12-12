import { describe, expect, it } from "vitest";
import { normalizar, somarDiasUteis } from "../../src/lib/texto.js";

describe("normalizar (busca por nome sem acentos, RF04)", () => {
  it("remove acentos, espaços nas pontas e maiúsculas", () => {
    expect(normalizar("  José CLÓVIS Araújo ")).toBe("jose clovis araujo");
  });
});

describe("somarDiasUteis (prazo de validação, RNF07)", () => {
  it("pula sábado e domingo", () => {
    // sexta-feira 13/11/2026 + 2 dias úteis = terça-feira 17/11/2026
    const r = somarDiasUteis(new Date(2026, 10, 13, 10), 2);
    expect([r.getFullYear(), r.getMonth() + 1, r.getDate()]).toEqual([2026, 11, 17]);
  });

  it("conta dias corridos entre segunda e sexta", () => {
    const r = somarDiasUteis(new Date(2026, 10, 9, 10), 2); // segunda 09/11
    expect(r.getDate()).toBe(11);
  });
});
