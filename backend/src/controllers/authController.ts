import { Router } from "express";
import { authService } from "../services/authService.js";

export const authRoutes = Router();

authRoutes.post("/register", async (req, res) => {
  res.status(201).json(await authService.cadastrar(req.body));
});

authRoutes.post("/login", async (req, res) => {
  res.json(await authService.entrar(req.body));
});
