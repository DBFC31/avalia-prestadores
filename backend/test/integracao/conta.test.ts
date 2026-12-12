// Exclusão de conta e LGPD (RF11, RNF09).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { avaliacoes, comprovantes, usuarios } from "../../src/db/schema.js";
import { api, arquivosEnviados, criarAdmin, criarCategorias, criarCliente, criarPrestador, enviarAvaliacao, limparBanco } from "../apoio.js";

vi.mock("../../src/lib/email.js", () => ({ enviarEmail: vi.fn(async () => {}) }));

beforeEach(limparBanco);

describe("Exclusão de conta (RF11, RNF09)", () => {
  it("CT14: remove as avaliações ativas, apaga os comprovantes e recalcula a média", async () => {
    const [cat] = await criarCategorias();
    const admin = await criarAdmin();
    const autor = await criarCliente("autor@teste.dev", "SenhaForte1");
    const outro = await criarCliente("outro@teste.dev");
    const p = await criarPrestador("Prestador Avaliado", [cat.id]);
    const p2 = await criarPrestador("Segundo Prestador", [cat.id]);

    const aprovar = (id: string) => api().patch(`/api/admin/reviews/${id}`).set("Authorization", `Bearer ${admin.token}`).send({ decisao: "APROVAR" });
    const a1 = await enviarAvaliacao(autor.token, { prestadorId: p.id, nota: 1, tipoComprovante: "PAGAMENTO" });
    const a2 = await enviarAvaliacao(outro.token, { prestadorId: p.id, nota: 5, tipoComprovante: "PAGAMENTO" });
    const pendente = await enviarAvaliacao(autor.token, { prestadorId: p2.id, nota: 3, tipoComprovante: "CONTRATO" });
    await aprovar(a1.body.id);
    await aprovar(a2.body.id);
    expect((await api().get(`/api/providers/${p.id}`)).body.mediaNotas).toBe(3);
    expect(arquivosEnviados()).toHaveLength(3);

    const auth = { Authorization: `Bearer ${autor.token}` };
    expect((await api().delete("/api/me").set(auth).send({ senha: "errada" })).status).toBe(400);
    expect((await api().delete("/api/me").set(auth).send({ senha: "SenhaForte1" })).status).toBe(204);

    // Média recalculada só com a avaliação do outro cliente
    const perfil = await api().get(`/api/providers/${p.id}`);
    expect(perfil.body).toMatchObject({ mediaNotas: 5, totalAvaliacoes: 1 });

    // Dados pessoais e comprovantes do autor apagados; avaliações ficam anônimas e REMOVIDA
    expect(await db.select().from(usuarios).where(eq(usuarios.email, "autor@teste.dev"))).toHaveLength(0);
    const restantes = await db.select().from(avaliacoes).where(eq(avaliacoes.status, "REMOVIDA"));
    expect(restantes.map((a) => a.id).sort()).toEqual([a1.body.id, pendente.body.id].sort());
    expect(restantes.every((a) => a.clienteId === null)).toBe(true);
    expect(await db.select().from(comprovantes)).toHaveLength(1);
    expect(arquivosEnviados()).toHaveLength(1);

    // O token da conta excluída deixa de valer
    expect((await api().get("/api/me").set(auth)).status).toBe(401);
  });

  it("o administrador não exclui a própria conta por esta rota", async () => {
    const admin = await criarAdmin();
    const r = await api().delete("/api/me").set("Authorization", `Bearer ${admin.token}`).send({ senha: "Admin@1234" });
    expect(r.status).toBe(400);
  });
});
