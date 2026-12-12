import { cx } from "./ui";

const CAMINHO = "M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8l-5.2 2.8 1-5.8L1.5 7.7l5.9-.8z";

function Estrela({ preenchimento, tamanho }: { preenchimento: number; tamanho: number }) {
  return (
    <span className="relative inline-block" style={{ width: tamanho, height: tamanho }}>
      <svg viewBox="0 0 20 20" width={tamanho} height={tamanho} className="absolute inset-0 text-stone-300" aria-hidden>
        <path d={CAMINHO} fill="currentColor" />
      </svg>
      <span className="absolute inset-0 overflow-hidden" style={{ width: `${preenchimento * 100}%` }}>
        <svg viewBox="0 0 20 20" width={tamanho} height={tamanho} className="text-estrela" aria-hidden>
          <path d={CAMINHO} fill="currentColor" />
        </svg>
      </span>
    </span>
  );
}

/** Exibe uma nota de 0 a 5, com estrelas parciais para médias. */
export function Estrelas({ nota, tamanho = 18, className }: { nota: number; tamanho?: number; className?: string }) {
  return (
    <span className={cx("inline-flex gap-0.5", className)} role="img" aria-label={`${nota.toLocaleString("pt-BR")} de 5 estrelas`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Estrela key={i} preenchimento={Math.max(0, Math.min(1, nota - i))} tamanho={tamanho} />
      ))}
    </span>
  );
}

const DESCRICOES = ["Péssimo", "Muito ruim", "Ruim", "Regular", "Bom", "Excelente"];

/** Escolha de nota inteira de 0 a 5 (RN02). */
export function SeletorEstrelas({ valor, onChange, invalido }: { valor: number | null; onChange: (n: number) => void; invalido?: boolean }) {
  return (
    <div>
      <div role="radiogroup" aria-label="Nota de 0 a 5 estrelas" className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          role="radio"
          aria-checked={valor === 0}
          onClick={() => onChange(0)}
          className={cx(
            "mr-1 rounded-md px-2.5 py-1.5 text-sm font-medium ring-1",
            valor === 0 ? "bg-stone-800 text-white ring-stone-800" : "text-stone-600 ring-stone-300 hover:bg-stone-100",
            invalido && valor === null && "ring-red-400",
          )}
        >
          0
        </button>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={valor === n}
            aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
            onClick={() => onChange(n)}
            className="rounded-md p-1 hover:bg-amber-50"
          >
            <svg viewBox="0 0 20 20" width={34} height={34} className={valor !== null && n <= valor ? "text-estrela" : "text-stone-300"} aria-hidden>
              <path d={CAMINHO} fill="currentColor" />
            </svg>
          </button>
        ))}
      </div>
      <p className="mt-1 h-5 text-sm text-stone-600">{valor !== null ? `${valor} — ${DESCRICOES[valor]}` : "Escolha de 0 a 5 estrelas"}</p>
    </div>
  );
}
