import { eq } from "drizzle-orm";
import { db, type Tx } from "../db/index.js";
import { usuarios } from "../db/schema.js";

export type NovoUsuario = typeof usuarios.$inferInsert;
export type Usuario = typeof usuarios.$inferSelect;

export const usuarioRepository = {
  async porId(id: string) {
    return db.query.usuarios.findFirst({ where: eq(usuarios.id, id) });
  },
  async porEmail(email: string) {
    return db.query.usuarios.findFirst({ where: eq(usuarios.email, email) });
  },
  async porCpf(cpf: string) {
    return db.query.usuarios.findFirst({ where: eq(usuarios.cpf, cpf) });
  },
  async criar(dados: NovoUsuario) {
    const [u] = await db.insert(usuarios).values(dados).returning();
    return u;
  },
  async atualizar(id: string, dados: Partial<NovoUsuario>) {
    const [u] = await db.update(usuarios).set(dados).where(eq(usuarios.id, id)).returning();
    return u;
  },
  async excluir(id: string, tx: Tx | typeof db = db) {
    await tx.delete(usuarios).where(eq(usuarios.id, id));
  },
};
