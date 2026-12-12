// CT07 / RNF04: busca em menos de 2 s no percentil 95 com 10.000 prestadores cadastrados.
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "../../src/db/index.js";
import { prestadorCategorias, prestadores } from "../../src/db/schema.js";
import { normalizar } from "../../src/lib/texto.js";
import { api, criarCategorias, limparBanco } from "../apoio.js";

const TOTAL = 10_000;
const NOMES = ["José", "Maria", "Antônio", "Ana", "Francisco", "Rita", "Carlos", "Luiza", "Paulo", "Cláudia", "Pedro", "Juliana"];
const SOBRENOMES = ["Silva", "Santos", "Oliveira", "Souza", "Pereira", "Lima", "Costa", "Ribeiro", "Almeida", "Gomes", "Martins", "Araújo"];

export const resultadoDesempenho: { p95?: number; mediana?: number; maximo?: number } = {};

beforeAll(async () => {
  await limparBanco();
  const cats = await criarCategorias();
  const linhas = Array.from({ length: TOTAL }, (_, i) => {
    const nome = `${NOMES[i % 12]} ${SOBRENOMES[Math.floor(i / 12) % 12]} ${SOBRENOMES[Math.floor(i / 144) % 12]} ${i}`;
    return {
      nome,
      nomeBusca: normalizar(nome),
      cpf: String(10_000_000_000 + i), // CPFs só para volume; a busca por CPF não é medida aqui
      validado: true,
      mediaNotas: (i % 51) / 10,
      totalAvaliacoes: i % 30,
    };
  });
  for (let i = 0; i < TOTAL; i += 1000) {
    const criados = await db.insert(prestadores).values(linhas.slice(i, i + 1000)).returning({ id: prestadores.id });
    await db.insert(prestadorCategorias).values(criados.map((p, j) => ({ prestadorId: p.id, categoriaId: cats[(i + j) % 3].id })));
  }
}, 120_000);

describe("Desempenho da busca (RNF04)", () => {
  it(`CT07: p95 do tempo de resposta < 2 s com ${TOTAL.toLocaleString("pt-BR")} prestadores`, async () => {
    const consultas = [
      { q: "jose" },
      { q: "maria silva" },
      { q: "araujo", sort: "avaliacoes" },
      { categories: "1", minRating: "4" },
      { categories: "1,2", sort: "nome", page: "5" },
      { q: "costa", minRating: "3" },
      {},
      { q: "inexistente" },
    ];
    const tempos: number[] = [];
    for (let rodada = 0; rodada < 25; rodada++) {
      for (const c of consultas) {
        const inicio = performance.now();
        const r = await api().get("/api/providers").query(c);
        tempos.push(performance.now() - inicio);
        expect(r.status).toBe(200);
      }
    }
    tempos.sort((a, b) => a - b);
    const p95 = tempos[Math.floor(tempos.length * 0.95)];
    Object.assign(resultadoDesempenho, { p95, mediana: tempos[Math.floor(tempos.length / 2)], maximo: tempos.at(-1) });
    console.log(
      `CT07: ${tempos.length} buscas, mediana ${resultadoDesempenho.mediana!.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, máximo ${resultadoDesempenho.maximo!.toFixed(1)} ms`,
    );
    expect(p95).toBeLessThan(2000);
  });
});
