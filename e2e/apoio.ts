import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const COMPROVANTE = path.join(__dirname, "arquivos", "comprovante.png");
export const ADMIN = { email: "admin@avaliaprestadores.dev", senha: "Admin@1234" };
export const CLIENTE_DEMO = { email: "cliente@exemplo.com", senha: "Cliente@1234" };

export function gerarCpf(): string {
  const b = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (n: number[], p: number) => {
    const r = (n.reduce((s, x, i) => s + x * (p - i), 0) * 10) % 11;
    return r === 10 ? 0 : r;
  };
  b.push(dv(b, 10));
  b.push(dv(b, 11));
  return b.join("");
}

export async function entrar(page: Page, email: string, senha: string) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Sair" })).toBeVisible();
}

export async function sair(page: Page) {
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible();
}

/** Largura rolável da página: maior que a janela = rolagem horizontal. */
export const larguraRolavel = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);
