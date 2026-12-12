import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { cadastroSchema, formatarCpf } from "@avalia/shared";
import { Aviso, Botao, Campo, Cartao, Entrada } from "../components/ui";
import { api, ApiErro, type Usuario } from "../lib/api";
import { useSessao } from "../lib/auth";

export function Cadastro() {
  const { entrar } = useSessao();
  const navegar = useNavigate();
  const [params] = useSearchParams();
  const proximo = params.get("proximo");
  const [form, setForm] = useState({ cpf: "", email: "", senha: "", confirmar: "", consentimentoLGPD: false });
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState("");
  const [enviando, setEnviando] = useState(false);

  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErroGeral("");
    // Mesmo esquema de validação usado pela API (pacote compartilhado)
    const r = cadastroSchema.safeParse(form);
    const novosErros: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) novosErros[String(i.path[0])] ??= i.message;
    if (form.senha && form.confirmar !== form.senha) novosErros.confirmar = "As senhas não conferem";
    setErros(novosErros);
    if (Object.keys(novosErros).length) return;

    setEnviando(true);
    try {
      const resp = await api<{ token: string; usuario: Usuario }>("/auth/register", { method: "POST", json: r.data });
      entrar(resp.token, resp.usuario);
      navegar(proximo && proximo.startsWith("/") ? proximo : "/", { replace: true });
    } catch (err) {
      if (err instanceof ApiErro) {
        setErros(err.campos);
        if (!Object.keys(err.campos).length) setErroGeral(err.message);
      } else setErroGeral("Falha no cadastro");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-1 text-2xl font-bold tracking-tight">Criar conta</h1>
      <p className="mb-6 text-stone-600">A conta é vinculada ao seu CPF, para que cada pessoa avalie um prestador só uma vez.</p>
      <Cartao>
        <form onSubmit={enviar} className="space-y-4" noValidate>
          {erroGeral && <Aviso>{erroGeral}</Aviso>}
          <Campo rotulo="CPF" erro={erros.cpf}>
            <Entrada
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              value={form.cpf}
              onChange={(e) => set("cpf", formatarCpf(e.target.value))}
              invalido={!!erros.cpf}
            />
          </Campo>
          <Campo rotulo="E-mail" erro={erros.email} ajuda="É para este e-mail que enviamos o resultado das suas avaliações.">
            <Entrada type="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} invalido={!!erros.email} />
          </Campo>
          <Campo rotulo="Senha" erro={erros.senha} ajuda="Mínimo de 8 caracteres.">
            <Entrada type="password" autoComplete="new-password" value={form.senha} onChange={(e) => set("senha", e.target.value)} invalido={!!erros.senha} />
          </Campo>
          <Campo rotulo="Confirmar senha" erro={erros.confirmar}>
            <Entrada
              type="password"
              autoComplete="new-password"
              value={form.confirmar}
              onChange={(e) => set("confirmar", e.target.value)}
              invalido={!!erros.confirmar}
            />
          </Campo>
          <div>
            <label className="flex items-start gap-2.5 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={form.consentimentoLGPD}
                onChange={(e) => set("consentimentoLGPD", e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-marca-700"
              />
              <span>
                Autorizo o uso do meu CPF e e-mail para identificar minhas avaliações, conforme a LGPD. Meu CPF não é exibido publicamente e
                posso excluir minha conta a qualquer momento.
              </span>
            </label>
            {erros.consentimentoLGPD && <p className="mt-1 text-sm text-red-600">{erros.consentimentoLGPD}</p>}
          </div>
          <Botao type="submit" carregando={enviando} className="w-full">
            Criar conta
          </Botao>
        </form>
      </Cartao>
      <p className="mt-4 text-center text-sm text-stone-600">
        Já tem conta?{" "}
        <Link to={`/entrar${proximo ? `?proximo=${encodeURIComponent(proximo)}` : ""}`} className="font-medium text-marca-700 hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
