// Cadastro, login, bloqueio e sessão (RF01–RF03, RNF01–RNF03).
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { usuarios } from "../../src/db/schema.js";
import { api, cpfValido, criarCliente, limparBanco, tokenDe } from "../apoio.js";

beforeEach(limparBanco);

describe("Cadastro (RF01, RN01)", () => {
  it("cria a conta e devolve token e CPF mascarado", async () => {
    const cpf = cpfValido();
    const r = await api().post("/api/auth/register").send({ cpf, email: "ana@teste.dev", senha: "SenhaForte1", consentimentoLGPD: true });
    expect(r.status).toBe(201);
    expect(r.body.token).toBeTruthy();
    expect(r.body.usuario.cpf).toMatch(/^\*\*\*\.\d{3}\.\d{3}-\*\*$/);
  });

  it("CT01: recusa CPF já cadastrado e não cria outra conta", async () => {
    const c = await criarCliente("primeiro@teste.dev");
    const r = await api().post("/api/auth/register").send({ cpf: c.cpf, email: "outro@teste.dev", senha: "SenhaForte1", consentimentoLGPD: true });
    expect(r.status).toBe(409);
    expect(r.body.campos.cpf).toBe("CPF já cadastrado");
    expect(await db.select().from(usuarios)).toHaveLength(1);
  });

  it("recusa e-mail repetido, CPF inválido, senha curta e falta de consentimento", async () => {
    await criarCliente("repetido@teste.dev");
    const base = { cpf: cpfValido(), email: "novo@teste.dev", senha: "SenhaForte1", consentimentoLGPD: true };
    expect((await api().post("/api/auth/register").send({ ...base, email: "repetido@teste.dev" })).status).toBe(409);
    expect((await api().post("/api/auth/register").send({ ...base, cpf: "111.111.111-11" })).status).toBe(400);
    expect((await api().post("/api/auth/register").send({ ...base, senha: "123" })).status).toBe(400);
    expect((await api().post("/api/auth/register").send({ ...base, consentimentoLGPD: false })).status).toBe(400);
  });

  it("CT02: guarda a senha só como hash bcrypt com custo 10 (RNF01)", async () => {
    await criarCliente("hash@teste.dev", "SenhaForte1");
    const [u] = await db.select().from(usuarios).where(eq(usuarios.email, "hash@teste.dev"));
    expect(u.senhaHash).toMatch(/^\$2[aby]\$10\$/);
    expect(u.senhaHash).not.toContain("SenhaForte1");
  });
});

describe("Login e bloqueio (RF02, RF03, RNF03)", () => {
  it("entra com e-mail e senha corretos", async () => {
    await criarCliente("login@teste.dev", "SenhaForte1");
    const r = await api().post("/api/auth/login").send({ email: "login@teste.dev", senha: "SenhaForte1" });
    expect(r.status).toBe(200);
    expect(r.body.token).toBeTruthy();
  });

  it("dá a mesma resposta para e-mail inexistente e senha errada", async () => {
    await criarCliente("existe@teste.dev");
    const a = await api().post("/api/auth/login").send({ email: "nao-existe@teste.dev", senha: "x" });
    const b = await api().post("/api/auth/login").send({ email: "existe@teste.dev", senha: "errada" });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.erro).toMatch(/^E-mail ou senha incorretos/);
    expect(b.body.erro).toMatch(/^E-mail ou senha incorretos/);
  });

  it("CT03: bloqueia por 15 min após 5 tentativas inválidas, mesmo com a senha certa depois", async () => {
    await criarCliente("bloqueio@teste.dev", "SenhaForte1");
    const respostas = [];
    for (let i = 0; i < 5; i++) respostas.push(await api().post("/api/auth/login").send({ email: "bloqueio@teste.dev", senha: "errada" }));
    expect(respostas.slice(0, 4).map((r) => r.status)).toEqual([401, 401, 401, 401]);
    expect(respostas[3].body.erro).toContain("1 tentativa antes do bloqueio");
    expect(respostas[4].status).toBe(423);

    const certa = await api().post("/api/auth/login").send({ email: "bloqueio@teste.dev", senha: "SenhaForte1" });
    expect(certa.status).toBe(423);
    expect(certa.body.erro).toMatch(/Tente novamente em 1[45] min/);

    // Passado o prazo, a senha certa volta a funcionar
    await db.update(usuarios).set({ bloqueadoAte: new Date(Date.now() - 1000) }).where(eq(usuarios.email, "bloqueio@teste.dev"));
    expect((await api().post("/api/auth/login").send({ email: "bloqueio@teste.dev", senha: "SenhaForte1" })).status).toBe(200);
  });

  it("zera a contagem de falhas depois de um login certo", async () => {
    await criarCliente("zera@teste.dev", "SenhaForte1");
    for (let i = 0; i < 4; i++) await api().post("/api/auth/login").send({ email: "zera@teste.dev", senha: "errada" });
    await api().post("/api/auth/login").send({ email: "zera@teste.dev", senha: "SenhaForte1" });
    const r = await api().post("/api/auth/login").send({ email: "zera@teste.dev", senha: "errada" });
    expect(r.body.erro).toContain("4 tentativas antes do bloqueio");
  });
});

describe("Sessão (RNF02)", () => {
  it("CT04: token expirado recebe HTTP 401", async () => {
    const c = await criarCliente();
    const expirado = tokenDe(c.id, "CLIENTE", -10);
    const r = await api().get("/api/me").set("Authorization", `Bearer ${expirado}`);
    expect(r.status).toBe(401);
    expect(r.body.erro).toMatch(/Sessão expirada/);
  });

  it("recusa requisição sem token, com token adulterado e de conta excluída", async () => {
    const c = await criarCliente();
    expect((await api().get("/api/me")).status).toBe(401);
    expect((await api().get("/api/me").set("Authorization", `Bearer ${c.token}x`)).status).toBe(401);
    await db.delete(usuarios).where(eq(usuarios.id, c.id));
    expect((await api().get("/api/me").set("Authorization", `Bearer ${c.token}`)).status).toBe(401);
  });

  it("o token emitido no login expira em 2 horas", async () => {
    const c = await criarCliente();
    const payload = JSON.parse(Buffer.from(c.token.split(".")[1], "base64url").toString());
    expect(payload.exp - payload.iat).toBe(2 * 60 * 60);
  });
});

describe("Perfil (RF11)", () => {
  it("troca o e-mail e recusa e-mail de outra conta", async () => {
    const a = await criarCliente("a@teste.dev");
    await criarCliente("b@teste.dev");
    const auth = { Authorization: `Bearer ${a.token}` };
    expect((await api().patch("/api/me").set(auth).send({ email: "b@teste.dev" })).status).toBe(409);
    const r = await api().patch("/api/me").set(auth).send({ email: "a.novo@teste.dev" });
    expect(r.status).toBe(200);
    expect(r.body.email).toBe("a.novo@teste.dev");
  });

  it("troca a senha só com a senha atual correta", async () => {
    const c = await criarCliente("senha@teste.dev", "SenhaForte1");
    const auth = { Authorization: `Bearer ${c.token}` };
    expect((await api().patch("/api/me").set(auth).send({ novaSenha: "OutraSenha2" })).status).toBe(400);
    expect((await api().patch("/api/me").set(auth).send({ senhaAtual: "errada", novaSenha: "OutraSenha2" })).status).toBe(400);
    expect((await api().patch("/api/me").set(auth).send({ senhaAtual: "SenhaForte1", novaSenha: "OutraSenha2" })).status).toBe(200);
    expect((await api().post("/api/auth/login").send({ email: "senha@teste.dev", senha: "OutraSenha2" })).status).toBe(200);
  });
});
