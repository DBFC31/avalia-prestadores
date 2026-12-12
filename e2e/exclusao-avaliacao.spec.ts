// O cliente exclui uma avaliação própria em Minha conta (RF12).
// A conta e as avaliações são preparadas pela API, para o teste focar na tela de exclusão.
import { expect, test, type APIRequestContext } from "@playwright/test";
import { ADMIN, COMPROVANTE, entrar, gerarCpf } from "./apoio";
import { readFileSync } from "node:fs";

test.describe.configure({ mode: "serial" });

const cliente = { email: `exclui${Date.now()}@teste.dev`, senha: "SenhaForte1" };
let tokenCliente = "";
let tokenAdmin = "";

async function token(request: APIRequestContext, email: string, senha: string) {
  const r = await request.post("/api/auth/login", { data: { email, senha } });
  expect(r.ok()).toBeTruthy();
  return (await r.json()).token as string;
}

/** Primeiro prestador de uma busca, com o total de avaliações publicadas. */
async function prestador(request: APIRequestContext, busca: string) {
  const r = await request.get(`/api/providers?q=${encodeURIComponent(busca)}`);
  const p = (await r.json()).itens[0];
  return { id: p.id as string, nome: p.nome as string, total: p.totalAvaliacoes as number };
}

async function avaliar(request: APIRequestContext, prestadorId: string, nota: number) {
  const r = await request.post("/api/reviews", {
    headers: { Authorization: `Bearer ${tokenCliente}` },
    multipart: {
      prestadorId,
      nota: String(nota),
      comentario: "Avaliação que será excluída.",
      tipoComprovante: "PAGAMENTO",
      arquivo: { name: "comprovante.png", mimeType: "image/png", buffer: readFileSync(COMPROVANTE) },
    },
  });
  expect(r.status()).toBe(201);
  return (await r.json()).id as string;
}

const textoTotal = (n: number) => `${n} ${n === 1 ? "avaliação verificada" : "avaliações verificadas"}`;

test.beforeAll(async ({ request }) => {
  const r = await request.post("/api/auth/register", {
    data: { cpf: gerarCpf(), email: cliente.email, senha: cliente.senha, consentimentoLGPD: true },
  });
  expect(r.status()).toBe(201);
  tokenCliente = (await r.json()).token;
  tokenAdmin = await token(request, ADMIN.email, ADMIN.senha);
});

test("CT16: o cliente exclui uma avaliação publicada e ela sai do perfil do prestador", async ({ page, request }) => {
  const p = await prestador(request, "maria");
  const id = await avaliar(request, p.id, 1);
  const aprovacao = await request.patch(`/api/admin/reviews/${id}`, {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { decisao: "APROVAR" },
  });
  expect(aprovacao.ok()).toBeTruthy();

  await page.goto(`/prestadores/${p.id}`);
  await expect(page.getByText(textoTotal(p.total + 1))).toBeVisible();

  await entrar(page, cliente.email, cliente.senha);
  await page.goto("/minha-conta");
  const item = page.getByRole("listitem").filter({ hasText: p.nome });
  await expect(item.getByText("Publicada", { exact: true })).toBeVisible();

  // Cancelar não exclui nada
  await item.getByRole("button", { name: `Excluir avaliação de ${p.nome}` }).click();
  await expect(item.getByText("Excluir esta avaliação?")).toBeVisible();
  await item.getByRole("button", { name: "Cancelar" }).click();
  await expect(item.getByText("Excluir esta avaliação?")).toHaveCount(0);

  await item.getByRole("button", { name: `Excluir avaliação de ${p.nome}` }).click();
  await item.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Avaliação excluída.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: p.nome })).toHaveCount(0);

  await page.goto(`/prestadores/${p.id}`);
  await expect(page.getByText(textoTotal(p.total))).toBeVisible();
});

test("uma avaliação em validação excluída pelo cliente sai do painel do administrador", async ({ page, request }) => {
  const p = await prestador(request, "antonio");
  await avaliar(request, p.id, 4);

  await entrar(page, cliente.email, cliente.senha);
  await page.goto("/minha-conta");
  const item = page.getByRole("listitem").filter({ hasText: p.nome });
  await expect(item.getByText("Em validação", { exact: true })).toBeVisible();
  await item.getByRole("button", { name: `Excluir avaliação de ${p.nome}` }).click();
  await item.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Você ainda não avaliou nenhum prestador.")).toBeVisible();

  await page.getByRole("button", { name: "Sair" }).click();
  await entrar(page, ADMIN.email, ADMIN.senha);
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: cliente.email })).toHaveCount(0);
});
