// Fluxo completo: cadastro, avaliação com comprovante, validação pelo administrador,
// resultado para o cliente e exclusão da conta (RF01, RF07–RF11).
import { expect, test } from "@playwright/test";
import { ADMIN, COMPROVANTE, entrar, gerarCpf, sair } from "./apoio";

test.describe.configure({ mode: "serial" });

const cliente = { email: `e2e${Date.now()}@teste.dev`, senha: "SenhaForte1", cpf: gerarCpf() };
const novoPrestador = { nome: `Clóvis Tavares ${Date.now() % 10000}`, cpf: gerarCpf() };
let urlPrestador = "";

test("CT09: visitante que clica em Avaliar é levado ao login e volta ao formulário depois do cadastro", async ({ page }) => {
  await page.goto("/?q=antonio");
  await page.getByRole("listitem").getByRole("link").first().click();
  urlPrestador = page.url();
  await page.getByRole("link", { name: "Avaliar este prestador" }).click();
  await expect(page).toHaveURL(/\/entrar\?proximo=%2Favaliar/);

  await page.getByRole("main").getByRole("link", { name: "Criar conta" }).click();
  await page.getByRole("textbox", { name: "CPF" }).fill(cliente.cpf);
  await page.getByLabel("E-mail", { exact: true }).fill(cliente.email);
  await page.getByLabel("Senha", { exact: true }).fill(cliente.senha);
  await page.getByLabel("Confirmar senha", { exact: true }).fill(cliente.senha);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("É preciso aceitar o uso dos dados conforme a LGPD")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(/\/avaliar\?prestador=/);
});

test("RF07: envia avaliação com nota, comentário e comprovante", async ({ page }) => {
  await entrar(page, cliente.email, cliente.senha);
  await page.goto(urlPrestador.replace("/prestadores/", "/avaliar?prestador="));
  await expect(page.getByRole("button", { name: "Trocar" })).toBeVisible();

  await page.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(page.getByText("Escolha uma nota de 0 a 5")).toBeVisible();
  await expect(page.getByText("Anexe o comprovante")).toBeVisible();

  await page.getByRole("radio", { name: "5 estrelas" }).click();
  await page.getByLabel("Comentário (opcional)").fill("Serviço impecável, recomendo.");
  await page.getByText("Comprovante de pagamento").click();
  await page.getByLabel("Arquivo do comprovante").setInputFiles(COMPROVANTE);
  await page.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(page.getByRole("heading", { name: "Avaliação enviada para validação" })).toBeVisible();
});

test("CT11: uma segunda avaliação do mesmo prestador é recusada", async ({ page }) => {
  await entrar(page, cliente.email, cliente.senha);
  await page.goto(urlPrestador.replace("/prestadores/", "/avaliar?prestador="));
  await page.getByRole("radio", { name: "2 estrelas" }).click();
  await page.getByText("Contrato do serviço").click();
  await page.getByLabel("Arquivo do comprovante").setInputFiles(COMPROVANTE);
  await page.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(page.getByRole("alert")).toContainText("já tem uma avaliação pendente ou aprovada");
});

test("CT13: avalia um prestador que ainda não está cadastrado", async ({ page }) => {
  await entrar(page, cliente.email, cliente.senha);
  await page.goto("/avaliar");
  await page.getByLabel("CPF do prestador").fill(novoPrestador.cpf);
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByText("Este CPF ainda não está cadastrado")).toBeVisible();
  await page.getByLabel("Nome do prestador").fill(novoPrestador.nome);
  await page.getByRole("button", { name: "Eletricista" }).click();
  await page.getByRole("radio", { name: "0", exact: true }).click();
  await page.getByText("Contrato do serviço").click();
  await page.getByLabel("Arquivo do comprovante").setInputFiles(COMPROVANTE);
  await page.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(page.getByRole("heading", { name: "Avaliação enviada para validação" })).toBeVisible();

  await page.goto(`/?q=${encodeURIComponent(novoPrestador.nome)}`);
  await expect(page.getByText("Nenhum prestador encontrado")).toBeVisible();

  await page.goto("/minha-conta");
  await expect(page.getByText("Em validação", { exact: true })).toHaveCount(2);
});

test("RF09/CT10: o administrador aprova uma avaliação e rejeita a outra com motivo", async ({ page }) => {
  await entrar(page, ADMIN.email, ADMIN.senha);
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByRole("table")).toBeVisible();

  await page.getByRole("row").filter({ hasText: novoPrestador.nome }).getByRole("link", { name: /Validar/ }).click();
  await expect(page.getByText("Prestador novo", { exact: false }).or(page.getByText("Novo", { exact: true })).first()).toBeVisible();
  await expect(page.getByAltText("Comprovante enviado pelo cliente")).toBeVisible();
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(page.getByText(/aprovada e publicada/)).toBeVisible();

  await page.getByRole("row").filter({ hasText: cliente.email }).getByRole("link", { name: /Validar/ }).click();
  await page.getByRole("button", { name: "Rejeitar" }).click();
  await expect(page.getByRole("button", { name: "Confirmar rejeição" })).toBeDisabled();
  await page.getByLabel("Motivo da rejeição").fill("O comprovante não mostra o nome do prestador.");
  await page.getByRole("button", { name: "Confirmar rejeição" }).click();
  await expect(page.getByText(/rejeitada\. O cliente foi notificado/)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: cliente.email })).toHaveCount(0);
});

test("RF10/RF11: o cliente vê o resultado, e o prestador novo passa a aparecer na busca", async ({ page }) => {
  await page.goto(`/?q=${encodeURIComponent(novoPrestador.nome)}`);
  await expect(page.getByText("1 prestador encontrado")).toBeVisible();

  await entrar(page, cliente.email, cliente.senha);
  await page.goto("/minha-conta");
  await expect(page.getByText("Publicada", { exact: true })).toBeVisible();
  await expect(page.getByText("Rejeitada", { exact: true })).toBeVisible();
  await expect(page.getByText("O comprovante não mostra o nome do prestador.")).toBeVisible();
});

test("CT14: o cliente exclui a conta e a avaliação publicada sai do perfil do prestador", async ({ page }) => {
  await entrar(page, cliente.email, cliente.senha);
  await page.goto("/minha-conta");
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await page.getByLabel("Confirme com sua senha").fill(cliente.senha);
  await page.getByRole("button", { name: "Excluir definitivamente" }).click();
  await expect(page.getByText("Sua conta foi excluída")).toBeVisible();

  await page.goto(`/?q=${encodeURIComponent(novoPrestador.nome)}`);
  await page.getByRole("listitem").getByRole("link").first().click();
  await expect(page.getByText("0 avaliações verificadas")).toBeVisible();

  await page.goto("/entrar");
  await page.getByLabel("E-mail", { exact: true }).fill(cliente.email);
  await page.getByLabel("Senha", { exact: true }).fill(cliente.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toContainText("E-mail ou senha incorretos");
});

test("o botão Sair encerra a sessão e protege as páginas da conta", async ({ page }) => {
  await entrar(page, ADMIN.email, ADMIN.senha);
  await sair(page);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/entrar\?proximo=%2Fadmin/);
});
