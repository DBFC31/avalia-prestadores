import { Router } from "express";
import { autenticar, exigirPapel } from "../middleware/auth.js";
import { avaliacaoService } from "../services/avaliacaoService.js";
import { usuarioService } from "../services/usuarioService.js";

export const meRoutes = Router();
meRoutes.use(autenticar);

meRoutes.get("/", async (req, res) => {
  res.json(await usuarioService.perfil(req.usuario!.id));
});

meRoutes.get("/reviews", async (req, res) => {
  res.json(await avaliacaoService.doCliente(req.usuario!.id));
});

/** RF12: o cliente exclui uma avaliação própria pendente ou publicada. */
meRoutes.delete("/reviews/:id", exigirPapel("CLIENTE"), async (req, res) => {
  await avaliacaoService.excluirDoCliente(req.usuario!.id, String(req.params.id));
  res.status(204).end();
});

meRoutes.patch("/", async (req, res) => {
  res.json(await usuarioService.editar(req.usuario!.id, req.body));
});

meRoutes.delete("/", async (req, res) => {
  await usuarioService.excluirConta(req.usuario!.id, req.body);
  res.status(204).end();
});
