// Sessão e bloqueio pela interface (RF03, RNF02, RNF03).
import { expect, test } from "@playwright/test";
import jwt from "jsonwebtoken";
import { gerarCpf } from "./apoio";

test("CT04: com o token expirado, o site volta para o login e avisa", async ({ page, request }) => {
  const email = `sessao${Date.now()}@teste.dev`;
  const r = await request.post("/api/auth/register", { data: { cpf: gerarCpf(), email, senha: "SenhaForte1", consentimentoLGPD: true } });
  const { usuario } = await r.json();
  const expirado = jwt.sign({ papel: "CLIENTE" }, "segredo-de-teste-e2e", { subject: usuario.id, expiresIn: -10 });

  await page.goto("/");
  await page.evaluate((t) => localStorage.setItem("avalia.token", t), expirado);
  await page.goto("/minha-conta");
  await expect(page).toHaveURL(/\/entrar\?proximo=%2Fminha-conta/);
  await expect(page.getByText("Sua sessão expirou. Entre novamente.")).toBeVisible();
});

test("CT03: após 5 tentativas erradas, o login é bloqueado mesmo com a senha certa", async ({ page, request }) => {
  const email = `bloqueio${Date.now()}@teste.dev`;
  await request.post("/api/auth/register", { data: { cpf: gerarCpf(), email, senha: "SenhaForte1", consentimentoLGPD: true } });
  await page.goto("/entrar");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  for (let i = 1; i <= 5; i++) {
    await page.getByLabel("Senha", { exact: true }).fill("errada");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert")).toContainText(i < 5 ? `${5 - i} tentativa` : "Conta bloqueada");
  }
  await page.getByLabel("Senha", { exact: true }).fill("SenhaForte1");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toContainText("Conta bloqueada");
});
