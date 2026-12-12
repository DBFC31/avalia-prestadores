import { decisaoSchema, mascararCpf, novaAvaliacaoSchema, formatarCpf } from "@avalia/shared";
import { db } from "../db/index.js";
import { enviarEmail } from "../lib/email.js";
import { ErroApp, exigirUuid, naoEncontrado } from "../lib/erros.js";
import { normalizar, somarDiasUteis } from "../lib/texto.js";
import { apagarArquivo } from "../lib/upload.js";
import { avaliacaoRepository } from "../repositories/avaliacaoRepository.js";
import { categoriaRepository } from "../repositories/categoriaRepository.js";
import { prestadorRepository } from "../repositories/prestadorRepository.js";
import { usuarioRepository } from "../repositories/usuarioRepository.js";

const PRAZO_DIAS_UTEIS = 2; // RNF07

export const avaliacaoService = {
  /**
   * RF07 + RF08: cria a avaliação como PENDENTE com o comprovante.
   * Se o CPF do prestador não estiver cadastrado, cria o prestador (não validado) junto (RN05).
   */
  async criar(clienteId: string, corpo: unknown, arquivo?: Express.Multer.File) {
    try {
      if (!arquivo) throw new ErroApp(400, "Anexe o comprovante (contrato ou comprovante de pagamento)", { arquivo: "Anexe o comprovante" });
      const dados = novaAvaliacaoSchema.parse(corpo);
      const cliente = await usuarioRepository.porId(clienteId);
      if (!cliente) throw new ErroApp(401, "Faça login para continuar");

      let prestador = dados.prestadorId
        ? await prestadorRepository.validadoOuCriadoPor(dados.prestadorId, clienteId)
        : await prestadorRepository.porCpf(dados.prestadorCpf!);
      if (dados.prestadorId && !prestador) throw naoEncontrado("Prestador não encontrado");

      const cpfPrestador = prestador?.cpf ?? dados.prestadorCpf!;
      if (cliente.cpf && cliente.cpf === cpfPrestador) {
        throw new ErroApp(400, "Você não pode avaliar a si mesmo", { prestadorCpf: "Este CPF é o seu" });
      }

      if (prestador) {
        // RN04: no máximo uma avaliação pendente ou aprovada por prestador
        if (await avaliacaoRepository.ativaDe(clienteId, prestador.id)) {
          throw new ErroApp(409, "Você já tem uma avaliação pendente ou aprovada para este prestador");
        }
      } else {
        const campos: Record<string, string> = {};
        if (!dados.prestadorNome) campos.prestadorNome = "Informe o nome do prestador";
        const categoriasValidas = await categoriaRepository.existentes(dados.prestadorCategorias);
        if (categoriasValidas.length === 0) campos.prestadorCategorias = "Escolha ao menos uma categoria";
        if (Object.keys(campos).length > 0) {
          throw new ErroApp(400, "Prestador não cadastrado: informe nome e categoria", campos);
        }
      }

      const avaliacao = await db.transaction(async (tx) => {
        const prestadorId =
          prestador?.id ??
          (
            await prestadorRepository.criar(tx, {
              nome: dados.prestadorNome!,
              nomeBusca: normalizar(dados.prestadorNome!),
              cpf: dados.prestadorCpf!,
              criadoPorId: clienteId,
              categorias: dados.prestadorCategorias,
            })
          ).id;
        return avaliacaoRepository.criar(
          tx,
          { clienteId, prestadorId, nota: dados.nota, comentario: dados.comentario },
          {
            tipo: dados.tipoComprovante,
            caminhoArquivo: arquivo.filename,
            nomeOriginal: arquivo.originalname,
            mimeType: arquivo.mimetype,
          },
        );
      });
      return { id: avaliacao.id, status: avaliacao.status };
    } catch (e) {
      await apagarArquivo(arquivo?.filename); // não guarda arquivo de envio recusado
      throw e;
    }
  },

  /** Fila do painel de validação, mais antigas primeiro, com o prazo de 2 dias úteis (RNF07). */
  async fila(status: string) {
    const s = (["PENDENTE", "APROVADA", "REJEITADA"] as const).find((x) => x === status) ?? "PENDENTE";
    const linhas = await avaliacaoRepository.porStatus(s);
    const hoje = new Date();
    return linhas.map((l) => {
      const prazo = somarDiasUteis(l.criadaEm, PRAZO_DIAS_UTEIS);
      const situacaoPrazo =
        s !== "PENDENTE" ? null : prazo < hoje ? "ATRASADA" : prazo.toDateString() === hoje.toDateString() ? "VENCE_HOJE" : "NO_PRAZO";
      return { ...l, prazo, situacaoPrazo };
    });
  },

  /** Detalhe para conferência pelo administrador (inclui CPFs completos e dados do comprovante). */
  async detalheParaValidacao(id: string) {
    exigirUuid(id, "Avaliação não encontrada");
    const a = await avaliacaoRepository.detalhe(id);
    if (!a) throw naoEncontrado("Avaliação não encontrada");
    const prestador = await prestadorRepository.porId(a.prestadorId);
    return {
      id: a.id,
      nota: a.nota,
      comentario: a.comentario,
      status: a.status,
      criadaEm: a.criadaEm,
      validadaEm: a.validadaEm,
      motivoRejeicao: a.motivoRejeicao,
      prazo: somarDiasUteis(a.criadaEm, PRAZO_DIAS_UTEIS),
      cliente: a.cliente ? { email: a.cliente.email, cpf: a.cliente.cpf ? formatarCpf(a.cliente.cpf) : null } : null,
      prestador: {
        id: a.prestador.id,
        nome: a.prestador.nome,
        cpf: formatarCpf(a.prestador.cpf),
        validado: a.prestador.validado,
        categorias: prestador?.categorias ?? [],
      },
      comprovante: a.comprovante
        ? { tipo: a.comprovante.tipo, nomeOriginal: a.comprovante.nomeOriginal, mimeType: a.comprovante.mimeType }
        : null,
    };
  },

  async arquivoComprovante(id: string) {
    exigirUuid(id, "Avaliação não encontrada");
    const a = await avaliacaoRepository.detalhe(id);
    if (!a?.comprovante) throw naoEncontrado("Comprovante não encontrado");
    return a.comprovante;
  },

  /** RF09 + RF10: aprova ou rejeita uma avaliação pendente e notifica o cliente por e-mail (RN06). */
  async validar(id: string, adminId: string, corpo: unknown) {
    exigirUuid(id, "Avaliação não encontrada");
    const { decisao, motivo } = decisaoSchema.parse(corpo);
    const a = await avaliacaoRepository.detalhe(id);
    if (!a) throw naoEncontrado("Avaliação não encontrada");
    if (a.status !== "PENDENTE") throw new ErroApp(409, "Esta avaliação já foi validada");

    const aprovar = decisao === "APROVAR";
    await db.transaction(async (tx) => {
      const atualizada = await avaliacaoRepository.atualizarStatusSe(tx, id, ["PENDENTE"], {
        status: aprovar ? "APROVADA" : "REJEITADA",
        validadorId: adminId,
        validadaEm: new Date(),
        motivoRejeicao: aprovar ? null : motivo!,
      });
      // O cliente pode ter excluído a avaliação enquanto o administrador a conferia
      if (!atualizada) throw new ErroApp(409, "Esta avaliação já foi validada ou excluída pelo cliente");
      if (aprovar) {
        if (!a.prestador.validado) await prestadorRepository.marcarValidado(tx, a.prestadorId); // RN05
        await prestadorRepository.recalcularMedia(tx, a.prestadorId); // entry / recalcular média
      }
    });

    // Mensagem assíncrona: falha no e-mail não desfaz a validação
    if (a.cliente?.email) {
      const texto = aprovar
        ? `Sua avaliação de ${a.prestador.nome} (CPF ${mascararCpf(a.prestador.cpf)}) foi aprovada e já está publicada.\n\nObrigado por contribuir!`
        : `Sua avaliação de ${a.prestador.nome} (CPF ${mascararCpf(a.prestador.cpf)}) foi rejeitada.\n\nMotivo: ${motivo}\n\nVocê pode enviar uma nova avaliação com outro comprovante.`;
      enviarEmail({
        para: a.cliente.email,
        assunto: aprovar ? "Sua avaliação foi aprovada" : "Sua avaliação foi rejeitada",
        texto,
      }).catch((e) => console.error("Falha ao enviar e-mail:", e));
    }
    return { id, status: aprovar ? "APROVADA" : "REJEITADA" };
  },

  doCliente: (clienteId: string) => avaliacaoRepository.doCliente(clienteId),

  /**
   * RF12: o cliente exclui a própria avaliação pendente ou aprovada. Ela passa a REMOVIDA e sai do site
   * e da fila de validação, o comprovante é apagado e a média do prestador é recalculada.
   */
  async excluirDoCliente(clienteId: string, id: string) {
    exigirUuid(id, "Avaliação não encontrada");
    const a = await avaliacaoRepository.detalhe(id);
    // Avaliação de outro cliente responde como inexistente, para não revelar que ela existe
    if (!a || a.clienteId !== clienteId || a.status === "REMOVIDA") throw naoEncontrado("Avaliação não encontrada");
    if (a.status === "REJEITADA") throw new ErroApp(409, "Avaliações rejeitadas não são publicadas e não podem ser excluídas");

    const arquivo = await db.transaction(async (tx) => {
      const removida = await avaliacaoRepository.atualizarStatusSe(tx, id, ["PENDENTE", "APROVADA"], { status: "REMOVIDA" });
      if (!removida) throw new ErroApp(409, "Esta avaliação acabou de ser validada. Atualize a página e tente de novo");
      const arq = await avaliacaoRepository.removerComprovante(tx, id);
      await prestadorRepository.recalcularMedia(tx, a.prestadorId); // entry / apagar comprovante e recalcular média
      return arq;
    });
    await apagarArquivo(arquivo);
  },
};
