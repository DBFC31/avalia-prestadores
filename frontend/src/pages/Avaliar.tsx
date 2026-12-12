import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { cpfValido, formatarCpf, somenteDigitos, TAMANHO_MAXIMO_ARQUIVO, TIPOS_ARQUIVO } from "@avalia/shared";
import { Estrelas, SeletorEstrelas } from "../components/Estrelas";
import { AreaTexto, Aviso, Botao, Campo, Cartao, cx, Entrada, LinkBotao } from "../components/ui";
import { api, ApiErro, type Categoria, type PrestadorResumo } from "../lib/api";

type EstadoPrestador =
  | { tipo: "nenhum" }
  | { tipo: "existente"; prestador: PrestadorResumo }
  | { tipo: "novo"; cpf: string };

export function Avaliar() {
  const [params] = useSearchParams();
  const idInicial = params.get("prestador");

  const [estado, setEstado] = useState<EstadoPrestador>({ tipo: "nenhum" });
  const [cpfBusca, setCpfBusca] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [novoNome, setNovoNome] = useState("");
  const [novasCategorias, setNovasCategorias] = useState<number[]>([]);

  const [nota, setNota] = useState<number | null>(null);
  const [comentario, setComentario] = useState("");
  const [tipoComprovante, setTipoComprovante] = useState<"CONTRATO" | "PAGAMENTO" | "">("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const inputArquivo = useRef<HTMLInputElement>(null);

  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<string | null>(null);

  useEffect(() => {
    api<Categoria[]>("/categories").then(setCategorias).catch(() => {});
    if (idInicial)
      api<PrestadorResumo>(`/providers/${idInicial}`)
        .then((p) => setEstado({ tipo: "existente", prestador: p }))
        .catch(() => {});
  }, [idInicial]);

  async function verificarCpf() {
    const cpf = somenteDigitos(cpfBusca);
    if (!cpfValido(cpf)) {
      setErros({ prestadorCpf: "CPF inválido" });
      return;
    }
    setErros({});
    setVerificando(true);
    try {
      const p = await api<PrestadorResumo>(`/providers/cpf/${cpf}`);
      setEstado({ tipo: "existente", prestador: p });
    } catch (e) {
      if (e instanceof ApiErro && e.status === 404) setEstado({ tipo: "novo", cpf });
      else setErroGeral(e instanceof Error ? e.message : "Falha ao verificar CPF");
    } finally {
      setVerificando(false);
    }
  }

  function escolherArquivo(f: File | undefined) {
    setErros((e) => ({ ...e, arquivo: "" }));
    if (!f) return setArquivo(null);
    if (!(TIPOS_ARQUIVO as readonly string[]).includes(f.type)) {
      setErros((e) => ({ ...e, arquivo: "Envie um PDF, JPG ou PNG" }));
      return setArquivo(null);
    }
    if (f.size > TAMANHO_MAXIMO_ARQUIVO) {
      setErros((e) => ({ ...e, arquivo: "O arquivo deve ter no máximo 5 MB" }));
      return setArquivo(null);
    }
    setArquivo(f);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErroGeral("");
    const novos: Record<string, string> = {};
    if (estado.tipo === "nenhum") novos.prestadorCpf = "Informe e verifique o CPF do prestador";
    if (estado.tipo === "novo") {
      if (novoNome.trim().length < 3) novos.prestadorNome = "Informe o nome do prestador";
      if (novasCategorias.length === 0) novos.prestadorCategorias = "Escolha ao menos uma categoria";
    }
    if (nota === null) novos.nota = "Escolha uma nota de 0 a 5";
    if (!tipoComprovante) novos.tipoComprovante = "Escolha o tipo de comprovante";
    if (!arquivo) novos.arquivo = erros.arquivo || "Anexe o comprovante";
    setErros(novos);
    if (Object.keys(novos).length) return;

    const dados = new FormData();
    if (estado.tipo === "existente") dados.set("prestadorId", estado.prestador.id);
    if (estado.tipo === "novo") {
      dados.set("prestadorCpf", estado.cpf);
      dados.set("prestadorNome", novoNome.trim());
      dados.set("prestadorCategorias", novasCategorias.join(","));
    }
    dados.set("nota", String(nota));
    dados.set("comentario", comentario.trim());
    dados.set("tipoComprovante", tipoComprovante);
    dados.set("arquivo", arquivo!);

    setEnviando(true);
    try {
      await api("/reviews", { method: "POST", body: dados });
      setEnviado(estado.tipo === "existente" ? estado.prestador.nome : novoNome.trim());
      window.scrollTo(0, 0);
    } catch (err) {
      if (err instanceof ApiErro) {
        setErros(err.campos);
        setErroGeral(err.message);
      } else setErroGeral("Falha ao enviar a avaliação");
    } finally {
      setEnviando(false);
    }
  }

  if (enviado)
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <Cartao className="text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
            <svg viewBox="0 0 20 20" className="size-7" fill="currentColor" aria-hidden>
              <path d="M8 13.6L4.4 10 3 11.4l5 5 9-9L15.6 6z" />
            </svg>
          </div>
          <h1 className="mt-4 text-xl font-bold">Avaliação enviada para validação</h1>
          <p className="mt-2 text-stone-600">
            Sua avaliação de <strong>{enviado}</strong> será conferida por um administrador em até 2 dias úteis. Você receberá o resultado por
            e-mail.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <LinkBotao to="/minha-conta" variante="secundario">
              Ver minhas avaliações
            </LinkBotao>
            <LinkBotao to="/">Voltar para a busca</LinkBotao>
          </div>
        </Cartao>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
      <h1 className="text-2xl font-bold tracking-tight">Avaliar um prestador</h1>
      <p className="mt-1 mb-6 text-stone-600">Sua avaliação só é publicada depois que um administrador confere o comprovante de contratação.</p>

      <form onSubmit={enviar} className="space-y-5" noValidate>
        {erroGeral && <Aviso>{erroGeral}</Aviso>}

        {/* 1. Prestador */}
        <Cartao>
          <h2 className="mb-4 font-semibold text-stone-900">1. Quem você contratou?</h2>
          {estado.tipo === "existente" ? (
            <div className="flex items-start justify-between gap-3 rounded-xl bg-stone-50 p-4">
              <div>
                <p className="font-semibold">{estado.prestador.nome}</p>
                <p className="text-xs text-stone-500">CPF {estado.prestador.cpf}</p>
                <div className="mt-1.5 flex items-center gap-2 text-sm text-stone-600">
                  <Estrelas nota={estado.prestador.mediaNotas} tamanho={14} />
                  {estado.prestador.totalAvaliacoes} avaliaç{estado.prestador.totalAvaliacoes === 1 ? "ão" : "ões"}
                </div>
              </div>
              <button type="button" onClick={() => setEstado({ tipo: "nenhum" })} className="text-sm font-medium text-marca-700 hover:underline">
                Trocar
              </button>
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="cpf-prestador" className="mb-1.5 block text-sm font-medium text-stone-700">
                  CPF do prestador
                </label>
                <div className="flex gap-2">
                  <Entrada
                    id="cpf-prestador"
                    aria-describedby="cpf-prestador-desc"
                    aria-invalid={erros.prestadorCpf ? true : undefined}
                    inputMode="numeric"
                    placeholder="000.000.000-00"
                    value={cpfBusca}
                    onChange={(e) => {
                      setCpfBusca(formatarCpf(e.target.value));
                      if (estado.tipo === "novo") setEstado({ tipo: "nenhum" });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        verificarCpf();
                      }
                    }}
                    invalido={!!erros.prestadorCpf}
                  />
                  <Botao type="button" variante="secundario" onClick={verificarCpf} carregando={verificando} className="shrink-0">
                    Verificar
                  </Botao>
                </div>
                <span id="cpf-prestador-desc" className={erros.prestadorCpf ? "mt-1 block text-sm text-red-600" : "mt-1 block text-xs text-stone-500"}>
                  {erros.prestadorCpf || "Obrigatório: é o que garante que a avaliação vai para a pessoa certa."}
                </span>
              </div>
              {estado.tipo === "novo" && (
                <div className="mt-4 space-y-4 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                  <p className="text-sm text-amber-900">
                    Este CPF ainda não está cadastrado. Informe os dados do prestador: ele será validado junto com a sua avaliação.
                  </p>
                  <Campo rotulo="Nome do prestador" erro={erros.prestadorNome}>
                    <Entrada value={novoNome} onChange={(e) => setNovoNome(e.target.value)} invalido={!!erros.prestadorNome} />
                  </Campo>
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium text-stone-700">Categorias do serviço</legend>
                    <div className="flex flex-wrap gap-2">
                      {categorias.map((c) => {
                        const ativa = novasCategorias.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            aria-pressed={ativa}
                            onClick={() => setNovasCategorias((l) => (ativa ? l.filter((x) => x !== c.id) : [...l, c.id]))}
                            className={cx(
                              "rounded-full px-3 py-1.5 text-sm ring-1",
                              ativa ? "bg-marca-700 text-white ring-marca-700" : "bg-white text-stone-700 ring-stone-300 hover:bg-stone-50",
                            )}
                          >
                            {c.nome}
                          </button>
                        );
                      })}
                    </div>
                    {erros.prestadorCategorias && <p className="mt-1 text-sm text-red-600">{erros.prestadorCategorias}</p>}
                  </fieldset>
                </div>
              )}
            </>
          )}
        </Cartao>

        {/* 2. Nota */}
        <Cartao>
          <h2 className="mb-4 font-semibold text-stone-900">2. Sua avaliação</h2>
          <div className="space-y-4">
            <div>
              <span className="mb-1.5 block text-sm font-medium text-stone-700">Nota</span>
              <SeletorEstrelas valor={nota} onChange={setNota} invalido={!!erros.nota} />
              {erros.nota && <p className="text-sm text-red-600">{erros.nota}</p>}
            </div>
            <Campo rotulo="Comentário (opcional)" ajuda={`${comentario.length}/1000 caracteres`}>
              <AreaTexto rows={4} maxLength={1000} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Como foi o serviço?" />
            </Campo>
          </div>
        </Cartao>

        {/* 3. Comprovante */}
        <Cartao>
          <h2 className="mb-1 font-semibold text-stone-900">3. Comprovante de contratação</h2>
          <p className="mb-4 text-sm text-stone-600">Só os administradores veem este arquivo. Ele não é publicado.</p>
          <fieldset className="mb-4">
            <legend className="mb-2 text-sm font-medium text-stone-700">Tipo de comprovante</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["CONTRATO", "Contrato do serviço"],
                  ["PAGAMENTO", "Comprovante de pagamento"],
                ] as const
              ).map(([valor, rotulo]) => (
                <label
                  key={valor}
                  className={cx(
                    "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm",
                    tipoComprovante === valor ? "border-marca-600 bg-marca-50" : "border-stone-300 bg-white",
                  )}
                >
                  <input type="radio" name="tipo" checked={tipoComprovante === valor} onChange={() => setTipoComprovante(valor)} className="accent-marca-700" />
                  {rotulo}
                </label>
              ))}
            </div>
            {erros.tipoComprovante && <p className="mt-1 text-sm text-red-600">{erros.tipoComprovante}</p>}
          </fieldset>

          <div
            className={cx(
              "rounded-xl border-2 border-dashed p-5 text-center",
              erros.arquivo ? "border-red-300 bg-red-50/40" : arquivo ? "border-marca-600 bg-marca-50/50" : "border-stone-300",
            )}
          >
            {arquivo ? (
              <p className="text-sm">
                <strong className="break-all">{arquivo.name}</strong>{" "}
                <span className="text-stone-500">({(arquivo.size / 1024).toFixed(0)} KB)</span>
              </p>
            ) : (
              <p className="text-sm text-stone-600">PDF, JPG ou PNG, até 5 MB</p>
            )}
            <Botao type="button" variante="secundario" className="mt-3" onClick={() => inputArquivo.current?.click()}>
              {arquivo ? "Trocar arquivo" : "Escolher arquivo"}
            </Botao>
            <input
              ref={inputArquivo}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              className="sr-only"
              aria-label="Arquivo do comprovante"
              onChange={(e) => escolherArquivo(e.target.files?.[0])}
            />
          </div>
          {erros.arquivo && <p className="mt-1 text-sm text-red-600">{erros.arquivo}</p>}
        </Cartao>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link to="/" className="rounded-lg px-4 py-2.5 text-center text-sm font-medium text-stone-700 hover:bg-stone-100">
            Cancelar
          </Link>
          <Botao type="submit" carregando={enviando}>
            Enviar avaliação
          </Botao>
        </div>
      </form>
    </div>
  );
}
