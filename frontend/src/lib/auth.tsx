import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, EVENTO_SESSAO_EXPIRADA, tokenStore, type Usuario } from "./api";

interface Sessao {
  usuario: Usuario | null;
  carregando: boolean;
  expirou: boolean;
  /** true logo após um logout intencional: rotas protegidas não redirecionam para o login */
  saiuAgora: boolean;
  limparSaida: () => void;
  entrar: (token: string, usuario: Usuario) => void;
  sair: () => void;
  atualizar: (u: Usuario) => void;
}

const Contexto = createContext<Sessao | null>(null);

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(() => Boolean(tokenStore.get()));
  const [expirou, setExpirou] = useState(false);
  const [saiuAgora, setSaiuAgora] = useState(false);

  useEffect(() => {
    if (!tokenStore.get()) return;
    api<Usuario>("/me")
      .then(setUsuario)
      .catch(() => tokenStore.set(null))
      .finally(() => setCarregando(false));
  }, []);

  useEffect(() => {
    const aoExpirar = () => {
      setUsuario(null);
      setExpirou(true);
    };
    window.addEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar);
    return () => window.removeEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar);
  }, []);

  const entrar = useCallback((token: string, u: Usuario) => {
    tokenStore.set(token);
    setSaiuAgora(false);
    setUsuario(u);
    setExpirou(false);
  }, []);
  const sair = useCallback(() => {
    setSaiuAgora(true);
    tokenStore.set(null);
    setUsuario(null);
  }, []);

  const limparSaida = useCallback(() => setSaiuAgora(false), []);

  return (
    <Contexto.Provider value={{ usuario, carregando, expirou, saiuAgora, limparSaida, entrar, sair, atualizar: setUsuario }}>{children}</Contexto.Provider>
  );
}

export function useSessao() {
  const s = useContext(Contexto);
  if (!s) throw new Error("useSessao fora do ProvedorSessao");
  return s;
}
