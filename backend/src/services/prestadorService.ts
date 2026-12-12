import { buscaSchema, cpfValido, mascararCpf, somenteDigitos } from "@avalia/shared";
import { exigirUuid, naoEncontrado } from "../lib/erros.js";
import { normalizar } from "../lib/texto.js";
import { avaliacaoRepository } from "../repositories/avaliacaoRepository.js";
import { categoriaRepository } from "../repositories/categoriaRepository.js";
import { prestadorRepository } from "../repositories/prestadorRepository.js";

const POR_PAGINA = 12;

type PrestadorComCategorias = NonNullable<Awaited<ReturnType<typeof prestadorRepository.porId>>>;

function resumo(p: PrestadorComCategorias) {
  return {
    id: p.id,
    nome: p.nome,
    cpf: mascararCpf(p.cpf), // RNF09
    mediaNotas: p.mediaNotas,
    totalAvaliacoes: p.totalAvaliacoes,
    categorias: p.categorias,
  };
}

export const prestadorService = {
  listarCategorias: () => categoriaRepository.listar(),

  /** RF04 + RF05: nome ou CPF, com ou sem filtros de categoria e nota, e ordenação. */
  async buscar(query: unknown) {
    const f = buscaSchema.parse(query);
    const digitos = somenteDigitos(f.q);
    const ehCpf = /^[\d.\-\s]+$/.test(f.q) && digitos.length === 11 && cpfValido(digitos);
    const { itens, total } = await prestadorRepository.buscar({
      cpf: ehCpf ? digitos : undefined,
      nomeNormalizado: ehCpf ? undefined : normalizar(f.q),
      categorias: f.categories,
      notaMinima: f.minRating,
      ordem: f.sort,
      pagina: f.page,
      porPagina: POR_PAGINA,
    });
    return { itens: itens.map(resumo), total, pagina: f.page, totalPaginas: Math.max(1, Math.ceil(total / POR_PAGINA)) };
  },

  /** RF06: perfil com média, total e avaliações aprovadas. */
  async perfil(id: string) {
    exigirUuid(id, "Prestador não encontrado");
    const p = await prestadorRepository.porId(id);
    if (!p || !p.validado) throw naoEncontrado("Prestador não encontrado");
    const avaliacoes = await avaliacaoRepository.aprovadasDoPrestador(id);
    return { ...resumo(p), avaliacoes };
  },

  /** Usado no formulário de avaliação para saber se o CPF já está cadastrado. */
  async porCpf(cpf: string, usuarioId: string) {
    const digitos = somenteDigitos(cpf);
    const p = cpfValido(digitos) ? await prestadorRepository.porCpf(digitos) : undefined;
    if (!p || (!p.validado && p.criadoPorId !== usuarioId)) throw naoEncontrado("Prestador não encontrado");
    return { ...resumo(p), validado: p.validado };
  },
};
