// Modelo de dados derivado do diagrama de classes (seção 6.2 do documento).
import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const papelEnum = pgEnum("papel", ["CLIENTE", "ADMIN"]);
export const statusAvaliacaoEnum = pgEnum("status_avaliacao", ["PENDENTE", "APROVADA", "REJEITADA", "REMOVIDA"]);
export const tipoComprovanteEnum = pgEnum("tipo_comprovante", ["CONTRATO", "PAGAMENTO"]);

// Usuario (abstrato) + Cliente/Administrador numa única tabela, diferenciados pelo papel
export const usuarios = pgTable("usuarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  senhaHash: text("senha_hash").notNull(),
  papel: papelEnum("papel").notNull().default("CLIENTE"),
  cpf: text("cpf").unique(),
  consentimentoLGPD: timestamp("consentimento_lgpd", { withTimezone: true }),
  tentativasFalhas: integer("tentativas_falhas").notNull().default(0),
  bloqueadoAte: timestamp("bloqueado_ate", { withTimezone: true }),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const categorias = pgTable("categorias", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull().unique(),
});

export const prestadores = pgTable(
  "prestadores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    nomeBusca: text("nome_busca").notNull(), // minúsculas e sem acentos
    cpf: text("cpf").notNull().unique(),
    validado: boolean("validado").notNull().default(false),
    mediaNotas: real("media_notas").notNull().default(0),
    totalAvaliacoes: integer("total_avaliacoes").notNull().default(0),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    criadoPorId: uuid("criado_por_id").references(() => usuarios.id, { onDelete: "set null" }),
  },
  (t) => [index("prestadores_nome_busca_idx").on(t.nomeBusca), index("prestadores_media_idx").on(t.mediaNotas)],
);

export const prestadorCategorias = pgTable(
  "prestador_categorias",
  {
    prestadorId: uuid("prestador_id")
      .notNull()
      .references(() => prestadores.id, { onDelete: "cascade" }),
    categoriaId: integer("categoria_id")
      .notNull()
      .references(() => categorias.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.prestadorId, t.categoriaId] }), index("prestador_categorias_cat_idx").on(t.categoriaId)],
);

export const avaliacoes = pgTable(
  "avaliacoes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nota: integer("nota").notNull(),
    comentario: text("comentario").notNull().default(""),
    status: statusAvaliacaoEnum("status").notNull().default("PENDENTE"),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    validadaEm: timestamp("validada_em", { withTimezone: true }),
    motivoRejeicao: text("motivo_rejeicao"),
    clienteId: uuid("cliente_id").references(() => usuarios.id, { onDelete: "set null" }),
    prestadorId: uuid("prestador_id")
      .notNull()
      .references(() => prestadores.id, { onDelete: "cascade" }),
    validadorId: uuid("validador_id").references(() => usuarios.id, { onDelete: "set null" }),
  },
  (t) => [
    index("avaliacoes_status_idx").on(t.status, t.criadaEm),
    index("avaliacoes_prestador_idx").on(t.prestadorId, t.status),
  ],
);

// Composição 1–1 com Avaliacao: apagar a avaliação apaga o comprovante
export const comprovantes = pgTable("comprovantes", {
  id: uuid("id").primaryKey().defaultRandom(),
  tipo: tipoComprovanteEnum("tipo").notNull(),
  caminhoArquivo: text("caminho_arquivo").notNull(),
  nomeOriginal: text("nome_original").notNull(),
  mimeType: text("mime_type").notNull(),
  enviadoEm: timestamp("enviado_em", { withTimezone: true }).notNull().defaultNow(),
  avaliacaoId: uuid("avaliacao_id")
    .notNull()
    .unique()
    .references(() => avaliacoes.id, { onDelete: "cascade" }),
});

/* ---------- Relações (para consultas com `with`) ---------- */

export const prestadoresRelations = relations(prestadores, ({ many }) => ({
  categorias: many(prestadorCategorias),
  avaliacoes: many(avaliacoes),
}));

export const prestadorCategoriasRelations = relations(prestadorCategorias, ({ one }) => ({
  prestador: one(prestadores, { fields: [prestadorCategorias.prestadorId], references: [prestadores.id] }),
  categoria: one(categorias, { fields: [prestadorCategorias.categoriaId], references: [categorias.id] }),
}));

export const avaliacoesRelations = relations(avaliacoes, ({ one }) => ({
  prestador: one(prestadores, { fields: [avaliacoes.prestadorId], references: [prestadores.id] }),
  cliente: one(usuarios, { fields: [avaliacoes.clienteId], references: [usuarios.id] }),
  comprovante: one(comprovantes, { fields: [avaliacoes.id], references: [comprovantes.avaliacaoId] }),
}));

export const comprovantesRelations = relations(comprovantes, ({ one }) => ({
  avaliacao: one(avaliacoes, { fields: [comprovantes.avaliacaoId], references: [avaliacoes.id] }),
}));
