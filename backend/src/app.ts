import cors from "cors";
import express from "express";
import { authRoutes } from "./controllers/authController.js";
import { adminRoutes, avaliacaoRoutes } from "./controllers/avaliacaoController.js";
import { meRoutes } from "./controllers/meController.js";
import { categoriaRoutes, prestadorRoutes } from "./controllers/prestadorController.js";
import { ErroApp, tratarErros } from "./lib/erros.js";

export const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.use("/api/auth", authRoutes);
app.use("/api/categories", categoriaRoutes);
app.use("/api/providers", prestadorRoutes);
app.use("/api/reviews", avaliacaoRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/me", meRoutes);

app.use("/api", () => {
  throw new ErroApp(404, "Rota não encontrada");
});
app.use(tratarErros);
