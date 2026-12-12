// Funções de apoio dos testes de integração: limpa o banco e cria os dados mínimos.
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcrypt";
import { sql } from "drizzle-orm";
import jwt from "jsonwebtoken";
import request from "supertest";
import { app } from "../src/app.js";
import { config } from "../src/config.js";
import { db } from "../src/db/index.js";
import { categorias, prestadorCategorias, prestadores, usuarios } from "../src/db/schema.js";
import { normalizar } from "../src/lib/texto.js";

export const api = () => request(app);

/** Gera um CPF válido diferente a cada chamada. */
let contador = 100000000;
export function cpfValido(): string {
  const base = String(contador++).padStart(9, "0").split("").map(Number);
  const dv = (n: number[], p: number) => {
    const r = (n.reduce((s, x, i) => s + x * (p - i), 0) * 10) % 11;
    return r === 10 ? 0 : r;
  };
  base.push(dv(base, 10));
  base.push(dv(base, 11));
  return base.join("");
}

/** PNG de 1×1 pixel, usado como comprovante. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

export async function limparBanco() {
  await db.execute(sql`TRUNCATE TABLE comprovantes, avaliacoes, prestador_categorias, prestadores, categorias, usuarios RESTART IDENTITY CASCADE`);
  fs.rmSync(config.pastaUploads, { recursive: true, force: true });
  fs.mkdirSync(config.pastaUploads, { recursive: true });
}

export function arquivosEnviados(): string[] {
  return fs.existsSync(config.pastaUploads) ? fs.readdirSync(config.pastaUploads) : [];
}
export const caminhoUpload = (nome: string) => path.join(config.pastaUploads, nome);

export async function criarCategorias() {
  return db.insert(categorias).values([{ nome: "Pedreiro" }, { nome: "Eletricista" }, { nome: "Diarista" }]).returning();
}

export async function criarAdmin() {
  const [u] = await db
    .insert(usuarios)
    .values({ email: "admin@teste.dev", senhaHash: await bcrypt.hash("Admin@1234", 4), papel: "ADMIN" })
    .returning();
  return { ...u, token: tokenDe(u.id, "ADMIN") };
}

/** Cria um cliente pela API (como um usuário real faria) e devolve o token. */
export async function criarCliente(email = `cliente${contador}@teste.dev`, senha = "SenhaForte1") {
  const cpf = cpfValido();
  const r = await api().post("/api/auth/register").send({ cpf, email, senha, consentimentoLGPD: true });
  if (r.status !== 201) throw new Error(`cadastro falhou: ${r.status} ${JSON.stringify(r.body)}`);
  return { id: r.body.usuario.id as string, email, senha, cpf, token: r.body.token as string };
}

export async function criarPrestador(
  nome: string,
  categoriaIds: number[],
  extra: Partial<typeof prestadores.$inferInsert> = {},
) {
  const [p] = await db
    .insert(prestadores)
    .values({ nome, nomeBusca: normalizar(nome), cpf: cpfValido(), validado: true, ...extra })
    .returning();
  if (categoriaIds.length) {
    await db.insert(prestadorCategorias).values(categoriaIds.map((categoriaId) => ({ prestadorId: p.id, categoriaId })));
  }
  return p;
}

export function tokenDe(id: string, papel: "CLIENTE" | "ADMIN", expiresIn: jwt.SignOptions["expiresIn"] = "2h") {
  return jwt.sign({ papel }, config.jwtSecret, { subject: id, expiresIn });
}

/** Envia uma avaliação (multipart) como o formulário do site. */
export function enviarAvaliacao(token: string, campos: Record<string, string | number>, arquivo: Buffer | null = PNG, tipo = "image/png") {
  let req = api().post("/api/reviews").set("Authorization", `Bearer ${token}`);
  for (const [k, v] of Object.entries(campos)) req = req.field(k, String(v));
  if (arquivo) req = req.attach("arquivo", arquivo, { filename: "comprovante.png", contentType: tipo });
  return req;
}
