import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";

function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variável de ambiente ${nome} não definida. Copie backend/.env.example para backend/.env.`);
  return valor;
}

export const config = {
  databaseUrl: obrigatoria("DATABASE_URL"),
  jwtSecret: obrigatoria("JWT_SECRET"),
  jwtExpiraEm: process.env.JWT_EXPIRA_EM || "2h", // RNF02
  port: Number(process.env.PORT || 3333),
  maxTentativas: 5, // RF03 / RNF03
  minutosBloqueio: 15, // RNF03
  bcryptCusto: 10, // RNF01
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || 2525),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
  },
  remetente: process.env.EMAIL_REMETENTE || "Avalia Prestadores <nao-responda@avaliaprestadores.dev>",
  // UPLOADS_DIR permite que os testes usem uma pasta separada
  pastaUploads: process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : fileURLToPath(new URL("../uploads/", import.meta.url)),
};
