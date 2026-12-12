import { z } from "zod";

// Mensagens padrão do Zod em português (para os campos sem mensagem própria)
z.config(z.locales.ptBR());

/* ---------- CPF ---------- */

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

/** Valida os dois dígitos verificadores do CPF. */
export function cpfValido(valor: string): boolean {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (base: string, pesoInicial: number) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(cpf.slice(0, 9), 10) === Number(cpf[9]) && digito(cpf.slice(0, 10), 11) === Number(cpf[10]);
}

/** Máscara exigida pelo RNF09 (padrão gov.br): ***.456.789-** */
export function mascararCpf(valor: string): string {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11) return "***.***.***-**";
  return `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
}

export function formatarCpf(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export const cpfSchema = z
  .string({ error: "Informe o CPF" })
  .transform(somenteDigitos)
  .refine(cpfValido, "CPF inválido");

/* ---------- Usuário ---------- */

export const senhaSchema = z.string().min(8, "A senha deve ter pelo menos 8 caracteres").max(72);

export const cadastroSchema = z.object({
  cpf: cpfSchema,
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  senha: senhaSchema,
  consentimentoLGPD: z.literal(true, { error: "É preciso aceitar o uso dos dados conforme a LGPD" }),
});
export type CadastroInput = z.input<typeof cadastroSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  senha: z.string().min(1, "Informe a senha"),
});

export const editarPerfilSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("E-mail inválido").optional(),
    senhaAtual: z.string().optional(),
    novaSenha: senhaSchema.optional(),
  })
  .refine((d) => !d.novaSenha || !!d.senhaAtual, {
    message: "Informe a senha atual para trocar a senha",
    path: ["senhaAtual"],
  });

/* ---------- Busca ---------- */

export const ORDENACOES = ["nota", "avaliacoes", "nome"] as const;
export type Ordenacao = (typeof ORDENACOES)[number];

export const buscaSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  categories: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : v.split(",")).map(Number).filter(Number.isInteger))),
  minRating: z.coerce.number().min(0).max(5).optional().default(0),
  sort: z.enum(ORDENACOES).optional().default("nota"),
  page: z.coerce.number().int().min(1).optional().default(1),
});

/* ---------- Avaliação ---------- */

export const notaSchema = z.coerce
  .number({ error: "A nota deve ser um número" })
  .int("A nota deve ser um número inteiro")
  .min(0, "A nota vai de 0 a 5")
  .max(5, "A nota vai de 0 a 5");

export const TIPOS_COMPROVANTE = ["CONTRATO", "PAGAMENTO"] as const;
export const TIPOS_ARQUIVO = ["application/pdf", "image/jpeg", "image/png"] as const;
export const TAMANHO_MAXIMO_ARQUIVO = 5 * 1024 * 1024;

export const novaAvaliacaoSchema = z
  .object({
    prestadorId: z.string().uuid().optional(),
    prestadorCpf: cpfSchema.optional(),
    prestadorNome: z.string().trim().min(3, "Informe o nome do prestador").max(120).optional(),
    prestadorCategorias: z
      .union([z.string(), z.array(z.string())])
      .optional()
      .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : v.split(",")).map(Number).filter(Number.isInteger))),
    nota: notaSchema,
    comentario: z.string().trim().max(1000).optional().default(""),
    tipoComprovante: z.enum(TIPOS_COMPROVANTE, { error: "Escolha o tipo de comprovante" }),
  })
  .refine((d) => d.prestadorId || d.prestadorCpf, {
    message: "Informe o CPF do prestador",
    path: ["prestadorCpf"],
  });

export const decisaoSchema = z
  .object({
    decisao: z.enum(["APROVAR", "REJEITAR"]),
    motivo: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.decisao === "APROVAR" || (d.motivo && d.motivo.length >= 5), {
    message: "Explique o motivo da rejeição",
    path: ["motivo"],
  });

export type StatusAvaliacao = "PENDENTE" | "APROVADA" | "REJEITADA" | "REMOVIDA";
