import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Estrelas } from "../components/Estrelas";
import { Aviso, Carregando, cx, Entrada, LinkBotao } from "../components/ui";
import { api, type Categoria, type ResultadoBusca } from "../lib/api";

const NOTAS = [
  { valor: 0, rotulo: "Qualquer nota" },
  { valor: 3, rotulo: "3 estrelas ou mais" },
  { valor: 4, rotulo: "4 estrelas ou mais" },
  { valor: 4.5, rotulo: "4,5 estrelas ou mais" },
];

const ORDENS = [
  { valor: "nota", rotulo: "Melhor avaliados" },
  { valor: "avaliacoes", rotulo: "Mais avaliações" },
  { valor: "nome", rotulo: "Nome (A–Z)" },
];

export function Inicio() {
  const [params, setParams] = useSearchParams();
  const contaExcluida = Boolean((useLocation().state as { contaExcluida?: boolean } | null)?.contaExcluida);
  const q = params.get("q") ?? "";
  const categoriasSel = (params.get("categorias") ?? "").split(",").filter(Boolean).map(Number);
  const notaMinima = Number(params.get("notaMinima") ?? 0);
  const ordem = params.get("ordem") ?? "nota";
  const pagina = Number(params.get("pagina") ?? 1);

  const [texto, setTexto] = useState(q);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [resultado, setResultado] = useState<ResultadoBusca | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  useEffect(() => {
    api<Categoria[]>("/categories").then(setCategorias).catch(() => {});
  }, []);

  useEffect(() => setTexto(q), [q]);

  useEffect(() => {
    let cancelado = false;
    setCarregando(true);
    setErro("");
    const busca = new URLSearchParams({ q, minRating: String(notaMinima), sort: ordem, page: String(pagina) });
    if (categoriasSel.length) busca.set("categories", categoriasSel.join(","));
    api<ResultadoBusca>(`/providers?${busca}`)
      .then((r) => !cancelado && setResultado(r))
      .catch((e) => !cancelado && setErro(e.message))
      .finally(() => !cancelado && setCarregando(false));
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString()]);

  function alterar(mudancas: Record<string, string | null>) {
    const novo = new URLSearchParams(params);
    for (const [k, v] of Object.entries(mudancas)) {
      if (v === null || v === "" || v === "0") novo.delete(k);
      else novo.set(k, v);
    }
    if (!("pagina" in mudancas)) novo.delete("pagina");
    setParams(novo);
  }

  function alternarCategoria(id: number) {
    const lista = categoriasSel.includes(id) ? categoriasSel.filter((c) => c !== id) : [...categoriasSel, id];
    alterar({ categorias: lista.join(",") || null });
  }

  function buscar(e: FormEvent) {
    e.preventDefault();
    alterar({ q: texto.trim() || null });
  }

  const qtdFiltros = categoriasSel.length + (notaMinima > 0 ? 1 : 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      {contaExcluida && (
        <div className="mb-4">
          <Aviso tipo="sucesso">Sua conta foi excluída e seus dados pessoais foram apagados.</Aviso>
        </div>
      )}
      <section className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">Encontre um prestador de confiança</h1>
        <p className="mt-1 text-stone-600">Avaliações de quem contratou de verdade: cada uma é conferida com um comprovante antes de ser publicada. Busque pelo nome ou CPF, ou use só os filtros.</p>
      </section>

      {/* Barra de busca (RNF10) */}
      <form onSubmit={buscar} role="search" className="mb-6 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="busca">
          Buscar por nome ou CPF
        </label>
        <div className="relative flex-1">
          <svg className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-stone-400" viewBox="0 0 20 20" fill="none" aria-hidden>
            <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="2" />
            <path d="M14 14l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <Entrada
            id="busca"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Nome ou CPF do prestador"
            className="py-3 pl-10"
          />
        </div>
        <button type="submit" className="rounded-lg bg-marca-700 px-6 py-3 text-sm font-semibold text-white hover:bg-marca-800">
          Buscar
        </button>
      </form>

      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        {/* Filtros à esquerda: categorias, depois nota e ordenação (RNF10) */}
        <aside>
          <button
            type="button"
            onClick={() => setFiltrosAbertos((v) => !v)}
            aria-expanded={filtrosAbertos}
            className="mb-3 flex w-full items-center justify-between rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium lg:hidden"
          >
            Filtros e ordenação{qtdFiltros > 0 && ` (${qtdFiltros})`}
            <span aria-hidden>{filtrosAbertos ? "▲" : "▼"}</span>
          </button>
          <div className={cx("space-y-6 rounded-2xl border border-stone-200 bg-white p-5 lg:block", !filtrosAbertos && "hidden")}>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-stone-900">Categorias</legend>
              <div className="space-y-1.5">
                {categorias.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2.5 text-sm text-stone-700">
                    <input
                      type="checkbox"
                      checked={categoriasSel.includes(c.id)}
                      onChange={() => alternarCategoria(c.id)}
                      className="size-4 rounded border-stone-300 accent-marca-700"
                    />
                    {c.nome}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-stone-900">Nota mínima</legend>
              <div className="space-y-1.5">
                {NOTAS.map((n) => (
                  <label key={n.valor} className="flex cursor-pointer items-center gap-2.5 text-sm text-stone-700">
                    <input
                      type="radio"
                      name="nota"
                      checked={notaMinima === n.valor}
                      onChange={() => alterar({ notaMinima: String(n.valor) })}
                      className="size-4 accent-marca-700"
                    />
                    {n.rotulo}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-stone-900">Ordenar por</span>
              <select
                value={ordem}
                onChange={(e) => alterar({ ordem: e.target.value === "nota" ? null : e.target.value })}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                {ORDENS.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            </label>

            {qtdFiltros > 0 && (
              <button type="button" onClick={() => alterar({ categorias: null, notaMinima: null })} className="text-sm font-medium text-marca-700 hover:underline">
                Limpar filtros
              </button>
            )}
          </div>
        </aside>

        {/* Resultados */}
        <section aria-live="polite">
          {erro && <Aviso>{erro}</Aviso>}
          {carregando && !resultado ? (
            <Carregando texto="Buscando prestadores…" />
          ) : resultado ? (
            <>
              <p className="mb-3 text-sm text-stone-600">
                {resultado.total === 0
                  ? "Nenhum prestador encontrado"
                  : `${resultado.total} prestador${resultado.total > 1 ? "es" : ""} encontrado${resultado.total > 1 ? "s" : ""}`}
                {q && (
                  <>
                    {" "}para <strong className="text-stone-900">“{q}”</strong>
                  </>
                )}
              </p>

              {resultado.total === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
                  <p className="font-medium text-stone-900">Não encontramos esse prestador.</p>
                  <p className="mt-1 text-sm text-stone-600">Se você já contratou essa pessoa, pode cadastrá-la ao enviar sua avaliação.</p>
                  <LinkBotao to="/avaliar" className="mt-4">
                    Avaliar um prestador
                  </LinkBotao>
                </div>
              ) : (
                <ul className={cx("grid gap-3 sm:grid-cols-2", carregando && "opacity-60")}>
                  {resultado.itens.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={`/prestadores/${p.id}`}
                        className="block h-full rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-marca-600 hover:shadow-md"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h2 className="truncate font-semibold text-stone-900">{p.nome}</h2>
                            <p className="text-xs text-stone-500">CPF {p.cpf}</p>
                          </div>
                          {p.totalAvaliacoes > 0 && (
                            <span className="shrink-0 rounded-lg bg-amber-50 px-2 py-1 text-sm font-bold text-amber-900">
                              {p.mediaNotas.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <Estrelas nota={p.mediaNotas} tamanho={16} />
                          <span className="text-sm text-stone-600">
                            {p.totalAvaliacoes === 0 ? "Sem avaliações" : `${p.totalAvaliacoes} avaliaç${p.totalAvaliacoes > 1 ? "ões" : "ão"}`}
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {p.categorias.map((c) => (
                            <span key={c.id} className="rounded-full bg-marca-50 px-2.5 py-0.5 text-xs font-medium text-marca-800">
                              {c.nome}
                            </span>
                          ))}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {resultado.totalPaginas > 1 && (
                <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Paginação">
                  <button
                    type="button"
                    disabled={pagina <= 1}
                    onClick={() => alterar({ pagina: String(pagina - 1) })}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <span className="px-2 text-sm text-stone-600">
                    Página {resultado.pagina} de {resultado.totalPaginas}
                  </span>
                  <button
                    type="button"
                    disabled={pagina >= resultado.totalPaginas}
                    onClick={() => alterar({ pagina: String(pagina + 1) })}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm disabled:opacity-40"
                  >
                    Próxima
                  </button>
                </nav>
              )}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
