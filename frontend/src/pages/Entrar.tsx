import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Aviso, Botao, Campo, Cartao, Entrada } from "../components/ui";
import { api, ApiErro, type Usuario } from "../lib/api";
import { useSessao } from "../lib/auth";

export function Entrar() {
  const { entrar, expirou } = useSessao();
  const navegar = useNavigate();
  const [params] = useSearchParams();
  const proximo = params.get("proximo");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const r = await api<{ token: string; usuario: Usuario }>("/auth/login", { method: "POST", json: { email, senha } });
      entrar(r.token, r.usuario);
      navegar(proximo && proximo.startsWith("/") ? proximo : r.usuario.papel === "ADMIN" ? "/admin" : "/", { replace: true });
    } catch (err) {
      setErro(err instanceof ApiErro ? err.message : "Falha ao entrar");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-1 text-2xl font-bold tracking-tight">Entrar</h1>
      <p className="mb-6 text-stone-600">{proximo?.startsWith("/avaliar") ? "Para avaliar um prestador, entre na sua conta." : "Acesse sua conta para avaliar prestadores."}</p>
      <Cartao>
        <form onSubmit={enviar} className="space-y-4" noValidate>
          {expirou && !erro && <Aviso tipo="info">Sua sessão expirou. Entre novamente.</Aviso>}
          {erro && <Aviso>{erro}</Aviso>}
          <Campo rotulo="E-mail">
            <Entrada type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Campo>
          <Campo rotulo="Senha">
            <Entrada type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
          </Campo>
          <Botao type="submit" carregando={enviando} className="w-full">
            Entrar
          </Botao>
        </form>
      </Cartao>
      <p className="mt-4 text-center text-sm text-stone-600">
        Ainda não tem conta?{" "}
        <Link to={`/cadastro${proximo ? `?proximo=${encodeURIComponent(proximo)}` : ""}`} className="font-medium text-marca-700 hover:underline">
          Criar conta
        </Link>
      </p>
    </div>
  );
}
