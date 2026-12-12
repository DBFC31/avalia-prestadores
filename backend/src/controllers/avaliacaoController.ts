import { Router } from "express";
import { autenticar, exigirPapel } from "../middleware/auth.js";
import { uploadComprovante, caminhoDoArquivo } from "../lib/upload.js";
import { avaliacaoService } from "../services/avaliacaoService.js";

export const avaliacaoRoutes = Router();

// Só clientes avaliam; administradores apenas validam
avaliacaoRoutes.post("/", autenticar, exigirPapel("CLIENTE"), uploadComprovante, async (req, res) => {
  res.status(201).json(await avaliacaoService.criar(req.usuario!.id, req.body, req.file));
});

export const adminRoutes = Router();
adminRoutes.use(autenticar, exigirPapel("ADMIN"));

adminRoutes.get("/reviews", async (req, res) => {
  res.json(await avaliacaoService.fila(String(req.query.status ?? "PENDENTE")));
});

adminRoutes.get("/reviews/:id", async (req, res) => {
  res.json(await avaliacaoService.detalheParaValidacao(req.params.id));
});

adminRoutes.get("/reviews/:id/comprovante", async (req, res) => {
  const c = await avaliacaoService.arquivoComprovante(req.params.id);
  res.type(c.mimeType);
  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(c.nomeOriginal)}"`);
  res.sendFile(caminhoDoArquivo(c.caminhoArquivo));
});

adminRoutes.patch("/reviews/:id", async (req, res) => {
  res.json(await avaliacaoService.validar(req.params.id, req.usuario!.id, req.body));
});
