import { and, asc, avg, count, desc, eq, exists, gt, gte, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { db, type Tx } from "../db/index.js";
import { avaliacoes, categorias, prestadorCategorias, prestadores } from "../db/schema.js";

export interface FiltrosBusca {
  nomeNormalizado?: string;
  cpf?: string;
  categorias: number[];
  notaMinima: number;
  ordem: "nota" | "avaliacoes" | "nome";
  pagina: number;
  porPagina: number;
}

async function categoriasDe(ids: string[]) {
  if (ids.length === 0) return new Map<string, { id: number; nome: string }[]>();
  const linhas = await db
    .select({ prestadorId: prestadorCategorias.prestadorId, id: categorias.id, nome: categorias.nome })
    .from(prestadorCategorias)
    .innerJoin(categorias, eq(categorias.id, prestadorCategorias.categoriaId))
    .where(inArray(prestadorCategorias.prestadorId, ids))
    .orderBy(asc(categorias.nome));
  const mapa = new Map<string, { id: number; nome: string }[]>();
  for (const l of linhas) {
    if (!mapa.has(l.prestadorId)) mapa.set(l.prestadorId, []);
    mapa.get(l.prestadorId)!.push({ id: l.id, nome: l.nome });
  }
  return mapa;
}

export const prestadorRepository = {
  /** Busca só entre prestadores validados (RF04, RF05). */
  async buscar(f: FiltrosBusca) {
    const condicoes: SQL[] = [eq(prestadores.validado, true)];
    if (f.cpf) condicoes.push(eq(prestadores.cpf, f.cpf));
    else if (f.nomeNormalizado) condicoes.push(ilike(prestadores.nomeBusca, `%${f.nomeNormalizado.replace(/[%_]/g, "")}%`));
    if (f.categorias.length > 0) {
      condicoes.push(
        exists(
          db
            .select({ um: sql`1` })
            .from(prestadorCategorias)
            .where(and(eq(prestadorCategorias.prestadorId, prestadores.id), inArray(prestadorCategorias.categoriaId, f.categorias))),
        ),
      );
    }
    if (f.notaMinima > 0) condicoes.push(gte(prestadores.mediaNotas, f.notaMinima), gt(prestadores.totalAvaliacoes, 0));
    const onde = and(...condicoes);

    const ordem =
      f.ordem === "nome"
        ? [asc(prestadores.nomeBusca)]
        : f.ordem === "avaliacoes"
          ? [desc(prestadores.totalAvaliacoes), desc(prestadores.mediaNotas), asc(prestadores.nomeBusca)]
          : [desc(prestadores.mediaNotas), desc(prestadores.totalAvaliacoes), asc(prestadores.nomeBusca)];

    const [linhas, [{ total }]] = await Promise.all([
      db
        .select()
        .from(prestadores)
        .where(onde)
        .orderBy(...ordem)
        .limit(f.porPagina)
        .offset((f.pagina - 1) * f.porPagina),
      db.select({ total: count() }).from(prestadores).where(onde),
    ]);
    const cats = await categoriasDe(linhas.map((l) => l.id));
    return { itens: linhas.map((p) => ({ ...p, categorias: cats.get(p.id) ?? [] })), total };
  },

  async porId(id: string) {
    const p = await db.query.prestadores.findFirst({ where: eq(prestadores.id, id) });
    if (!p) return undefined;
    const cats = await categoriasDe([p.id]);
    return { ...p, categorias: cats.get(p.id) ?? [] };
  },

  async porCpf(cpf: string) {
    const p = await db.query.prestadores.findFirst({ where: eq(prestadores.cpf, cpf) });
    if (!p) return undefined;
    const cats = await categoriasDe([p.id]);
    return { ...p, categorias: cats.get(p.id) ?? [] };
  },

  async criar(tx: Tx, dados: { nome: string; nomeBusca: string; cpf: string; criadoPorId: string; categorias: number[] }) {
    const [p] = await tx
      .insert(prestadores)
      .values({ nome: dados.nome, nomeBusca: dados.nomeBusca, cpf: dados.cpf, criadoPorId: dados.criadoPorId })
      .returning();
    if (dados.categorias.length > 0) {
      await tx.insert(prestadorCategorias).values(dados.categorias.map((categoriaId) => ({ prestadorId: p.id, categoriaId })));
    }
    return p;
  },

  async marcarValidado(tx: Tx, id: string) {
    await tx.update(prestadores).set({ validado: true }).where(eq(prestadores.id, id));
  },

  /** Recalcula média e total a partir das avaliações aprovadas (entry / recalcular média). */
  async recalcularMedia(tx: Tx, id: string) {
    const [r] = await tx
      .select({ media: avg(avaliacoes.nota), total: count() })
      .from(avaliacoes)
      .where(and(eq(avaliacoes.prestadorId, id), eq(avaliacoes.status, "APROVADA")));
    const media = r.total > 0 ? Math.round(Number(r.media) * 10) / 10 : 0;
    await tx.update(prestadores).set({ mediaNotas: media, totalAvaliacoes: r.total }).where(eq(prestadores.id, id));
  },

  /** Usado para que um cliente não veja como "existente" um prestador ainda não validado. */
  async validadoOuCriadoPor(id: string, usuarioId: string) {
    const p = await db.query.prestadores.findFirst({
      where: and(eq(prestadores.id, id), or(eq(prestadores.validado, true), eq(prestadores.criadoPorId, usuarioId))),
    });
    return p;
  },
};
