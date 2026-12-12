CREATE TYPE "public"."papel" AS ENUM('CLIENTE', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."status_avaliacao" AS ENUM('PENDENTE', 'APROVADA', 'REJEITADA', 'REMOVIDA');--> statement-breakpoint
CREATE TYPE "public"."tipo_comprovante" AS ENUM('CONTRATO', 'PAGAMENTO');--> statement-breakpoint
CREATE TABLE "avaliacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nota" integer NOT NULL,
	"comentario" text DEFAULT '' NOT NULL,
	"status" "status_avaliacao" DEFAULT 'PENDENTE' NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"validada_em" timestamp with time zone,
	"motivo_rejeicao" text,
	"cliente_id" uuid,
	"prestador_id" uuid NOT NULL,
	"validador_id" uuid
);
--> statement-breakpoint
CREATE TABLE "categorias" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	CONSTRAINT "categorias_nome_unique" UNIQUE("nome")
);
--> statement-breakpoint
CREATE TABLE "comprovantes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" "tipo_comprovante" NOT NULL,
	"caminho_arquivo" text NOT NULL,
	"nome_original" text NOT NULL,
	"mime_type" text NOT NULL,
	"enviado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"avaliacao_id" uuid NOT NULL,
	CONSTRAINT "comprovantes_avaliacao_id_unique" UNIQUE("avaliacao_id")
);
--> statement-breakpoint
CREATE TABLE "prestador_categorias" (
	"prestador_id" uuid NOT NULL,
	"categoria_id" integer NOT NULL,
	CONSTRAINT "prestador_categorias_prestador_id_categoria_id_pk" PRIMARY KEY("prestador_id","categoria_id")
);
--> statement-breakpoint
CREATE TABLE "prestadores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"nome_busca" text NOT NULL,
	"cpf" text NOT NULL,
	"validado" boolean DEFAULT false NOT NULL,
	"media_notas" real DEFAULT 0 NOT NULL,
	"total_avaliacoes" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por_id" uuid,
	CONSTRAINT "prestadores_cpf_unique" UNIQUE("cpf")
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"papel" "papel" DEFAULT 'CLIENTE' NOT NULL,
	"cpf" text,
	"consentimento_lgpd" timestamp with time zone,
	"tentativas_falhas" integer DEFAULT 0 NOT NULL,
	"bloqueado_ate" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_email_unique" UNIQUE("email"),
	CONSTRAINT "usuarios_cpf_unique" UNIQUE("cpf")
);
--> statement-breakpoint
ALTER TABLE "avaliacoes" ADD CONSTRAINT "avaliacoes_cliente_id_usuarios_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacoes" ADD CONSTRAINT "avaliacoes_prestador_id_prestadores_id_fk" FOREIGN KEY ("prestador_id") REFERENCES "public"."prestadores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacoes" ADD CONSTRAINT "avaliacoes_validador_id_usuarios_id_fk" FOREIGN KEY ("validador_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprovantes" ADD CONSTRAINT "comprovantes_avaliacao_id_avaliacoes_id_fk" FOREIGN KEY ("avaliacao_id") REFERENCES "public"."avaliacoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestador_categorias" ADD CONSTRAINT "prestador_categorias_prestador_id_prestadores_id_fk" FOREIGN KEY ("prestador_id") REFERENCES "public"."prestadores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestador_categorias" ADD CONSTRAINT "prestador_categorias_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestadores" ADD CONSTRAINT "prestadores_criado_por_id_usuarios_id_fk" FOREIGN KEY ("criado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "avaliacoes_status_idx" ON "avaliacoes" USING btree ("status","criada_em");--> statement-breakpoint
CREATE INDEX "avaliacoes_prestador_idx" ON "avaliacoes" USING btree ("prestador_id","status");--> statement-breakpoint
CREATE INDEX "prestador_categorias_cat_idx" ON "prestador_categorias" USING btree ("categoria_id");--> statement-breakpoint
CREATE INDEX "prestadores_nome_busca_idx" ON "prestadores" USING btree ("nome_busca");--> statement-breakpoint
CREATE INDEX "prestadores_media_idx" ON "prestadores" USING btree ("media_notas");