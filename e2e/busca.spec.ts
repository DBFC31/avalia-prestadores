// Busca, filtros e perfil pela interface (RF04–RF06, RNF10).
import { expect, test } from "@playwright/test";

test("CT05: busca por nome mostra os homônimos com o CPF mascarado", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder("Nome ou CPF do prestador").fill("jose carlos");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByText("2 prestadores encontrados")).toBeVisible();
  const cartoes = page.getByRole("listitem").filter({ has: page.getByRole("heading") });
  await expect(cartoes).toHaveCount(2);
  for (const cpf of await cartoes.getByText(/^CPF /).allInnerTexts()) expect(cpf).toMatch(/^CPF \*\*\*\.\d{3}\.\d{3}-\*\*$/);
});

test("CT06: sem texto, filtro Pedreiro e nota ≥ 4 mostra só pedreiros bem avaliados", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Pedreiro").click();
  await expect(page.getByLabel("Pedreiro")).toBeChecked();
  await expect(page).toHaveURL(/categorias=/);
  await page.getByLabel("4 estrelas ou mais").click();
  await expect(page.getByLabel("4 estrelas ou mais")).toBeChecked();
  await expect(page).toHaveURL(/notaMinima=4/);
  const cartoes = page.getByRole("listitem").filter({ has: page.getByRole("heading") });
  await expect(cartoes.first()).toBeVisible();
  const n = await cartoes.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const c = cartoes.nth(i);
    await expect(c.getByText("Pedreiro", { exact: true })).toBeVisible();
    const nota = Number((await c.locator("span.rounded-lg").first().innerText()).replace(",", "."));
    expect(nota).toBeGreaterThanOrEqual(4);
  }
});

test("RNF10: busca no topo, filtros à esquerda (categorias, depois nota e ordenação) e resultados ao lado", async ({ page }) => {
  await page.goto("/");
  const busca = await page.getByRole("search").boundingBox();
  const categorias = await page.getByRole("group", { name: "Categorias" }).boundingBox();
  const nota = await page.getByRole("group", { name: "Nota mínima" }).boundingBox();
  const ordem = await page.getByRole("combobox").boundingBox();
  const resultados = await page.getByText(/prestadores encontrados/).boundingBox();
  expect(categorias!.y).toBeGreaterThan(busca!.y);
  expect(nota!.y).toBeGreaterThan(categorias!.y);
  expect(ordem!.y).toBeGreaterThan(nota!.y);
  expect(resultados!.x).toBeGreaterThan(categorias!.x + categorias!.width);
});

test("RF06: o perfil mostra média, distribuição das notas e avaliações verificadas", async ({ page }) => {
  await page.goto("/?ordem=avaliacoes");
  await page.getByRole("listitem").getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Avaliações" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Distribuição das notas" }).getByRole("listitem")).toHaveCount(6);
  await expect(page.getByText(/avaliações? verificadas?/)).toBeVisible();
  await expect(page.getByText("Contratação comprovada").first()).toBeVisible();
});
