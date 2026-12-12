import "dotenv/config";
import { defineConfig } from "vitest/config";

/** Banco de teste: DATABASE_URL_TESTE ou o mesmo servidor do .env com o banco "avalia_prestadores_teste". */
const urlBase = process.env.DATABASE_URL ?? "postgresql://avalia:avalia@localhost:5432/avalia_prestadores";
const urlTeste = process.env.DATABASE_URL_TESTE ?? urlBase.replace(/\/[^/?]+(\?|$)/, "/avalia_prestadores_teste$1");

// O preparo do banco (globalSetup) roda no processo principal: ele também precisa do banco de teste
process.env.DATABASE_URL = urlTeste;

export default defineConfig({
  test: {
    globalSetup: ["./test/preparar-banco.ts"],
    env: {
      DATABASE_URL: urlTeste,
      JWT_SECRET: "segredo-de-teste",
      UPLOADS_DIR: "./uploads-teste",
      SMTP_HOST: "",
    },
    // Os arquivos de integração compartilham o banco de teste: rodam um de cada vez
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
