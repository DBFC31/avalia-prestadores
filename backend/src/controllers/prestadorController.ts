import { Router } from "express";
import { autenticar } from "../middleware/auth.js";
import { prestadorService } from "../services/prestadorService.js";

export const prestadorRoutes = Router();

prestadorRoutes.get("/", async (req, res) => {
  res.json(await prestadorService.buscar(req.query));
});

prestadorRoutes.get("/cpf/:cpf", autenticar, async (req, res) => {
  res.json(await prestadorService.porCpf(String(req.params.cpf), req.usuario!.id));
});

prestadorRoutes.get("/:id", async (req, res) => {
  res.json(await prestadorService.perfil(req.params.id));
});

export const categoriaRoutes = Router();
categoriaRoutes.get("/", async (_req, res) => {
  res.json(await prestadorService.listarCategorias());
});
