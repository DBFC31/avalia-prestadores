// Testes de unidade das validações compartilhadas entre front e back (pacote shared).
import { describe, expect, it } from "vitest";
import {
  buscaSchema,
  cadastroSchema,
  cpfValido,
  decisaoSchema,
  formatarCpf,
  mascararCpf,
  notaSchema,
  novaAvaliacaoSchema,
  somenteDigitos,
} from "../src/index";

describe("CPF", () => {
  it("aceita CPFs com dígitos verificadores corretos, com ou sem máscara", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224725")).toBe(true);
  });

  it("recusa dígito verificador errado, tamanho errado e sequências repetidas", () => {
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("5299822472")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("")).toBe(false);
  });

  it("mascara o CPF para exibição pública (RNF09)", () => {
    expect(mascararCpf("52998224725")).toBe("***.982.247-**");
    expect(mascararCpf("123")).toBe("***.***.***-**");
  });

  it("formata e limpa CPF", () => {
    expect(formatarCpf("52998224725")).toBe("529.982.247-25");
    expect(somenteDigitos("529.982.247-25")).toBe("52998224725");
  });
});

describe("Nota da avaliação (RN02)", () => {
  it.each([0, 1, 2, 3, 4, 5])("aceita %s", (n) => {
    expect(notaSchema.safeParse(n).success).toBe(true);
  });

  it('aceita a nota em texto, como chega do formulário ("3")', () => {
    expect(notaSchema.parse("3")).toBe(3);
  });

  it.each([6, -1, 2.5, "abc"])("recusa %s (CT08)", (n) => {
    expect(notaSchema.safeParse(n).success).toBe(false);
  });
});

describe("Cadastro (RN01)", () => {
  const valido = { cpf: "529.982.247-25", email: "Ana@Exemplo.com ", senha: "SenhaForte1", consentimentoLGPD: true };

  it("aceita dados válidos e normaliza CPF e e-mail", () => {
    const r = cadastroSchema.parse(valido);
    expect(r.cpf).toBe("52998224725");
    expect(r.email).toBe("ana@exemplo.com");
  });

  it("exige CPF válido, senha de 8+ caracteres e consentimento da LGPD", () => {
    expect(cadastroSchema.safeParse({ ...valido, cpf: "111.111.111-11" }).success).toBe(false);
    expect(cadastroSchema.safeParse({ ...valido, senha: "curta" }).success).toBe(false);
    expect(cadastroSchema.safeParse({ ...valido, consentimentoLGPD: false }).success).toBe(false);
    expect(cadastroSchema.safeParse({ ...valido, email: "nao-e-email" }).success).toBe(false);
  });

  it("mostra mensagens em português", () => {
    const r = cadastroSchema.safeParse({});
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).not.toMatch(/Invalid input|expected string/);
  });
});

describe("Avaliação e decisão", () => {
  it("exige o CPF ou o id do prestador (RN05)", () => {
    const base = { nota: 4, tipoComprovante: "PAGAMENTO" };
    expect(novaAvaliacaoSchema.safeParse(base).success).toBe(false);
    expect(novaAvaliacaoSchema.safeParse({ ...base, prestadorCpf: "529.982.247-25" }).success).toBe(true);
  });

  it("exige motivo de pelo menos 5 caracteres para rejeitar", () => {
    expect(decisaoSchema.safeParse({ decisao: "APROVAR" }).success).toBe(true);
    expect(decisaoSchema.safeParse({ decisao: "REJEITAR" }).success).toBe(false);
    expect(decisaoSchema.safeParse({ decisao: "REJEITAR", motivo: "Comprovante ilegível" }).success).toBe(true);
  });

  it("interpreta os parâmetros da busca com valores padrão", () => {
    expect(buscaSchema.parse({})).toMatchObject({ q: "", categories: [], minRating: 0, sort: "nota", page: 1 });
    expect(buscaSchema.parse({ categories: "1,3", minRating: "4" })).toMatchObject({ categories: [1, 3], minRating: 4 });
  });
});
