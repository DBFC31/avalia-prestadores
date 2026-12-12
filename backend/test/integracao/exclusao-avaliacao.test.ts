// Exclusão de uma avaliação pelo próprio cliente (RF12, RN04, RNF09).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { avaliacoes, comprovantes } from "../../src/db/schema.js";
import { api, arquivosEnviados, criarAdmin, criarCategorias, criarCliente, criarPrestador, enviarAvaliacao, limparBanco } from "../apoio.js";

vi.mock("../../src/lib/email.js", () => ({ enviarEmail: vi.fn(async () => {}) }));

let admin: Awaited<ReturnType<typeof criarAdmin>>;
let cliente: Awaited<ReturnType<typeof criarCliente>>;
let outro: Awaited<ReturnType<typeof criarCliente>>;
let prestador: Awaited<ReturnType<typeof criarPrestador>>;

beforeEach(async () => {
  await limparBanco();
  const [cat] = await criarCategorias();
  admin = await criarAdmin();
  cliente = await criarCliente("cliente@teste.dev");
  outro = await criarCliente("outro@teste.dev");
  prestador = await criarPrestador("Prestador Avaliado", [cat.id]);
});

const como = (token: string) => ({ Authorization: `Bearer ${token}` });
const excluir = (token: string, id: string) => api().delete(`/api/me/reviews/${id}`).set(como(token));
const validar = (id: string, corpo: object = { decisao: "APROVAR" }) =>
  api().patch(`/api/admin/reviews/${id}`).set(como(admin.token)).send(corpo);
const avaliar = async (token: string, nota: number) =>
  (await enviarAvaliacao(token, { prestadorId: prestador.id, nota, tipoComprovante: "PAGAMENTO" })).body.id as string;
const statusNoBanco = async (id: string) => (await db.select().from(avaliacoes).where(eq(avaliacoes.id, id)))[0].status;

describe("Exclusão de avaliação pelo cliente (RF12)", () => {
  it("CT16: a avaliação publicada sai do perfil, o comprovante é apagado e a média é recalculada", async () => {
    const minha = await avaliar(cliente.token, 1);
    const dele = await avaliar(outro.token, 5);
    await validar(minha);
    await validar(dele);
    expect((await api().get(`/api/providers/${prestador.id}`)).body).toMatchObject({ mediaNotas: 3, totalAvaliacoes: 2 });
    expect(arquivosEnviados()).toHaveLength(2);

    expect((await excluir(cliente.token, minha)).status).toBe(204);

    const perfil = await api().get(`/api/providers/${prestador.id}`);
    expect(perfil.body).toMatchObject({ mediaNotas: 5, totalAvaliacoes: 1 });
    expect(perfil.body.avaliacoes.map((a: { id: string }) => a.id)).toEqual([dele]);
    expect(await statusNoBanco(minha)).toBe("REMOVIDA");
    expect(await db.select().from(comprovantes).where(eq(comprovantes.avaliacaoId, minha))).toHaveLength(0);
    expect(arquivosEnviados()).toHaveLength(1);
    // Some da lista do cliente
    expect((await api().get("/api/me/reviews").set(como(cliente.token))).body).toEqual([]);
  });

  it("a avaliação pendente sai da fila do administrador, que não consegue mais validá-la", async () => {
    const id = await avaliar(cliente.token, 4);
    expect((await excluir(cliente.token, id)).status).toBe(204);

    const fila = await api().get("/api/admin/reviews?status=PENDENTE").set(como(admin.token));
    expect(fila.body).toEqual([]);
    expect((await validar(id)).status).toBe(409);
    expect(await statusNoBanco(id)).toBe("REMOVIDA");
    expect(arquivosEnviados()).toHaveLength(0);
  });

  it("depois de excluir, o cliente pode avaliar o mesmo prestador de novo (RN04)", async () => {
    const id = await avaliar(cliente.token, 2);
    await excluir(cliente.token, id);
    const nova = await enviarAvaliacao(cliente.token, { prestadorId: prestador.id, nota: 4, tipoComprovante: "CONTRATO" });
    expect(nova.status).toBe(201);
  });

  it("não exclui a avaliação de outro cliente nem a mesma avaliação duas vezes", async () => {
    const id = await avaliar(cliente.token, 3);
    expect((await excluir(outro.token, id)).status).toBe(404);
    expect(await statusNoBanco(id)).toBe("PENDENTE");
    expect(arquivosEnviados()).toHaveLength(1);

    expect((await excluir(cliente.token, id)).status).toBe(204);
    expect((await excluir(cliente.token, id)).status).toBe(404);
  });

  it("não exclui avaliação rejeitada, que nunca foi publicada", async () => {
    const id = await avaliar(cliente.token, 1);
    await validar(id, { decisao: "REJEITAR", motivo: "Comprovante ilegível." });
    const r = await excluir(cliente.token, id);
    expect(r.status).toBe(409);
    expect(await statusNoBanco(id)).toBe("REJEITADA");
  });

  it("exige login, é só para clientes e responde 404 para id inexistente ou malformado", async () => {
    const id = await avaliar(cliente.token, 3);
    expect((await api().delete(`/api/me/reviews/${id}`)).status).toBe(401);
    expect((await excluir(admin.token, id)).status).toBe(403);
    expect((await excluir(cliente.token, "00000000-0000-4000-8000-000000000000")).status).toBe(404);
    expect((await excluir(cliente.token, "abc")).status).toBe(404);
    expect(await statusNoBanco(id)).toBe("PENDENTE");
  });
});
