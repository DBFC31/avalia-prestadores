export class ApiErro extends Error {
  constructor(
    public status: number,
    message: string,
    public campos: Record<string, string> = {},
  ) {
    super(message);
  }
}

const CHAVE_TOKEN = "avalia.token";

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(CHAVE_TOKEN);
    } catch {
      return null;
    }
  },
  set: (t: string | null) => {
    try {
      if (t) localStorage.setItem(CHAVE_TOKEN, t);
      else localStorage.removeItem(CHAVE_TOKEN);
    } catch {
      /* navegação privada: sessão só em memória */
    }
  },
};

/** Disparado quando a API responde 401 com um token salvo (token expirado, RNF02). */
export const EVENTO_SESSAO_EXPIRADA = "avalia:sessao-expirada";

export async function api<T>(caminho: string, opcoes: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(opcoes.headers);
  const token = tokenStore.get();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let body = opcoes.body;
  if (opcoes.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(opcoes.json);
  }
  let resp: Response;
  try {
    resp = await fetch(`/api${caminho}`, { ...opcoes, headers, body });
  } catch {
    throw new ApiErro(0, "Não foi possível conectar ao servidor. Verifique se a API está rodando.");
  }
  if (resp.status === 401 && token) {
    tokenStore.set(null);
    window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA));
  }
  if (!resp.ok) {
    const dados = await resp.json().catch(() => ({}));
    throw new ApiErro(resp.status, dados.erro ?? "Algo deu errado", dados.campos ?? {});
  }
  if (resp.status === 204) return undefined as T;
  const tipo = resp.headers.get("Content-Type") ?? "";
  return (tipo.includes("application/json") ? resp.json() : resp.blob()) as Promise<T>;
}

/* ---------- Tipos das respostas ---------- */

export interface Categoria {
  id: number;
  nome: string;
}
export interface PrestadorResumo {
  id: string;
  nome: string;
  cpf: string;
  mediaNotas: number;
  totalAvaliacoes: number;
  categorias: Categoria[];
}
export interface ResultadoBusca {
  itens: PrestadorResumo[];
  total: number;
  pagina: number;
  totalPaginas: number;
}
export interface AvaliacaoPublica {
  id: string;
  nota: number;
  comentario: string;
  criadaEm: string;
}
export interface PerfilPrestador extends PrestadorResumo {
  avaliacoes: AvaliacaoPublica[];
}
export interface Usuario {
  id: string;
  email: string;
  papel: "CLIENTE" | "ADMIN";
  cpf: string | null;
  criadoEm: string;
}
export type Status = "PENDENTE" | "APROVADA" | "REJEITADA" | "REMOVIDA";
export interface MinhaAvaliacao {
  id: string;
  nota: number;
  comentario: string;
  status: Status;
  criadaEm: string;
  motivoRejeicao: string | null;
  prestadorId: string;
  prestadorNome: string;
}
export interface ItemFila {
  id: string;
  nota: number;
  criadaEm: string;
  status: Status;
  prestadorNome: string;
  prestadorValidado: boolean;
  clienteEmail: string | null;
  prazo: string;
  situacaoPrazo: "ATRASADA" | "VENCE_HOJE" | "NO_PRAZO" | null;
}
export interface DetalheValidacao {
  id: string;
  nota: number;
  comentario: string;
  status: Status;
  criadaEm: string;
  validadaEm: string | null;
  motivoRejeicao: string | null;
  prazo: string;
  cliente: { email: string; cpf: string | null } | null;
  prestador: { id: string; nome: string; cpf: string; validado: boolean; categorias: Categoria[] };
  comprovante: { tipo: "CONTRATO" | "PAGAMENTO"; nomeOriginal: string; mimeType: string } | null;
}

export const formatarData = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
export const formatarDataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
