/**
 * Dados de demonstração. ATENÇÃO: apaga todos os dados do banco antes de inserir.
 * Contas criadas:
 *   admin@avaliaprestadores.dev / Admin@1234   (administrador)
 *   cliente@exemplo.com         / Cliente@1234 (cliente)
 */
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcrypt";
import { sql } from "drizzle-orm";
import { config } from "../config.js";
import { normalizar } from "../lib/texto.js";
import { db, pool } from "./index.js";
import { avaliacoes, categorias, comprovantes, prestadorCategorias, prestadores, usuarios } from "./schema.js";

/* CPF válido e determinístico a partir de um número */
let semente = 20261112;
function aleatorio() {
  semente = (semente * 1103515245 + 12345) % 2147483648;
  return semente / 2147483648;
}
function gerarCpf(): string {
  const base = Array.from({ length: 9 }, () => Math.floor(aleatorio() * 10));
  const dv = (nums: number[], peso: number) => {
    const soma = nums.reduce((s, n, i) => s + n * (peso - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = dv(base, 10);
  const d2 = dv([...base, d1], 11);
  return [...base, d1, d2].join("");
}
const diasAtras = (d: number, horas = 0) => new Date(Date.now() - d * 864e5 - horas * 36e5);

/* PDF mínimo de exemplo para os comprovantes das avaliações pendentes */
function pdfExemplo(titulo: string, linhas: string[]): Buffer {
  const texto = [titulo, ...linhas]
    .map((l, i) => `BT /F1 ${i === 0 ? 16 : 12} Tf 60 ${760 - i * 24} Td (${l.replace(/[()\\]/g, "")}) Tj ET`)
    .join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(texto, "latin1")} >>\nstream\n${texto}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const NOMES_CATEGORIAS = [
  "Babá",
  "Cuidador(a) de idosos",
  "Diarista",
  "Eletricista",
  "Encanador",
  "Jardineiro",
  "Marceneiro",
  "Montador de móveis",
  "Pedreiro",
  "Pintor",
];

const PRESTADORES: [string, string[]][] = [
  ["José Carlos da Silva", ["Pedreiro"]],
  ["Antônio Pereira", ["Pedreiro", "Pintor"]],
  ["Maria Aparecida Souza", ["Diarista"]],
  ["Ana Paula Ribeiro", ["Cuidador(a) de idosos"]],
  ["João Batista Gomes", ["Eletricista"]],
  ["Francisco Alves", ["Encanador"]],
  ["Luiz Fernando Costa", ["Eletricista", "Encanador"]],
  ["Sebastião Rodrigues", ["Jardineiro"]],
  ["Marcos Vinícius Lima", ["Marceneiro", "Montador de móveis"]],
  ["Rita de Cássia Oliveira", ["Diarista", "Babá"]],
  ["Paulo Henrique Martins", ["Pintor"]],
  ["Benedito Santos", ["Pedreiro"]],
  ["Juliana Ferreira", ["Babá"]],
  ["Raimundo Nonato Araújo", ["Montador de móveis"]],
  ["Cláudia Regina Barbosa", ["Cuidador(a) de idosos", "Diarista"]],
  ["Edson Moreira", ["Encanador", "Pedreiro"]],
  ["Vanessa Cristina Dias", ["Diarista"]],
  ["Geraldo Magela Teixeira", ["Jardineiro", "Pintor"]],
  ["Roberto Carlos Nunes", ["Eletricista"]],
  ["Silvana Mendes", ["Cuidador(a) de idosos"]],
  ["José Carlos Pereira", ["Marceneiro"]], // homônimo parcial de "José Carlos da Silva"
  ["Adriano Lopes", ["Pintor", "Montador de móveis"]],
];

const COMENTARIOS: Record<number, string[]> = {
  5: [
    "Excelente trabalho, pontual e caprichoso. Recomendo!",
    "Muito profissional, deixou tudo limpo no final.",
    "Cumpriu o prazo combinado e o preço foi justo.",
    "Atencioso e honesto, já contratei de novo.",
  ],
  4: ["Bom serviço, só atrasou um pouco no primeiro dia.", "Trabalho bem feito, comunicação poderia ser melhor.", "Gostei do resultado, recomendo."],
  3: ["Serviço razoável, precisou de alguns retoques.", "Fez o combinado, mas demorou mais que o previsto."],
  2: ["Deixou sujeira e precisei chamar de novo para corrigir.", "Atrasou vários dias sem avisar."],
  1: ["Não terminou o serviço e não atendia o telefone."],
  0: ["Cobrou adiantado e não apareceu."],
};

async function main() {
  console.log("Limpando dados…");
  await db.execute(
    sql`TRUNCATE TABLE comprovantes, avaliacoes, prestador_categorias, prestadores, categorias, usuarios RESTART IDENTITY CASCADE`,
  );
  fs.mkdirSync(config.pastaUploads, { recursive: true });
  for (const f of fs.readdirSync(config.pastaUploads)) fs.rmSync(path.join(config.pastaUploads, f)); // comprovantes antigos

  const cats = await db.insert(categorias).values(NOMES_CATEGORIAS.map((nome) => ({ nome }))).returning();
  const catId = new Map(cats.map((c) => [c.nome, c.id]));

  const hashAdmin = await bcrypt.hash("Admin@1234", config.bcryptCusto);
  const hashCliente = await bcrypt.hash("Cliente@1234", config.bcryptCusto);
  const [admin] = await db
    .insert(usuarios)
    .values({ email: "admin@avaliaprestadores.dev", senhaHash: hashAdmin, papel: "ADMIN" })
    .returning();
  const [cliente] = await db
    .insert(usuarios)
    .values({ email: "cliente@exemplo.com", senhaHash: hashCliente, cpf: gerarCpf(), consentimentoLGPD: new Date() })
    .returning();
  // Outros clientes que escreveram as avaliações já publicadas
  const outros = await db
    .insert(usuarios)
    .values(
      Array.from({ length: 8 }, (_, i) => ({
        email: `avaliador${i + 1}@exemplo.com`,
        senhaHash: hashCliente,
        cpf: gerarCpf(),
        consentimentoLGPD: new Date(),
      })),
    )
    .returning();

  console.log("Criando prestadores e avaliações…");
  const criados = [];
  for (const [nome, categoriasDoPrestador] of PRESTADORES) {
    const [p] = await db
      .insert(prestadores)
      .values({ nome, nomeBusca: normalizar(nome), cpf: gerarCpf(), validado: true, criadoEm: diasAtras(200) })
      .returning();
    await db
      .insert(prestadorCategorias)
      .values(categoriasDoPrestador.map((c) => ({ prestadorId: p.id, categoriaId: catId.get(c)! })));
    criados.push(p);

    // Perfil de qualidade do prestador: tende a notas altas ou baixas
    const tendencia = aleatorio();
    const quantas = Math.floor(aleatorio() * 7); // 0 a 6 avaliações
    let soma = 0;
    for (let i = 0; i < quantas; i++) {
      const base = tendencia > 0.75 ? 5 : tendencia > 0.4 ? 4 : tendencia > 0.15 ? 3 : 1;
      const nota = Math.max(0, Math.min(5, base + Math.round((aleatorio() - 0.5) * 2)));
      const lista = COMENTARIOS[nota];
      const dias = 10 + Math.floor(aleatorio() * 150);
      await db.insert(avaliacoes).values({
        nota,
        comentario: aleatorio() > 0.2 ? lista[Math.floor(aleatorio() * lista.length)] : "",
        status: "APROVADA",
        clienteId: outros[i].id,
        prestadorId: p.id,
        validadorId: admin.id,
        criadaEm: diasAtras(dias + 1),
        validadaEm: diasAtras(dias),
      });
      soma += nota;
    }
    await db
      .update(prestadores)
      .set({ mediaNotas: quantas ? Math.round((soma / quantas) * 10) / 10 : 0, totalAvaliacoes: quantas })
      .where(sql`${prestadores.id} = ${p.id}`);
  }

  console.log("Criando avaliações pendentes para o painel do administrador…");
  // Um prestador novo, cadastrado por um cliente junto com a avaliação (RN05)
  const [novo] = await db
    .insert(prestadores)
    .values({ nome: "Valdir Correia", nomeBusca: normalizar("Valdir Correia"), cpf: gerarCpf(), criadoPorId: outros[1].id })
    .returning();
  await db.insert(prestadorCategorias).values({ prestadorId: novo.id, categoriaId: catId.get("Pedreiro")! });

  const pendentes = [
    { autor: outros[0], prestador: criados[4], nota: 5, comentario: "Trocou toda a fiação da cozinha em um dia.", dias: 4, tipo: "PAGAMENTO" as const },
    { autor: outros[1], prestador: novo, nota: 4, comentario: "Fez o muro do quintal, ficou ótimo.", dias: 1, tipo: "CONTRATO" as const },
    { autor: outros[7], prestador: criados[2], nota: 2, comentario: "Faltou em duas diárias.", dias: 0, tipo: "PAGAMENTO" as const },
  ];
  for (const [i, pd] of pendentes.entries()) {
    const [a] = await db
      .insert(avaliacoes)
      .values({ nota: pd.nota, comentario: pd.comentario, clienteId: pd.autor.id, prestadorId: pd.prestador.id, criadaEm: diasAtras(pd.dias, 2) })
      .returning();
    const arquivo = `exemplo-${i + 1}.pdf`;
    fs.writeFileSync(
      path.join(config.pastaUploads, arquivo),
      pdfExemplo(pd.tipo === "CONTRATO" ? "Contrato de prestacao de servico (exemplo)" : "Comprovante de pagamento PIX (exemplo)", [
        `Prestador: ${normalizar(pd.prestador.nome).toUpperCase()}`,
        `Contratante: ${pd.autor.email}`,
        `Data: ${diasAtras(pd.dias + 7).toLocaleDateString("pt-BR")}`,
        "Documento ficticio gerado para demonstracao do MVP.",
      ]),
    );
    await db.insert(comprovantes).values({
      tipo: pd.tipo,
      caminhoArquivo: arquivo,
      nomeOriginal: pd.tipo === "CONTRATO" ? "contrato.pdf" : "comprovante-pix.pdf",
      mimeType: "application/pdf",
      avaliacaoId: a.id,
    });
  }

  console.log(`Pronto: ${cats.length} categorias, ${criados.length + 1} prestadores, ${2 + outros.length} usuários.`);
  console.log("Administrador: admin@avaliaprestadores.dev / Admin@1234");
  console.log("Cliente:       cliente@exemplo.com / Cliente@1234");
  void cliente;
}

await main();
await pool.end();
