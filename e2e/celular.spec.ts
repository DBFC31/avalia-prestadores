// Telas no celular, 360 px de largura (RNF05, CT12).
import { expect, test } from "@playwright/test";
import { larguraRolavel } from "./apoio";

for (const [nome, rota] of [
  ["página inicial", "/"],
  ["login", "/entrar"],
  ["cadastro", "/cadastro"],
] as const) {
  test(`CT12: ${nome} sem rolagem horizontal em 360 px`, async ({ page }) => {
    await page.goto(rota);
    await page.waitForLoadState("networkidle");
    expect(await larguraRolavel(page)).toBeLessThanOrEqual(360);
  });
}

test("CT12: perfil do prestador sem rolagem horizontal em 360 px", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Avaliações" })).toBeVisible();
  expect(await larguraRolavel(page)).toBeLessThanOrEqual(360);
});

test("CT12: no celular, os filtros ficam recolhidos e abrem pelo botão", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("group", { name: "Categorias" })).toBeHidden();
  await page.getByRole("button", { name: /Filtros e ordenação/ }).click();
  await expect(page.getByRole("group", { name: "Categorias" })).toBeVisible();
  await page.getByLabel("Diarista").click();
  await expect(page.getByLabel("Diarista")).toBeChecked();
  await expect(page.getByRole("button", { name: /Filtros e ordenação \(1\)/ })).toBeVisible();
});
