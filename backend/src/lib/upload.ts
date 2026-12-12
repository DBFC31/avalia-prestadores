import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { TAMANHO_MAXIMO_ARQUIVO, TIPOS_ARQUIVO } from "@avalia/shared";
import { config } from "../config.js";
import { ErroApp } from "./erros.js";

fs.mkdirSync(config.pastaUploads, { recursive: true });

const extensoes: Record<string, string> = { "application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png" };

/** Comprovantes ficam fora de qualquer pasta pública; só a API os entrega, e só para administradores. */
export const uploadComprovante = multer({
  storage: multer.diskStorage({
    destination: config.pastaUploads,
    filename: (_req, file, cb) => cb(null, randomUUID() + (extensoes[file.mimetype] ?? "")),
  }),
  limits: { fileSize: TAMANHO_MAXIMO_ARQUIVO, files: 1 },
  fileFilter: (_req, file, cb) => {
    if ((TIPOS_ARQUIVO as readonly string[]).includes(file.mimetype)) cb(null, true);
    else cb(new ErroApp(400, "O comprovante deve ser PDF, JPG ou PNG", { arquivo: "Envie um PDF, JPG ou PNG" }));
  },
}).single("arquivo");

export function caminhoDoArquivo(nome: string): string {
  return path.join(config.pastaUploads, path.basename(nome));
}

export async function apagarArquivo(nome: string | undefined | null) {
  if (!nome) return;
  await fs.promises.rm(caminhoDoArquivo(nome), { force: true });
}
