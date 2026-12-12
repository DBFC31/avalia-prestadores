import { cloneElement, isValidElement, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactElement, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Link } from "react-router-dom";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variante = "primario" | "secundario" | "perigo" | "fantasma";
const estilos: Record<Variante, string> = {
  primario: "bg-marca-700 text-white hover:bg-marca-800 disabled:bg-marca-700/50",
  secundario: "bg-white text-stone-800 ring-1 ring-stone-300 hover:bg-stone-100 disabled:text-stone-400",
  perigo: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-600/50",
  fantasma: "text-marca-700 hover:bg-marca-50",
};

export function Botao({
  variante = "primario",
  className,
  carregando,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; carregando?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || carregando}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed",
        estilos[variante],
        className,
      )}
    >
      {carregando && <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
      {children}
    </button>
  );
}

export function LinkBotao({ to, variante = "primario", className, children }: { to: string; variante?: Variante; className?: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={cx("inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors", estilos[variante], className)}
    >
      {children}
    </Link>
  );
}

export function Campo({
  rotulo,
  erro,
  ajuda,
  children,
}: {
  rotulo: string;
  erro?: string;
  ajuda?: ReactNode;
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
}) {
  const id = useId();
  const idDescricao = `${id}-descricao`;
  const temDescricao = Boolean(erro || ajuda);
  // O rótulo nomeia só o campo; ajuda e erro ficam associados por aria-describedby
  const campo = isValidElement(children)
    ? cloneElement(children, {
        id: children.props.id ?? id,
        "aria-describedby": temDescricao ? idDescricao : undefined,
        "aria-invalid": erro ? true : undefined,
      })
    : children;
  return (
    <div>
      <label htmlFor={isValidElement(children) ? (children.props.id ?? id) : undefined} className="mb-1.5 block text-sm font-medium text-stone-700">
        {rotulo}
      </label>
      {campo}
      {erro ? (
        <span id={idDescricao} className="mt-1 block text-sm text-red-600">
          {erro}
        </span>
      ) : ajuda ? (
        <span id={idDescricao} className="mt-1 block text-xs text-stone-500">
          {ajuda}
        </span>
      ) : null}
    </div>
  );
}

const baseInput =
  "w-full rounded-lg border bg-white px-3 py-2.5 text-[15px] text-stone-900 placeholder:text-stone-400 focus:border-marca-600 focus:outline-none focus:ring-2 focus:ring-marca-600/20";

export function Entrada({ invalido, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { invalido?: boolean }) {
  return <input {...props} className={cx(baseInput, invalido ? "border-red-400" : "border-stone-300", className)} />;
}

export function AreaTexto({ invalido, className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalido?: boolean }) {
  return <textarea {...props} className={cx(baseInput, invalido ? "border-red-400" : "border-stone-300", className)} />;
}

export function Cartao({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6", className)}>{children}</div>;
}

export function Aviso({ tipo = "erro", children }: { tipo?: "erro" | "sucesso" | "info"; children: ReactNode }) {
  const cores = {
    erro: "border-red-200 bg-red-50 text-red-800",
    sucesso: "border-emerald-200 bg-emerald-50 text-emerald-800",
    info: "border-sky-200 bg-sky-50 text-sky-900",
  };
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={cx("rounded-lg border px-4 py-3 text-sm", cores[tipo])}>
      {children}
    </div>
  );
}

export function Selo({ cor = "cinza", children }: { cor?: "cinza" | "verde" | "amarelo" | "vermelho" | "azul"; children: ReactNode }) {
  const cores = {
    cinza: "bg-stone-100 text-stone-700",
    verde: "bg-emerald-100 text-emerald-800",
    amarelo: "bg-amber-100 text-amber-900",
    vermelho: "bg-red-100 text-red-800",
    azul: "bg-sky-100 text-sky-800",
  };
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", cores[cor])}>{children}</span>;
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="flex items-center gap-3 py-10 text-sm text-stone-500">
      <span className="size-5 animate-spin rounded-full border-2 border-marca-600 border-r-transparent" />
      {texto}
    </div>
  );
}
