import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Estrelas } from "../components/Estrelas";
import { Aviso, Carregando, cx, Selo } from "../components/ui";
import { api, formatarData, formatarDataHora, type ItemFila } from "../lib/api";

const ABAS = [
  { status: "PENDENTE", rotulo: "Pendentes" },
  { status: "APROVADA", rotulo: "Aprovadas" },
  { status: "REJEITADA", rotulo: "Rejeitadas" },
] as const;

const PRAZO = {
  ATRASADA: { rotulo: "Atrasada", cor: "vermelho" },
  VENCE_HOJE: { rotulo: "Vence hoje", cor: "amarelo" },
  NO_PRAZO: { rotulo: "No prazo", cor: "verde" },
} as const;

export function Painel() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "PENDENTE";
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const [itens, setItens] = useState<ItemFila[] | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    setItens(null);
    api<ItemFila[]>(`/admin/reviews?status=${status}`)
      .then(setItens)
      .catch((e) => setErro(e.message));
  }, [status]);

  const atrasadas = itens?.filter((i) => i.situacaoPrazo === "ATRASADA").length ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      <h1 className="text-2xl font-bold tracking-tight">Painel de validação</h1>
      <p className="mt-1 text-stone-600">Confira o comprovante de cada avaliação. O cliente deve receber o resultado em até 2 dias úteis.</p>

      {aviso && (
        <div className="mt-4">
          <Aviso tipo="sucesso">{aviso}</Aviso>
        </div>
      )}

      <div role="tablist" className="mt-6 flex gap-1 border-b border-stone-200">
        {ABAS.map((a) => (
          <button
            key={a.status}
            role="tab"
            aria-selected={status === a.status}
            onClick={() => setParams(a.status === "PENDENTE" ? {} : { status: a.status })}
            className={cx(
              "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium",
              status === a.status ? "border-marca-700 text-marca-800" : "border-transparent text-stone-600 hover:text-stone-900",
            )}
          >
            {a.rotulo}
            {a.status === "PENDENTE" && status === "PENDENTE" && itens && ` (${itens.length})`}
          </button>
        ))}
      </div>

      {erro && <Aviso>{erro}</Aviso>}
      {status === "PENDENTE" && atrasadas > 0 && (
        <div className="mt-4">
          <Aviso>
            {atrasadas} avaliaç{atrasadas > 1 ? "ões estão" : "ão está"} fora do prazo de 2 dias úteis.
          </Aviso>
        </div>
      )}

      {itens === null ? (
        <Carregando />
      ) : itens.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-stone-600">
          {status === "PENDENTE" ? "Nenhuma avaliação aguardando validação." : "Nenhuma avaliação aqui."}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-stone-50 text-xs tracking-wide text-stone-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Recebida</th>
                <th className="px-4 py-3 font-medium">Prestador</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Nota</th>
                <th className="px-4 py-3 font-medium">{status === "PENDENTE" ? "Prazo" : "Situação"}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {itens.map((i) => (
                <tr key={i.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3 whitespace-nowrap text-stone-600">{formatarDataHora(i.criadaEm)}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-stone-900">{i.prestadorNome}</span>
                    {!i.prestadorValidado && (
                      <span className="ml-2">
                        <Selo cor="azul">Prestador novo</Selo>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-stone-600">{i.clienteEmail ?? "Conta excluída"}</td>
                  <td className="px-4 py-3">
                    <Estrelas nota={i.nota} tamanho={14} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {i.situacaoPrazo ? (
                      <span className="flex flex-col items-start gap-0.5">
                        <Selo cor={PRAZO[i.situacaoPrazo].cor}>{PRAZO[i.situacaoPrazo].rotulo}</Selo>
                        <span className="text-xs text-stone-500">até {formatarData(i.prazo)}</span>
                      </span>
                    ) : (
                      <Selo cor={i.status === "APROVADA" ? "verde" : "vermelho"}>{i.status === "APROVADA" ? "Aprovada" : "Rejeitada"}</Selo>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/admin/avaliacoes/${i.id}`} className="font-medium whitespace-nowrap text-marca-700 hover:underline">
                      {status === "PENDENTE" ? "Validar →" : "Ver →"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
