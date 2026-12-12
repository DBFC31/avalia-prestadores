import bcrypt from "bcrypt";
import { editarPerfilSchema } from "@avalia/shared";
import { z } from "zod";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { ErroApp } from "../lib/erros.js";
import { apagarArquivo } from "../lib/upload.js";
import { avaliacaoRepository } from "../repositories/avaliacaoRepository.js";
import { prestadorRepository } from "../repositories/prestadorRepository.js";
import { usuarioRepository } from "../repositories/usuarioRepository.js";
import { usuarioPublico } from "./authService.js";

async function usuarioOuErro(id: string) {
  const u = await usuarioRepository.porId(id);
  if (!u) throw new ErroApp(401, "Sessão expirada. Faça login novamente");
  return u;
}

export const usuarioService = {
  async perfil(id: string) {
    return usuarioPublico(await usuarioOuErro(id));
  },

  /** RF11: edição de e-mail e senha. */
  async editar(id: string, corpo: unknown) {
    const dados = editarPerfilSchema.parse(corpo);
    const u = await usuarioOuErro(id);
    const mudancas: { email?: string; senhaHash?: string } = {};
    if (dados.email && dados.email !== u.email) {
      const outro = await usuarioRepository.porEmail(dados.email);
      if (outro) throw new ErroApp(409, "E-mail já cadastrado", { email: "E-mail já cadastrado" });
      mudancas.email = dados.email;
    }
    if (dados.novaSenha) {
      if (!(await bcrypt.compare(dados.senhaAtual!, u.senhaHash))) {
        throw new ErroApp(400, "Senha atual incorreta", { senhaAtual: "Senha atual incorreta" });
      }
      mudancas.senhaHash = await bcrypt.hash(dados.novaSenha, config.bcryptCusto);
    }
    if (Object.keys(mudancas).length === 0) return usuarioPublico(u);
    return usuarioPublico(await usuarioRepository.atualizar(id, mudancas));
  },

  /**
   * RF11 + RNF09 (LGPD): exclui a conta. Avaliações ativas passam a REMOVIDA, todos os comprovantes
   * são apagados e a média dos prestadores afetados é recalculada.
   */
  async excluirConta(id: string, corpo: unknown) {
    const { senha } = z.object({ senha: z.string().min(1, "Confirme sua senha") }).parse(corpo);
    const u = await usuarioOuErro(id);
    if (u.papel === "ADMIN") throw new ErroApp(400, "Contas de administrador não podem ser excluídas por aqui");
    if (!(await bcrypt.compare(senha, u.senhaHash))) throw new ErroApp(400, "Senha incorreta", { senha: "Senha incorreta" });

    const arquivos = await db.transaction(async (tx) => {
      const ativas = await avaliacaoRepository.ativasDoClienteComArquivo(tx, id);
      const arquivos = (await avaliacaoRepository.arquivosDoCliente(tx, id)).map((a) => a.arquivo);
      for (const a of ativas) await avaliacaoRepository.atualizarStatus(tx, a.id, { status: "REMOVIDA" });
      await avaliacaoRepository.removerComprovantesDoCliente(tx, id);
      for (const prestadorId of new Set(ativas.map((a) => a.prestadorId))) {
        await prestadorRepository.recalcularMedia(tx, prestadorId);
      }
      await usuarioRepository.excluir(id, tx); // avaliações ficam anônimas (cliente_id = null)
      return arquivos;
    });
    await Promise.all(arquivos.map(apagarArquivo));
  },
};
