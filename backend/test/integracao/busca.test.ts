// Busca, filtros, ordenação e perfil do prestador (RF04–RF06, RNF09).
import { beforeEach, describe, expect, it } from "vitest";
import { api, criarCategorias, criarPrestador, limparBanco } from "../apoio.js";

let pedreiro: number, eletricista: number, diarista: number;

beforeEach(async () => {
  await limparBanco();
  [pedreiro, eletricista, diarista] = (await criarCategorias()).map((c) => c.id);
});

const buscar = (q: Record<string, string | number>) => api().get("/api/providers").query(q);

describe("Busca (RF04)", () => {
  it("CT05: mostra os homônimos, cada um com o CPF mascarado", async () => {
    await criarPrestador("José Carlos da Silva", [pedreiro]);
    await criarPrestador("José Carlos Pereira", [eletricista]);
    await criarPrestador("Maria Souza", [diarista]);
    const r = await buscar({ q: "José Carlos" });
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(2);
    for (const p of r.body.itens) expect(p.cpf).toMatch(/^\*\*\*\.\d{3}\.\d{3}-\*\*$/);
  });

  it("encontra por parte do nome, sem diferenciar acentos e maiúsculas", async () => {
    await criarPrestador("Antônio Araújo", [pedreiro]);
    expect((await buscar({ q: "antonio" })).body.total).toBe(1);
    expect((await buscar({ q: "ARAU" })).body.total).toBe(1);
  });

  it("encontra pelo CPF completo, com ou sem máscara, mas não por CPF parcial", async () => {
    const p = await criarPrestador("Rita Gomes", [diarista]);
    const formatado = `${p.cpf.slice(0, 3)}.${p.cpf.slice(3, 6)}.${p.cpf.slice(6, 9)}-${p.cpf.slice(9)}`;
    expect((await buscar({ q: p.cpf })).body.itens[0].nome).toBe("Rita Gomes");
    expect((await buscar({ q: formatado })).body.total).toBe(1);
    expect((await buscar({ q: p.cpf.slice(0, 6) })).body.total).toBe(0);
  });

  it("não mostra prestadores ainda não validados (RN05)", async () => {
    await criarPrestador("Prestador Pendente", [pedreiro], { validado: false });
    expect((await buscar({ q: "pendente" })).body.total).toBe(0);
  });

  it("pagina os resultados de 12 em 12", async () => {
    for (let i = 0; i < 15; i++) await criarPrestador(`Pedreiro ${String(i).padStart(2, "0")}`, [pedreiro]);
    const p1 = await buscar({ q: "pedreiro", sort: "nome" });
    const p2 = await buscar({ q: "pedreiro", sort: "nome", page: 2 });
    expect(p1.body).toMatchObject({ total: 15, totalPaginas: 2 });
    expect(p1.body.itens).toHaveLength(12);
    expect(p2.body.itens.map((p: { nome: string }) => p.nome)).toEqual(["Pedreiro 12", "Pedreiro 13", "Pedreiro 14"]);
  });
});

describe("Filtros e ordenação (RF05)", () => {
  beforeEach(async () => {
    await criarPrestador("Ana Pedreira", [pedreiro], { mediaNotas: 4.8, totalAvaliacoes: 3 });
    await criarPrestador("Bruno Pedreiro", [pedreiro], { mediaNotas: 3.5, totalAvaliacoes: 10 });
    await criarPrestador("Carlos Pedreiro e Eletricista", [pedreiro, eletricista], { mediaNotas: 4.2, totalAvaliacoes: 6 });
    await criarPrestador("Dora Eletricista", [eletricista], { mediaNotas: 5, totalAvaliacoes: 1 });
    await criarPrestador("Edu Diarista", [diarista]);
  });

  it("CT06: sem texto, categoria Pedreiro e nota ≥ 4 traz só pedreiros com média ≥ 4", async () => {
    const r = await buscar({ categories: pedreiro, minRating: 4 });
    expect(r.body.itens.map((p: { nome: string }) => p.nome)).toEqual(["Ana Pedreira", "Carlos Pedreiro e Eletricista"]);
  });

  it("aceita várias categorias ao mesmo tempo", async () => {
    const r = await buscar({ categories: `${eletricista},${diarista}` });
    expect(r.body.total).toBe(3);
  });

  it("ordena por nota, por número de avaliações e por nome", async () => {
    const nomes = async (sort: string) =>
      (await buscar({ categories: `${pedreiro},${eletricista}`, sort })).body.itens.map((p: { nome: string }) => p.nome.split(" ")[0]);
    expect(await nomes("nota")).toEqual(["Dora", "Ana", "Carlos", "Bruno"]);
    expect(await nomes("avaliacoes")).toEqual(["Bruno", "Carlos", "Ana", "Dora"]);
    expect(await nomes("nome")).toEqual(["Ana", "Bruno", "Carlos", "Dora"]);
  });

  it("prestador sem avaliações não passa no filtro de nota mínima", async () => {
    const r = await buscar({ categories: diarista, minRating: 1 });
    expect(r.body.total).toBe(0);
  });

  it("lista as categorias para os filtros", async () => {
    const r = await api().get("/api/categories");
    expect(r.body.map((c: { nome: string }) => c.nome)).toEqual(["Diarista", "Eletricista", "Pedreiro"]);
  });
});

describe("Perfil do prestador (RF06)", () => {
  it("devolve média, total, categorias e CPF mascarado", async () => {
    const p = await criarPrestador("Rui Pintor", [pedreiro], { mediaNotas: 4.5, totalAvaliacoes: 2 });
    const r = await api().get(`/api/providers/${p.id}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ nome: "Rui Pintor", mediaNotas: 4.5, totalAvaliacoes: 2, avaliacoes: [] });
    expect(r.body.cpf).not.toContain(p.cpf.slice(0, 3));
  });

  it("responde 404 para prestador inexistente, não validado ou id malformado", async () => {
    const pendente = await criarPrestador("Pendente", [pedreiro], { validado: false });
    expect((await api().get(`/api/providers/${pendente.id}`)).status).toBe(404);
    expect((await api().get("/api/providers/00000000-0000-0000-0000-000000000000")).status).toBe(404);
    expect((await api().get("/api/providers/abc")).status).toBe(404);
  });
});
