import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Estrelas } from "../components/Estrelas";
import { Aviso, Carregando, LinkBotao } from "../components/ui";
import { api, formatarData, type PerfilPrestador } from "../lib/api";
import { useSessao } from "../lib/auth";

export function Prestador() {
  const { id } = useParams();
  const { usuario } = useSessao();
  const [perfil, setPerfil] = useState<PerfilPrestador | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    setPerfil(null);
    api<PerfilPrestador>(`/providers/${id}`)
      .then(setPerfil)
      .catch((e) => setErro(e.status === 404 ? "Prestador não encontrado." : e.message));
  }, [id]);

  if (erro)
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Aviso>{erro}</Aviso>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-marca-700 hover:underline">
          ← Voltar para a busca
        </Link>
      </div>
    );
  if (!perfil)
    return (
      <div className="mx-auto max-w-3xl px-4">
        <Carregando />
      </div>
    );

  const distribuicao = [5, 4, 3, 2, 1, 0].map((n) => ({ n, qtd: perfil.avaliacoes.filter((a) => a.nota === n).length }));
  const linkAvaliar = `/avaliar?prestador=${perfil.id}`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <Link to="/" className="text-sm font-medium text-marca-700 hover:underline">
        ← Voltar para a busca
      </Link>

      <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">{perfil.nome}</h1>
            <p className="mt-0.5 text-sm text-stone-500">CPF {perfil.cpf}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {perfil.categorias.map((c) => (
                <span key={c.id} className="rounded-full bg-marca-50 px-2.5 py-0.5 text-xs font-medium text-marca-800">
                  {c.nome}
                </span>
              ))}
            </div>
          </div>
          {usuario?.papel !== "ADMIN" && (
            <LinkBotao to={usuario ? linkAvaliar : `/entrar?proximo=${encodeURIComponent(linkAvaliar)}`} className="shrink-0">
              Avaliar este prestador
            </LinkBotao>
          )}
        </div>

        <div className="mt-6 grid gap-6 border-t border-stone-100 pt-6 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="text-center sm:pr-6">
            <p className="text-5xl font-bold text-stone-900">
              {perfil.totalAvaliacoes ? perfil.mediaNotas.toLocaleString("pt-BR", { minimumFractionDigits: 1 }) : "–"}
            </p>
            <Estrelas nota={perfil.mediaNotas} tamanho={20} className="mt-1" />
            <p className="mt-1 text-sm text-stone-600">
              {perfil.totalAvaliacoes} avaliaç{perfil.totalAvaliacoes === 1 ? "ão" : "ões"} verificada{perfil.totalAvaliacoes === 1 ? "" : "s"}
            </p>
          </div>
          <ul className="space-y-1.5" aria-label="Distribuição das notas">
            {distribuicao.map(({ n, qtd }) => (
              <li key={n} className="flex items-center gap-3 text-sm">
                <span className="w-20 shrink-0 whitespace-nowrap text-stone-600">
                  {n} estrela{n === 1 ? "" : "s"}
                </span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                  <span
                    className="block h-full rounded-full bg-estrela"
                    style={{ width: perfil.totalAvaliacoes ? `${(qtd / perfil.totalAvaliacoes) * 100}%` : 0 }}
                  />
                </span>
                <span className="w-6 text-right text-stone-500">{qtd}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-lg font-semibold text-stone-900">Avaliações</h2>
        {perfil.avaliacoes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600">
            Este prestador ainda não tem avaliações publicadas.
          </p>
        ) : (
          <ul className="space-y-3">
            {perfil.avaliacoes.map((a) => (
              <li key={a.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <Estrelas nota={a.nota} tamanho={16} />
                    <span className="text-sm font-medium text-stone-700">{a.nota}/5</span>
                  </span>
                  <span className="text-xs text-stone-500">{formatarData(a.criadaEm)}</span>
                </div>
                <p className="mt-2 text-sm text-stone-800">{a.comentario || <span className="text-stone-400 italic">Sem comentário</span>}</p>
                <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <svg viewBox="0 0 20 20" className="size-3.5" fill="currentColor" aria-hidden>
                    <path d="M10 1l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V4l7-3zm-1 12l5-5-1.4-1.4L9 10.2 7.4 8.6 6 10l3 3z" />
                  </svg>
                  Contratação comprovada
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
