import bcrypt from "bcrypt";
import { cadastroSchema, loginSchema, mascararCpf } from "@avalia/shared";
import { config } from "../config.js";
import { ErroApp } from "../lib/erros.js";
import { gerarToken } from "../middleware/auth.js";
import { usuarioRepository, type Usuario } from "../repositories/usuarioRepository.js";

export function usuarioPublico(u: Usuario) {
  return { id: u.id, email: u.email, papel: u.papel, cpf: u.cpf ? mascararCpf(u.cpf) : null, criadoEm: u.criadoEm };
}

export const authService = {
  /** RF01 + RN01: CPF e e-mail únicos; senha guardada só como hash (RNF01). */
  async cadastrar(corpo: unknown) {
    const dados = cadastroSchema.parse(corpo);
    if (await usuarioRepository.porCpf(dados.cpf)) throw new ErroApp(409, "CPF já cadastrado", { cpf: "CPF já cadastrado" });
    if (await usuarioRepository.porEmail(dados.email)) throw new ErroApp(409, "E-mail já cadastrado", { email: "E-mail já cadastrado" });
    const usuario = await usuarioRepository.criar({
      cpf: dados.cpf,
      email: dados.email,
      senhaHash: await bcrypt.hash(dados.senha, config.bcryptCusto),
      consentimentoLGPD: new Date(),
    });
    return { token: gerarToken(usuario), usuario: usuarioPublico(usuario) };
  },

  /** RF02 + RF03: login com bloqueio temporário após 5 falhas seguidas (RNF03). */
  async entrar(corpo: unknown) {
    const { email, senha } = loginSchema.parse(corpo);
    const usuario = await usuarioRepository.porEmail(email);
    const falhaGenerica = new ErroApp(401, "E-mail ou senha incorretos");
    if (!usuario) throw falhaGenerica;

    const agora = new Date();
    if (usuario.bloqueadoAte && usuario.bloqueadoAte > agora) {
      const minutos = Math.ceil((usuario.bloqueadoAte.getTime() - agora.getTime()) / 60000);
      throw new ErroApp(423, `Conta bloqueada por excesso de tentativas. Tente novamente em ${minutos} min.`);
    }

    if (!(await bcrypt.compare(senha, usuario.senhaHash))) {
      const tentativas = usuario.tentativasFalhas + 1;
      if (tentativas >= config.maxTentativas) {
        await usuarioRepository.atualizar(usuario.id, {
          tentativasFalhas: 0,
          bloqueadoAte: new Date(agora.getTime() + config.minutosBloqueio * 60000),
        });
        throw new ErroApp(423, `Conta bloqueada por ${config.minutosBloqueio} min após ${config.maxTentativas} tentativas inválidas.`);
      }
      await usuarioRepository.atualizar(usuario.id, { tentativasFalhas: tentativas });
      const restantes = config.maxTentativas - tentativas;
      throw new ErroApp(401, `E-mail ou senha incorretos. ${restantes} tentativa${restantes > 1 ? "s" : ""} antes do bloqueio.`);
    }

    if (usuario.tentativasFalhas > 0 || usuario.bloqueadoAte) {
      await usuarioRepository.atualizar(usuario.id, { tentativasFalhas: 0, bloqueadoAte: null });
    }
    return { token: gerarToken(usuario), usuario: usuarioPublico(usuario) };
  },
};
