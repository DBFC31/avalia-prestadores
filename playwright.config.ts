// Testes ponta a ponta: sobem uma API (porta 3334) e um site (porta 5174) próprios,
// com o banco "avalia_prestadores_e2e" e os dados de demonstração.
import { config as carregarEnv } from "dotenv";
import { defineConfig, devices } from "@playwright/test";

carregarEnv({ path: "backend/.env", quiet: true });
const urlBase = process.env.DATABASE_URL ?? "postgresql://avalia:avalia@localhost:5432/avalia_prestadores";
const DATABASE_URL = process.env.DATABASE_URL_E2E ?? urlBase.replace(/\/[^/?]+(\?|$)/, "/avalia_prestadores_e2e$1");
const API = 3334;
const WEB = 5174;

const ambienteApi = {
  DATABASE_URL,
  JWT_SECRET: "segredo-de-teste-e2e",
  PORT: String(API),
  UPLOADS_DIR: "./uploads-teste/e2e",
  SMTP_HOST: "",
};

export default defineConfig({
  testDir: "e2e",
  // Os testes compartilham o mesmo banco e a mesma fila de validação: um de cada vez
  workers: 1,
  fullyParallel: false,
  timeout: 30_000,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: `http://localhost:${WEB}`, locale: "pt-BR", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } }, testIgnore: /celular/ },
    { name: "celular", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 780 }, hasTouch: true }, testMatch: /celular/ },
  ],
  webServer: [
    {
      command: "node e2e/preparar-banco.mjs && npm run db:migrate -w backend && npm run db:seed -w backend && npm run start -w backend",
      url: `http://localhost:${API}/api/health`,
      env: ambienteApi,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "npm run dev -w frontend",
      url: `http://localhost:${WEB}`,
      env: { API_URL: `http://localhost:${API}`, WEB_PORT: String(WEB) },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
