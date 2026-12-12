import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Estrelas } from "../components/Estrelas";
import { Aviso, Botao, Campo, Cartao, Carregando, Entrada, LinkBotao, Selo } from "../components/ui";
import { api, ApiErro, formatarData, type MinhaAvaliacao, type Status, type Usuario } from "../lib/api";
import { useSessao } from "../lib/auth";

const STATUS: Record<Status, { rotulo: string; cor: "amarelo" | "verde" | "vermelho" | "cinza" }> = {
  PENDENTE: { rotulo: "Em validação", cor: "amarelo" },
  APROVADA: { rotulo: "Publicada", cor: "verde" },
  REJEITADA: { rotulo: "Rejeitada", cor: "vermelho" },
  REMOVIDA: { rotulo: "Removida", cor: "cinza" },
};

export function MinhaConta() {
  const { usuario, atualizar, sair } = useSessao();
  const navegar = useNavigate();
  const [avaliacoes, setAvaliacoes] = useState<MinhaAvaliacao[] | null>(null);

  const [email, setEmail] = useState(usuario?.email ?? "");
  const [msgEmail, setMsgEmail] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [salvandoEmail, setSalvandoEmail] = useState(false);

  const [senhas, setSenhas] = useState({ senhaAtual: "", novaSenha: "", confirmar: "" });
  const [msgSenha, setMsgSenha] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [salvandoSenha, setSalvandoSenha] = useState(false);

  // RF12: exclusão de uma avaliação (pendente ou publicada)
  const [avaliacaoAConfirmar, setAvaliacaoAConfirmar] = useState<string | null>(null);
  const [excluindoAvaliacao, setExcluindoAvaliacao] = useState(false);
  const [msgAvaliacoes, setMsgAvaliacoes] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);

  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [senhaExclusao, setSenhaExclusao] = useState("");
  const [erroExclusao, setErroExclusao] = useState("");
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    api<MinhaAvaliacao[]>("/me/reviews").then(setAvaliacoes).catch(() => setAvaliacoes([]));
  }, []);

  if (!usuario) return null;

  async function salvarEmail(e: FormEvent) {
    e.preventDefault();
    setMsgEmail(null);
    setSalvandoEmail(true);
    try {
      const u = await api<Usuario>("/me", { method: "PATCH", json: { email } });
      atualizar(u);
      setMsgEmail({ tipo: "sucesso", texto: "E-mail atualizado." });
    } catch (err) {
      setMsgEmail({ tipo: "erro", texto: err instanceof ApiErro ? err.message : "Falha ao salvar" });
    } finally {
      setSalvandoEmail(false);
    }
  }

  async function salvarSenha(e: FormEvent) {
    e.preventDefault();
    setMsgSenha(null);
    if (senhas.novaSenha !== senhas.confirmar) return setMsgSenha({ tipo: "erro", texto: "As senhas não conferem" });
    setSalvandoSenha(true);
    try {
      await api("/me", { method: "PATCH", json: { senhaAtual: senhas.senhaAtual, novaSenha: senhas.novaSenha } });
      setSenhas({ senhaAtual: "", novaSenha: "", confirmar: "" });
      setMsgSenha({ tipo: "sucesso", texto: "Senha alterada." });
    } catch (err) {
      setMsgSenha({ tipo: "erro", texto: err instanceof ApiErro ? err.message : "Falha ao salvar" });
    } finally {
      setSalvandoSenha(false);
    }
  }

  async function excluirAvaliacao(id: string) {
    setMsgAvaliacoes(null);
    setExcluindoAvaliacao(true);
    try {
      await api(`/me/reviews/${id}`, { method: "DELETE" });
      setAvaliacoes((lista) => (lista ?? []).filter((a) => a.id !== id));
      setMsgAvaliacoes({ tipo: "sucesso", texto: "Avaliação excluída. Ela não aparece mais no site e o comprovante foi apagado." });
    } catch (err) {
      setMsgAvaliacoes({ tipo: "erro", texto: err instanceof ApiErro ? err.message : "Falha ao excluir a avaliação" });
    } finally {
      setExcluindoAvaliacao(false);
      setAvaliacaoAConfirmar(null);
    }
  }

  async function excluirConta(e: FormEvent) {
    e.preventDefault();
    setErroExclusao("");
    setExcluindo(true);
    try {
      await api("/me", { method: "DELETE", json: { senha: senhaExclusao } });
      // Navega antes de encerrar a sessão, senão a rota protegida redireciona para o login
      navegar("/", { replace: true, state: { contaExcluida: true } });
      sair();
    } catch (err) {
      setErroExclusao(err instanceof ApiErro ? err.message : "Falha ao excluir a conta");
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <h1 className="text-2xl font-bold tracking-tight">Minha conta</h1>
      <p className="mt-1 text-stone-600">
        CPF {usuario.cpf} · conta criada em {formatarData(usuario.criadoEm)}
      </p>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Minhas avaliações</h2>
          <LinkBotao to="/avaliar" variante="fantasma">
            + Nova avaliação
          </LinkBotao>
        </div>
        {msgAvaliacoes && (
          <div className="mb-3">
            <Aviso tipo={msgAvaliacoes.tipo}>{msgAvaliacoes.texto}</Aviso>
          </div>
        )}
        {avaliacoes === null ? (
          <Carregando />
        ) : avaliacoes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600">
            Você ainda não avaliou nenhum prestador.
          </p>
        ) : (
          <ul className="space-y-3">
            {avaliacoes.map((a) => (
              <li key={a.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link to={`/prestadores/${a.prestadorId}`} className="font-semibold text-stone-900 hover:underline">
                    {a.prestadorNome}
                  </Link>
                  <Selo cor={STATUS[a.status].cor}>{STATUS[a.status].rotulo}</Selo>
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-stone-500">
                  <Estrelas nota={a.nota} tamanho={14} /> {a.nota}/5 · enviada em {formatarData(a.criadaEm)}
                </div>
                {a.comentario && <p className="mt-2 text-sm text-stone-700">{a.comentario}</p>}
                {a.status === "REJEITADA" && a.motivoRejeicao && (
                  <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                    <strong>Motivo:</strong> {a.motivoRejeicao}
                  </p>
                )}
                {(a.status === "PENDENTE" || a.status === "APROVADA") &&
                  (avaliacaoAConfirmar === a.id ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-3 py-2">
                      <p className="mr-auto text-sm text-red-800">
                        Excluir esta avaliação? Ela sai do site e o comprovante é apagado.
                      </p>
                      <Botao type="button" variante="perigo" className="px-3 py-1.5" carregando={excluindoAvaliacao} onClick={() => excluirAvaliacao(a.id)}>
                        Excluir
                      </Botao>
                      <Botao type="button" variante="secundario" className="px-3 py-1.5" onClick={() => setAvaliacaoAConfirmar(null)}>
                        Cancelar
                      </Botao>
                    </div>
                  ) : (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        className="rounded-md px-2 py-1 text-sm font-medium text-red-700 hover:bg-red-50"
                        aria-label={`Excluir avaliação de ${a.prestadorNome}`}
                        onClick={() => {
                          setMsgAvaliacoes(null);
                          setAvaliacaoAConfirmar(a.id);
                        }}
                      >
                        Excluir avaliação
                      </button>
                    </div>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8 grid items-start gap-5 md:grid-cols-2">
        <Cartao>
          <h2 className="mb-4 font-semibold">E-mail</h2>
          <form onSubmit={salvarEmail} className="space-y-3">
            {msgEmail && <Aviso tipo={msgEmail.tipo}>{msgEmail.texto}</Aviso>}
            <Campo rotulo="E-mail">
              <Entrada type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Campo>
            <Botao type="submit" variante="secundario" carregando={salvandoEmail} disabled={email === usuario.email}>
              Salvar e-mail
            </Botao>
          </form>
        </Cartao>
        <Cartao>
          <h2 className="mb-4 font-semibold">Senha</h2>
          <form onSubmit={salvarSenha} className="space-y-3">
            {msgSenha && <Aviso tipo={msgSenha.tipo}>{msgSenha.texto}</Aviso>}
            <Campo rotulo="Senha atual">
              <Entrada type="password" autoComplete="current-password" value={senhas.senhaAtual} onChange={(e) => setSenhas({ ...senhas, senhaAtual: e.target.value })} />
            </Campo>
            <Campo rotulo="Nova senha" ajuda="Mínimo de 8 caracteres.">
              <Entrada type="password" autoComplete="new-password" value={senhas.novaSenha} onChange={(e) => setSenhas({ ...senhas, novaSenha: e.target.value })} />
            </Campo>
            <Campo rotulo="Confirmar nova senha">
              <Entrada type="password" autoComplete="new-password" value={senhas.confirmar} onChange={(e) => setSenhas({ ...senhas, confirmar: e.target.value })} />
            </Campo>
            <Botao type="submit" variante="secundario" carregando={salvandoSenha} disabled={!senhas.senhaAtual || !senhas.novaSenha}>
              Alterar senha
            </Botao>
          </form>
        </Cartao>
      </section>

      <section className="mt-8 rounded-2xl border border-red-200 bg-white p-5 sm:p-6">
        <h2 className="font-semibold text-red-800">Excluir conta</h2>
        <p className="mt-1 text-sm text-stone-600">
          Seus dados pessoais e todos os seus comprovantes são apagados (LGPD). Avaliações publicadas ou em validação deixam de aparecer e a
          nota dos prestadores é recalculada. Esta ação não pode ser desfeita.
        </p>
        {!confirmandoExclusao ? (
          <Botao type="button" variante="perigo" className="mt-4" onClick={() => setConfirmandoExclusao(true)}>
            Excluir minha conta
          </Botao>
        ) : (
          <form onSubmit={excluirConta} className="mt-4 space-y-3 sm:max-w-sm">
            {erroExclusao && <Aviso>{erroExclusao}</Aviso>}
            <Campo rotulo="Confirme com sua senha">
              <Entrada type="password" autoComplete="current-password" value={senhaExclusao} onChange={(e) => setSenhaExclusao(e.target.value)} autoFocus />
            </Campo>
            <div className="flex gap-2">
              <Botao type="submit" variante="perigo" carregando={excluindo} disabled={!senhaExclusao}>
                Excluir definitivamente
              </Botao>
              <Botao type="button" variante="secundario" onClick={() => setConfirmandoExclusao(false)}>
                Cancelar
              </Botao>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
