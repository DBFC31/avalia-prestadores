import { useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Cabecalho } from "./components/Cabecalho";
import { Carregando, LinkBotao } from "./components/ui";
import { ProvedorSessao, useSessao } from "./lib/auth";
import { Avaliar } from "./pages/Avaliar";
import { Cadastro } from "./pages/Cadastro";
import { Entrar } from "./pages/Entrar";
import { Inicio } from "./pages/Inicio";
import { MinhaConta } from "./pages/MinhaConta";
import { Painel } from "./pages/Painel";
import { Prestador } from "./pages/Prestador";
import { ValidarAvaliacao } from "./pages/ValidarAvaliacao";

/** Exige login (e, opcionalmente, um papel). Sem sessão, manda para o login e volta depois. */
function Protegida({ papel, children }: { papel?: "CLIENTE" | "ADMIN"; children: ReactNode }) {
  const { usuario, carregando, saiuAgora } = useSessao();
  const location = useLocation();
  if (carregando)
    return (
      <div className="mx-auto max-w-6xl px-4">
        <Carregando />
      </div>
    );
  if (!usuario && saiuAgora) return null; // a navegação de logout já está a caminho
  if (!usuario) return <Navigate to={`/entrar?proximo=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (papel && usuario.papel !== papel)
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-bold">Acesso restrito</h1>
        <p className="mt-2 text-stone-600">
          {papel === "ADMIN" ? "Esta área é só para administradores." : "Administradores validam avaliações, mas não as enviam."}
        </p>
        <LinkBotao to="/" className="mt-6">
          Ir para a busca
        </LinkBotao>
      </div>
    );
  return <>{children}</>;
}

/** Depois de um logout, a próxima troca de página volta a proteger as rotas normalmente. */
function LimparSaidaAoNavegar() {
  const { pathname } = useLocation();
  const { limparSaida } = useSessao();
  useEffect(() => limparSaida(), [pathname, limparSaida]);
  return null;
}

export default function App() {
  return (
    <ProvedorSessao>
      <BrowserRouter>
        <LimparSaidaAoNavegar />
        <div className="flex min-h-dvh flex-col">
          <Cabecalho />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<Inicio />} />
              <Route path="/prestadores/:id" element={<Prestador />} />
              <Route path="/entrar" element={<Entrar />} />
              <Route path="/cadastro" element={<Cadastro />} />
              <Route
                path="/avaliar"
                element={
                  <Protegida papel="CLIENTE">
                    <Avaliar />
                  </Protegida>
                }
              />
              <Route
                path="/minha-conta"
                element={
                  <Protegida papel="CLIENTE">
                    <MinhaConta />
                  </Protegida>
                }
              />
              <Route
                path="/admin"
                element={
                  <Protegida papel="ADMIN">
                    <Painel />
                  </Protegida>
                }
              />
              <Route
                path="/admin/avaliacoes/:id"
                element={
                  <Protegida papel="ADMIN">
                    <ValidarAvaliacao />
                  </Protegida>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <footer className="border-t border-stone-200 bg-white py-5 text-center text-xs text-stone-500">
            Avalia Prestadores · MVP desenvolvido para ECOT11A – Laboratório de Engenharia de Software I (UNIFEI)
          </footer>
        </div>
      </BrowserRouter>
    </ProvedorSessao>
  );
}
