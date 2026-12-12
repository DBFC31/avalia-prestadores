import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { db, type Tx } from "../db/index.js";
import { avaliacoes, comprovantes, prestadores, usuarios } from "../db/schema.js";

type Status = (typeof avaliacoes.$inferSelect)["status"];

export const avaliacaoRepository = {
  /** RN04: avaliação pendente ou aprovada do mesmo cliente para o mesmo prestador. */
  async ativaDe(clienteId: string, prestadorId: string) {
    return db.query.avaliacoes.findFirst({
      where: and(
        eq(avaliacoes.clienteId, clienteId),
        eq(avaliacoes.prestadorId, prestadorId),
        inArray(avaliacoes.status, ["PENDENTE", "APROVADA"]),
      ),
    });
  },

  async criar(
    tx: Tx,
    dados: { clienteId: string; prestadorId: string; nota: number; comentario: string },
    comprovante: { tipo: "CONTRATO" | "PAGAMENTO"; caminhoArquivo: string; nomeOriginal: string; mimeType: string },
  ) {
    const [a] = await tx.insert(avaliacoes).values(dados).returning();
    await tx.insert(comprovantes).values({ ...comprovante, avaliacaoId: a.id });
    return a;
  },

  async aprovadasDoPrestador(prestadorId: string) {
    return db
      .select({ id: avaliacoes.id, nota: avaliacoes.nota, comentario: avaliacoes.comentario, criadaEm: avaliacoes.criadaEm })
      .from(avaliacoes)
      .where(and(eq(avaliacoes.prestadorId, prestadorId), eq(avaliacoes.status, "APROVADA")))
      .orderBy(desc(avaliacoes.validadaEm));
  },

  async porStatus(status: Status) {
    return db
      .select({
        id: avaliacoes.id,
        nota: avaliacoes.nota,
        criadaEm: avaliacoes.criadaEm,
        status: avaliacoes.status,
        prestadorNome: prestadores.nome,
        prestadorValidado: prestadores.validado,
        clienteEmail: usuarios.email,
      })
      .from(avaliacoes)
      .innerJoin(prestadores, eq(prestadores.id, avaliacoes.prestadorId))
      .leftJoin(usuarios, eq(usuarios.id, avaliacoes.clienteId))
      .where(eq(avaliacoes.status, status))
      .orderBy(status === "PENDENTE" ? asc(avaliacoes.criadaEm) : desc(avaliacoes.validadaEm))
      .limit(200);
  },

  async detalhe(id: string) {
    return db.query.avaliacoes.findFirst({
      where: eq(avaliacoes.id, id),
      with: {
        comprovante: true,
        cliente: { columns: { id: true, email: true, cpf: true } },
        prestador: true,
      },
    });
  },

  async doCliente(clienteId: string) {
    return db
      .select({
        id: avaliacoes.id,
        nota: avaliacoes.nota,
        comentario: avaliacoes.comentario,
        status: avaliacoes.status,
        criadaEm: avaliacoes.criadaEm,
        motivoRejeicao: avaliacoes.motivoRejeicao,
        prestadorId: prestadores.id,
        prestadorNome: prestadores.nome,
      })
      .from(avaliacoes)
      .innerJoin(prestadores, eq(prestadores.id, avaliacoes.prestadorId))
      .where(and(eq(avaliacoes.clienteId, clienteId), ne(avaliacoes.status, "REMOVIDA")))
      .orderBy(desc(avaliacoes.criadaEm));
  },

  async atualizarStatus(
    tx: Tx,
    id: string,
    dados: { status: Status; validadorId?: string; validadaEm?: Date; motivoRejeicao?: string | null },
  ) {
    const [a] = await tx.update(avaliacoes).set(dados).where(eq(avaliacoes.id, id)).returning();
    return a;
  },

  /**
   * Muda o status só se a avaliação ainda estiver num dos estados esperados. Evita que uma validação
   * e uma exclusão feitas ao mesmo tempo sobrescrevam uma à outra. Devolve undefined se nada mudou.
   */
  async atualizarStatusSe(
    tx: Tx,
    id: string,
    esperados: Status[],
    dados: { status: Status; validadorId?: string; validadaEm?: Date; motivoRejeicao?: string | null },
  ) {
    const [a] = await tx
      .update(avaliacoes)
      .set(dados)
      .where(and(eq(avaliacoes.id, id), inArray(avaliacoes.status, esperados)))
      .returning();
    return a;
  },

  /** Apaga o registro do comprovante de uma avaliação e devolve o nome do arquivo, para apagá-lo do disco. */
  async removerComprovante(tx: Tx, avaliacaoId: string) {
    const [c] = await tx
      .delete(comprovantes)
      .where(eq(comprovantes.avaliacaoId, avaliacaoId))
      .returning({ arquivo: comprovantes.caminhoArquivo });
    return c?.arquivo;
  },

  /** Avaliações ainda ativas do cliente, com o arquivo do comprovante (para a exclusão de conta). */
  async ativasDoClienteComArquivo(tx: Tx, clienteId: string) {
    return tx
      .select({ id: avaliacoes.id, prestadorId: avaliacoes.prestadorId, arquivo: comprovantes.caminhoArquivo })
      .from(avaliacoes)
      .leftJoin(comprovantes, eq(comprovantes.avaliacaoId, avaliacoes.id))
      .where(and(eq(avaliacoes.clienteId, clienteId), inArray(avaliacoes.status, ["PENDENTE", "APROVADA"])));
  },

  async arquivosDoCliente(tx: Tx, clienteId: string) {
    return tx
      .select({ arquivo: comprovantes.caminhoArquivo })
      .from(comprovantes)
      .innerJoin(avaliacoes, eq(avaliacoes.id, comprovantes.avaliacaoId))
      .where(eq(avaliacoes.clienteId, clienteId));
  },

  async removerComprovantesDoCliente(tx: Tx, clienteId: string) {
    const ids = tx.select({ id: avaliacoes.id }).from(avaliacoes).where(eq(avaliacoes.clienteId, clienteId));
    await tx.delete(comprovantes).where(inArray(comprovantes.avaliacaoId, ids));
  },
};
