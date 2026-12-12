// Envio de avaliação, validação pelo administrador e notificação por e-mail (RF07–RF10, RN02–RN07).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { avaliacoes, prestadores } from "../../src/db/schema.js";
import { enviarEmail } from "../../src/lib/email.js";
import {
  api,
  arquivosEnviados,
  cpfValido,
  criarAdmin,
  criarCategorias,
  criarCliente,
  criarPrestador,
  enviarAvaliacao,
  limparBanco,
} from "../apoio.js";

// Os e-mails são interceptados: o teste confere destinatário e conteúdo sem enviar nada
vi.mock("../../src/lib/email.js", () => ({ enviarEmail: vi.fn(async () => {}) }));

let pedreiro: number;
let admin: Awaited<ReturnType<typeof criarAdmin>>;
let cliente: Awaited<ReturnType<typeof criarCliente>>;
let prestador: Awaited<ReturnType<typeof criarPrestador>>;
const comoAdmin = () => ({ Authorization: `Bearer ${admin.token}` });

beforeEach(async () => {
  vi.mocked(enviarEmail).mockClear();
  await limparBanco();
  [pedreiro] = (await criarCategorias()).map((c) => c.id);
  admin = await criarAdmin();
  cliente = await criarCliente("cliente@teste.dev");
  prestador = await criarPrestador("José Pedreiro", [pedreiro]);
});

const validar = (id: string, corpo: object) => api().patch(`/api/admin/reviews/${id}`).set(comoAdmin()).send(corpo);

describe("Envio de avaliação (RF07)", () => {
  it("grava a avaliação como PENDENTE, com o comprovante, sem publicar", async () => {
    const r = await enviarAvaliacao(cliente.token, { prestadorId: prestador.id, nota: 5, comentario: "Ótimo", tipoComprovante: "PAGAMENTO" });
    expect(r.status).toBe(201);
    expect(r.body.status).toBe("PENDENTE");
    expect(arquivosEnviados()).toHaveLength(1);
    const perfil = await api().get(`/api/providers/${prestador.id}`);
    expect(perfil.body.avaliacoes).toEqual([]);
    expect(perfil.body.totalAvaliacoes).toBe(0);
  });

  it("aceita nota 0 (RN02)", async () => {
    const r = await enviarAvaliacao(cliente.token, { prestadorId: prestador.id, nota: 0, tipoComprovante: "CONTRATO" });
    expect(r.status).toBe(201);
  });

  it.each([6, -1, 2.5])("CT08: recusa nota %s com HTTP 400 e não guarda o arquivo", async (nota) => {
    const r = await enviarAvaliacao(cliente.token, { prestadorId: prestador.id, nota, tipoComprovante: "PAGAMENTO" });
    expect(r.status).toBe(400);
    expect(arquivosEnviados()).toHaveLength(0);
  });

  it("CT09: sem login, a API responde 401", async () => {
    const r = await api().post("/api/reviews").field("prestadorId", prestador.id).field("nota", "4");
    expect(r.status).toBe(401);
  });

  it("exige comprovante PDF, JPG ou PNG de até 5 MB (RN03)", async () => {
    const campos = { prestadorId: prestador.id, nota: 4, tipoComprovante: "PAGAMENTO" };
    expect((await enviarAvaliacao(cliente.token, campos, null)).status).toBe(400);
    expect((await enviarAvaliacao(cliente.token, campos, Buffer.from("texto"), "text/plain")).status).toBe(400);
    const grande = await enviarAvaliacao(cliente.token, campos, Buffer.alloc(5 * 1024 * 1024 + 1), "application/pdf");
    expect(grande.status).toBe(400);
    expect(grande.body.erro).toContain("5 MB");
    expect(arquivosEnviados()).toHaveLength(0);
  });

  it("CT11: recusa uma segunda avaliação do mesmo cliente para o mesmo prestador (RN04)", async () => {
    const campos = { prestadorId: prestador.id, nota: 4, tipoComprovante: "PAGAMENTO" };
    expect((await enviarAvaliacao(cliente.token, campos)).status).toBe(201);
    const segunda = await enviarAvaliacao(cliente.token, campos);
    expect(segunda.status).toBe(409);
    expect(arquivosEnviados()).toHaveLength(1);
  });

  it("permite avaliar de novo depois de uma rejeição (RN04 só conta pendentes e aprovadas)", async () => {
    const campos = { prestadorId: prestador.id, nota: 4, tipoComprovante: "PAGAMENTO" };
    const primeira = await enviarAvaliacao(cliente.token, campos);
    await validar(primeira.body.id, { decisao: "REJEITAR", motivo: "Comprovante ilegível" });
    expect((await enviarAvaliacao(cliente.token, campos)).status).toBe(201);
  });

  it("CT15: o cliente não pode avaliar a si mesmo (RN07)", async () => {
    const r = await enviarAvaliacao(cliente.token, {
      prestadorCpf: cliente.cpf,
      prestadorNome: "Eu Mesmo",
      prestadorCategorias: pedreiro,
      nota: 5,
      tipoComprovante: "PAGAMENTO",
    });
    expect(r.status).toBe(400);
    expect(r.body.erro).toBe("Você não pode avaliar a si mesmo");
  });

  it("o administrador não envia avaliações (HTTP 403)", async () => {
    const r = await enviarAvaliacao(admin.token, { prestadorId: prestador.id, nota: 4, tipoComprovante: "PAGAMENTO" });
    expect(r.status).toBe(403);
    expect(arquivosEnviados()).toHaveLength(0);
  });
});

describe("Prestador novo (RF08, RN05)", () => {
  it("CT13: cria o prestador como não validado; ele só aparece na busca após a aprovação", async () => {
    const cpf = cpfValido();
    const r = await enviarAvaliacao(cliente.token, {
      prestadorCpf: cpf,
      prestadorNome: "Clóvis Tavares",
      prestadorCategorias: pedreiro,
      nota: 4,
      tipoComprovante: "CONTRATO",
    });
    expect(r.status).toBe(201);
    expect((await api().get("/api/providers").query({ q: "clovis" })).body.total).toBe(0);

    await validar(r.body.id, { decisao: "APROVAR" });
    const busca = await api().get("/api/providers").query({ q: "clovis" });
    expect(busca.body.total).toBe(1);
    expect(busca.body.itens[0]).toMatchObject({ mediaNotas: 4, totalAvaliacoes: 1 });
  });

  it("exige nome e categoria quando o CPF não está cadastrado", async () => {
    const r = await enviarAvaliacao(cliente.token, { prestadorCpf: cpfValido(), nota: 4, tipoComprovante: "CONTRATO" });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.campos)).toEqual(expect.arrayContaining(["prestadorNome", "prestadorCategorias"]));
  });

  it("verificação de CPF no formulário: acha o validado, esconde o pendente de outro cliente e exige login", async () => {
    const pendente = await criarPrestador("Pendente", [pedreiro], { validado: false });
    const auth = { Authorization: `Bearer ${cliente.token}` };
    expect((await api().get(`/api/providers/cpf/${prestador.cpf}`).set(auth)).status).toBe(200);
    expect((await api().get(`/api/providers/cpf/${pendente.cpf}`).set(auth)).status).toBe(404);
    expect((await api().get(`/api/providers/cpf/${prestador.cpf}`)).status).toBe(401);
  });
});

describe("Validação pelo administrador (RF09, RF10, RN06)", () => {
  async function pendente(nota = 5) {
    const r = await enviarAvaliacao(cliente.token, { prestadorId: prestador.id, nota, comentario: "Bom", tipoComprovante: "PAGAMENTO" });
    return r.body.id as string;
  }

  it("aprova, publica, recalcula a média e envia e-mail ao cliente", async () => {
    const id = await pendente(5);
    const outro = await criarCliente("outro@teste.dev");
    const id2 = (await enviarAvaliacao(outro.token, { prestadorId: prestador.id, nota: 2, tipoComprovante: "PAGAMENTO" })).body.id;
    expect((await validar(id, { decisao: "APROVAR" })).status).toBe(200);
    await validar(id2, { decisao: "APROVAR" });

    const perfil = await api().get(`/api/providers/${prestador.id}`);
    expect(perfil.body).toMatchObject({ mediaNotas: 3.5, totalAvaliacoes: 2 });
    expect(perfil.body.avaliacoes).toHaveLength(2);
    expect(enviarEmail).toHaveBeenCalledWith(expect.objectContaining({ para: "cliente@teste.dev", assunto: "Sua avaliação foi aprovada" }));
  });

  it("CT10: rejeita sem publicar e envia e-mail com o motivo", async () => {
    const id = await pendente();
    const r = await validar(id, { decisao: "REJEITAR", motivo: "O comprovante não mostra o nome do prestador." });
    expect(r.status).toBe(200);
    expect((await api().get(`/api/providers/${prestador.id}`)).body.totalAvaliacoes).toBe(0);
    expect(enviarEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        para: "cliente@teste.dev",
        assunto: "Sua avaliação foi rejeitada",
        texto: expect.stringContaining("O comprovante não mostra o nome do prestador."),
      }),
    );
    const minhas = await api().get("/api/me/reviews").set("Authorization", `Bearer ${cliente.token}`);
    expect(minhas.body[0]).toMatchObject({ status: "REJEITADA", motivoRejeicao: "O comprovante não mostra o nome do prestador." });
  });

  it("exige motivo para rejeitar e não deixa validar duas vezes", async () => {
    const id = await pendente();
    expect((await validar(id, { decisao: "REJEITAR" })).status).toBe(400);
    expect((await validar(id, { decisao: "APROVAR" })).status).toBe(200);
    expect((await validar(id, { decisao: "REJEITAR", motivo: "Mudei de ideia" })).status).toBe(409);
  });

  it("lista a fila de pendentes da mais antiga para a mais nova, com o prazo (RNF07)", async () => {
    const id1 = await pendente();
    const outro = await criarCliente("outro@teste.dev");
    const id2 = (await enviarAvaliacao(outro.token, { prestadorId: prestador.id, nota: 3, tipoComprovante: "PAGAMENTO" })).body.id;
    await db.update(avaliacoes).set({ criadaEm: new Date(Date.now() - 6 * 864e5) }).where(eq(avaliacoes.id, id2));

    const fila = await api().get("/api/admin/reviews?status=PENDENTE").set(comoAdmin());
    expect(fila.body.map((i: { id: string }) => i.id)).toEqual([id2, id1]);
    expect(fila.body[0].situacaoPrazo).toBe("ATRASADA");
    expect(fila.body[1].situacaoPrazo).toBe("NO_PRAZO");
  });

  it("só o administrador vê a fila e o comprovante (RNF09)", async () => {
    const id = await pendente();
    const comoCliente = { Authorization: `Bearer ${cliente.token}` };
    expect((await api().get("/api/admin/reviews").set(comoCliente)).status).toBe(403);
    expect((await api().get(`/api/admin/reviews/${id}/comprovante`)).status).toBe(401);
    expect((await api().get(`/api/admin/reviews/${id}/comprovante`).set(comoCliente)).status).toBe(403);
    expect((await validar(id, { decisao: "APROVAR" }).set(comoCliente)).status).toBe(403);

    const arq = await api().get(`/api/admin/reviews/${id}/comprovante`).set(comoAdmin());
    expect(arq.status).toBe(200);
    expect(arq.headers["content-type"]).toBe("image/png");
  });

  it("a aprovação valida o prestador novo junto (RN05)", async () => {
    const r = await enviarAvaliacao(cliente.token, {
      prestadorCpf: cpfValido(),
      prestadorNome: "Novo Prestador",
      prestadorCategorias: pedreiro,
      nota: 4,
      tipoComprovante: "CONTRATO",
    });
    const det = await api().get(`/api/admin/reviews/${r.body.id}`).set(comoAdmin());
    expect(det.body.prestador.validado).toBe(false);
    await validar(r.body.id, { decisao: "APROVAR" });
    const [p] = await db.select().from(prestadores).where(eq(prestadores.id, det.body.prestador.id));
    expect(p.validado).toBe(true);
  });

  it("responde 404 para avaliação inexistente ou id malformado", async () => {
    expect((await api().get("/api/admin/reviews/abc").set(comoAdmin())).status).toBe(404);
    expect((await validar("00000000-0000-0000-0000-000000000000", { decisao: "APROVAR" })).status).toBe(404);
  });
});
