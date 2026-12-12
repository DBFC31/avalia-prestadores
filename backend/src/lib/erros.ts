import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { ZodError } from "zod";

export class ErroApp extends Error {
  constructor(
    public status: number,
    message: string,
    public campos?: Record<string, string>,
  ) {
    super(message);
  }
}

export const naoEncontrado = (mensagem: string) => new ErroApp(404, mensagem);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** IDs malformados na URL viram 404, e não erro do banco. */
export function exigirUuid(id: string, mensagem: string) {
  if (!UUID.test(id)) throw naoEncontrado(mensagem);
}

export const tratarErros: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const campos: Record<string, string> = {};
    for (const issue of err.issues) {
      const chave = issue.path.join(".") || "_";
      campos[chave] ??= issue.message;
    }
    res.status(400).json({ erro: Object.values(campos)[0] ?? "Dados inválidos", campos });
    return;
  }
  if (err instanceof multer.MulterError) {
    const msg = err.code === "LIMIT_FILE_SIZE" ? "O arquivo deve ter no máximo 5 MB" : "Falha no envio do arquivo";
    res.status(400).json({ erro: msg, campos: { arquivo: msg } });
    return;
  }
  if (err instanceof ErroApp) {
    res.status(err.status).json({ erro: err.message, campos: err.campos });
    return;
  }
  console.error(err);
  res.status(500).json({ erro: "Erro interno do servidor" });
};
