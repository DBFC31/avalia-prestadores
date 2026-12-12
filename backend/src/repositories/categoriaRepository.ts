import { asc, inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import { categorias } from "../db/schema.js";

export const categoriaRepository = {
  async listar() {
    return db.select().from(categorias).orderBy(asc(categorias.nome));
  },
  async existentes(ids: number[]) {
    if (ids.length === 0) return [];
    return db.select().from(categorias).where(inArray(categorias.id, ids));
  },
};
