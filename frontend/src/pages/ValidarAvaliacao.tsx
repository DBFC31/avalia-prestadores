import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Estrelas } from "../components/Estrelas";
import { AreaTexto, Aviso, Botao, Campo, Cartao, Carregando, Selo } from "../components/ui";
import { api, ApiErro, formatarDataHora, type DetalheValidacao } from "../lib/api";

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-stone-500">{rotulo}</dt>
      <dd className="text-stone-900">{children}</dd>
    </div>
  );
}

export function ValidarAvaliacao() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [d, setD] = useState<DetalheValidacao | null>(null);
  const [erro, setErro] = useState("");
  const [urlArquivo, setUrlArquivo] = useState<string | null>(null);
  const [rejeitando, setRejeitando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState<"APROVAR" | "REJEITAR" | null>(null);
  const [erroDecisao, setErroDecisao] = useState("");

  useEffect(() => {
    let url: string | null = null;
    api<DetalheValidacao>(`/admin/reviews/${id}`)
      .then(async (det) => {
        setD(det);
        if (det.comprovante) {
          // O comprovante só é entregue com o token de administrador; vira um blob local para exibir
          const blob = await api<Blob>(`/admin/reviews/${id}/comprovante`);
          url = URL.createObjectURL(blob);
          setUrlArquivo(url);
        }
      })
      .catch((e) => setErro(e.message));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  async function decidir(decisao: "APROVAR" | "REJEITAR") {
    setErroDecisao("");
    setEnviando(decisao);
    try {
      await api(`/admin/reviews/${id}`, { method: "PATCH", json: { decisao, motivo: decisao === "REJEITAR" ? motivo : undefined } });
      navegar("/admin", {
        state: { aviso: `Avaliação de ${d!.prestador.nome} ${decisao === "APROVAR" ? "aprovada e publicada" : "rejeitada"}. O cliente foi notificado por e-mail.` },
      });
    } catch (e) {
      setErroDecisao(e instanceof ApiErro ? e.message : "Falha ao salvar a decisão");
    } finally {
      setEnviando(null);
    }
  }

  if (erro)
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Aviso>{erro}</Aviso>
      </div>
    );
  if (!d)
    return (
      <div className="mx-auto max-w-6xl px-4">
        <Carregando />
      </div>
    );

  const pendente = d.status === "PENDENTE";

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      <Link to="/admin" className="text-sm font-medium text-marca-700 hover:underline">
        ← Voltar para o painel
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Validar avaliação</h1>
        {!pendente && <Selo cor={d.status === "APROVADA" ? "verde" : "vermelho"}>{d.status === "APROVADA" ? "Aprovada" : "Rejeitada"}</Selo>}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="space-y-5">
          <Cartao>
            <h2 className="mb-2 font-semibold">Prestador</h2>
            <dl>
              <Linha rotulo="Nome">
                {d.prestador.nome} {!d.prestador.validado && <Selo cor="azul">Novo</Selo>}
              </Linha>
              <Linha rotulo="CPF">{d.prestador.cpf}</Linha>
              <Linha rotulo="Categorias">{d.prestador.categorias.map((c) => c.nome).join(", ")}</Linha>
            </dl>
            {!d.prestador.validado && (
              <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">
                Cadastrado pelo cliente. Aprovar esta avaliação também valida o prestador.
              </p>
            )}
          </Cartao>
          <Cartao>
            <h2 className="mb-2 font-semibold">Avaliação</h2>
            <dl>
              <Linha rotulo="Cliente">{d.cliente ? `${d.cliente.email}` : "Conta excluída"}</Linha>
              {d.cliente?.cpf && <Linha rotulo="CPF cliente">{d.cliente.cpf}</Linha>}
              <Linha rotulo="Nota">
                <span className="inline-flex items-center gap-2">
                  <Estrelas nota={d.nota} tamanho={15} /> {d.nota}
                </span>
              </Linha>
              <Linha rotulo="Comentário">{d.comentario || <span className="text-stone-400 italic">Sem comentário</span>}</Linha>
              <Linha rotulo="Recebida">{formatarDataHora(d.criadaEm)}</Linha>
              {pendente && <Linha rotulo="Prazo">{formatarDataHora(d.prazo)}</Linha>}
              {d.motivoRejeicao && <Linha rotulo="Motivo">{d.motivoRejeicao}</Linha>}
            </dl>
          </Cartao>

          {pendente && (
            <Cartao>
              <h2 className="mb-3 font-semibold">Decisão</h2>
              {erroDecisao && (
                <div className="mb-3">
                  <Aviso>{erroDecisao}</Aviso>
                </div>
              )}
              {!rejeitando ? (
                <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
                  <Botao className="flex-1" onClick={() => decidir("APROVAR")} carregando={enviando === "APROVAR"}>
                    Aprovar e publicar
                  </Botao>
                  <Botao variante="secundario" className="flex-1" onClick={() => setRejeitando(true)}>
                    Rejeitar
                  </Botao>
                </div>
              ) : (
                <div className="space-y-3">
                  <Campo rotulo="Motivo da rejeição" ajuda="O cliente recebe este texto por e-mail.">
                    <AreaTexto rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: o comprovante não mostra o nome do prestador." autoFocus />
                  </Campo>
                  <div className="flex gap-2">
                    <Botao variante="perigo" onClick={() => decidir("REJEITAR")} carregando={enviando === "REJEITAR"} disabled={motivo.trim().length < 5}>
                      Confirmar rejeição
                    </Botao>
                    <Botao variante="secundario" onClick={() => setRejeitando(false)}>
                      Cancelar
                    </Botao>
                  </div>
                </div>
              )}
            </Cartao>
          )}
        </div>

        <Cartao className="flex min-h-[480px] flex-col">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              Comprovante {d.comprovante && <span className="font-normal text-stone-500">· {d.comprovante.tipo === "CONTRATO" ? "Contrato" : "Pagamento"}</span>}
            </h2>
            {urlArquivo && d.comprovante && (
              <a href={urlArquivo} download={d.comprovante.nomeOriginal} className="text-sm font-medium text-marca-700 hover:underline">
                Baixar {d.comprovante.nomeOriginal}
              </a>
            )}
          </div>
          {!d.comprovante ? (
            <p className="text-sm text-stone-500">Comprovante apagado (conta do cliente excluída).</p>
          ) : !urlArquivo ? (
            <Carregando texto="Carregando comprovante…" />
          ) : d.comprovante.mimeType === "application/pdf" ? (
            <object data={urlArquivo} type="application/pdf" className="min-h-[560px] w-full flex-1 rounded-lg border border-stone-200">
              <p className="text-sm text-stone-600">Seu navegador não exibe PDF aqui. Use o link “Baixar” acima.</p>
            </object>
          ) : (
            <img src={urlArquivo} alt="Comprovante enviado pelo cliente" className="max-h-[720px] w-full rounded-lg border border-stone-200 object-contain" />
          )}
        </Cartao>
      </div>
    </div>
  );
}
