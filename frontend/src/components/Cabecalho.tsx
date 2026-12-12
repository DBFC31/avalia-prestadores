import { Link, NavLink, useNavigate } from "react-router-dom";
import { useSessao } from "../lib/auth";
import { cx } from "./ui";

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Avalia Prestadores, página inicial">
      <span className="grid size-9 place-items-center rounded-xl bg-marca-700 shadow-sm">
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden>
          <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8l-5.2 2.8 1-5.8L1.5 7.7l5.9-.8z" fill="#fde68a" />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-[17px] font-bold tracking-tight text-stone-900">Avalia Prestadores</span>
        <span className="hidden text-xs text-stone-500 sm:block">Avaliações com comprovante de contratação</span>
      </span>
    </Link>
  );
}

const linkNav = ({ isActive }: { isActive: boolean }) =>
  cx("rounded-lg px-3 py-2 text-sm font-medium", isActive ? "bg-marca-50 text-marca-800" : "text-stone-700 hover:bg-stone-100");

export function Cabecalho() {
  const { usuario, sair } = useSessao();
  const navegar = useNavigate();

  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Logo />
        {/* Área de login/cadastro (RNF10) */}
        <nav className="flex flex-wrap items-center gap-1" aria-label="Conta">
          {usuario ? (
            <>
              {usuario.papel === "ADMIN" && (
                <NavLink to="/admin" className={linkNav}>
                  Painel de validação
                </NavLink>
              )}
              {usuario.papel === "CLIENTE" && (
                <NavLink to="/minha-conta" className={linkNav}>
                  Minha conta
                </NavLink>
              )}
              <span className="hidden max-w-48 truncate px-2 text-sm text-stone-500 md:inline">{usuario.email}</span>
              <button
                type="button"
                onClick={() => {
                  navegar("/");
                  sair();
                }}
                className="rounded-lg px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
              >
                Sair
              </button>
            </>
          ) : (
            <>
              <NavLink to="/entrar" className={linkNav}>
                Entrar
              </NavLink>
              <Link to="/cadastro" className="rounded-lg bg-marca-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-marca-800">
                Criar conta
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
