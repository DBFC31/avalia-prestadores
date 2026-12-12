# Avalia Prestadores

**Autor:** Daniel Baracat Franqueira Cavazza
**Disciplina:** ECOT11A – Laboratório de Engenharia de Software I (UNIFEI)

Sistema web para consultar e registrar avaliações de **prestadores de serviços informais** (pedreiros, diaristas, eletricistas, cuidadores etc.). Qualquer pessoa busca prestadores por nome, CPF, categoria e nota, sem precisar de conta. Para avaliar, o usuário cria uma conta vinculada ao CPF e anexa um **comprovante de contratação** (contrato ou comprovante de pagamento). A avaliação só é publicada depois que um administrador confere o comprovante, e o cliente recebe o resultado por e-mail.

![Tela de busca](docs/telas/1-busca.png)

## Como funciona

### Quem usa o sistema

| Papel | O que pode fazer |
| --- | --- |
| **Visitante** | Buscar prestadores e ver os perfis, sem criar conta |
| **Cliente** | Criar conta com CPF, avaliar prestadores anexando um comprovante, acompanhar o status das avaliações e excluí-las, editar ou excluir a conta |
| **Administrador** | Conferir os comprovantes no painel de validação e aprovar ou rejeitar as avaliações |

A conta de administrador não é criada pelo site: ela vem dos dados de demonstração (veja [Contas de demonstração](#contas-de-demonstração)).

### O caminho de uma avaliação

1. **Envio.** O cliente escolhe o prestador, dá uma nota inteira de 0 a 5, escreve um comentário (opcional) e anexa o comprovante de contratação (PDF, JPG ou PNG de até 5 MB). Se o prestador ainda não está cadastrado, o cliente informa o CPF, o nome e a categoria dele.
2. **Conferência pela API.** O back-end valida o CPF, a nota e o arquivo e aplica as regras de negócio: cada cliente tem no máximo uma avaliação ativa por prestador, e ninguém avalia o próprio CPF. A avaliação é gravada como **pendente** e não aparece no site. O comprovante é salvo com um nome aleatório numa pasta privada, que só administradores acessam.
3. **Validação.** O painel do administrador lista as pendentes da mais antiga para a mais nova, com o prazo de 2 dias úteis. O administrador abre o comprovante e decide:
   - **Aprovar:** a avaliação é publicada e a média do prestador é recalculada, contando só as aprovadas. Se o prestador era novo, ele passa a aparecer na busca.
   - **Rejeitar:** o administrador informa o motivo e nada é publicado. O cliente pode enviar uma nova avaliação depois.
4. **Aviso.** Nos dois casos o cliente recebe um e-mail com o resultado e o vê em **Minha conta**.
5. **Exclusão.** Enquanto a avaliação estiver pendente ou publicada, o cliente pode excluí-la em **Minha conta**. Ela sai do site e da fila de validação, o comprovante é apagado e a média do prestador é recalculada. Depois disso, o cliente pode avaliar o mesmo prestador de novo.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> PENDENTE: cliente envia com comprovante
    PENDENTE --> APROVADA: administrador aprova
    PENDENTE --> REJEITADA: administrador rejeita com motivo
    PENDENTE --> REMOVIDA: cliente exclui a avaliação ou a conta
    APROVADA --> REMOVIDA: cliente exclui a avaliação ou a conta
```

Quando o cliente exclui a conta, as avaliações dele saem do site, os comprovantes são apagados e as médias dos prestadores são recalculadas (LGPD).

### Arquitetura

O site é uma aplicação React que conversa com uma API REST em `/api`, trocando JSON. Depois do login, o navegador guarda um token JWT, válido por 2 horas, e o envia em cada requisição. Quando o token expira, o site volta para a tela de login.

O back-end é dividido em camadas, e cada uma só fala com a de baixo:

```mermaid
flowchart LR
    N["Navegador<br/>(React)"] -->|"HTTP /api<br/>JSON + JWT"| M["Middleware<br/>login e papel"]
    M --> C["Controllers<br/>rotas"]
    C --> S["Services<br/>regras de negócio"]
    S --> R["Repositories<br/>Drizzle ORM"]
    R --> DB[("PostgreSQL")]
    S --> E["E-mail<br/>(Nodemailer)"]
    S --> U["Comprovantes<br/>(pasta privada)"]
    SH["shared<br/>validações Zod"] -.-> N
    SH -.-> S
```

- **Middleware:** confere o token e o papel do usuário (cliente ou administrador) antes de chegar à rota.
- **Controllers:** recebem a requisição HTTP e devolvem a resposta.
- **Services:** concentram as regras de negócio (uma avaliação por prestador, bloqueio de login após 5 tentativas erradas por 15 minutos, prazo de validação, recálculo da média).
- **Repositories:** são a única parte que acessa o banco.
- **shared:** pacote com as validações (CPF, nota, cadastro) usadas tanto pelo formulário do site quanto pela API, para que os dois aceitem e recusem exatamente os mesmos dados.

---

## Como executar localmente

### 1. Pré-requisitos

- [Node.js](https://nodejs.org/) **20 ou superior** (testado com o 22)
- **PostgreSQL 16**, por **uma** destas opções:
  - **Opção A (recomendada):** [Docker Desktop](https://www.docker.com/products/docker-desktop/). O banco sobe com um comando.
  - **Opção B:** PostgreSQL instalado no computador ([download](https://www.postgresql.org/download/)).

### 2. Baixar o projeto e instalar as dependências

Clone o repositório (ou baixe o ZIP pelo botão **Code** do GitHub) e, na pasta do projeto (onde está este README), instale as dependências:

```bash
npm install
```

### 3. Subir o banco de dados

**Opção A — Docker:**

```bash
npm run db:up
```

Esse comando cria um PostgreSQL na porta 5432 com usuário `avalia`, senha `avalia` e banco `avalia_prestadores`.

**Opção B — PostgreSQL instalado:** abra o **SQL Shell (psql)** ou o **pgAdmin**, conecte como `postgres` e execute:

```sql
CREATE ROLE avalia LOGIN PASSWORD 'avalia' CREATEDB;
CREATE DATABASE avalia_prestadores OWNER avalia;
```

> Se preferir usar outro usuário ou senha, rode o passo 4 uma vez e depois ajuste `DATABASE_URL` em `backend/.env`.

### 4. Criar as tabelas e os dados de demonstração

```bash
npm run setup
```

Esse comando cria o arquivo `backend/.env` (a partir de `backend/.env.example`), aplica as migrações do banco e insere categorias, prestadores, avaliações e as contas de teste.

> ⚠️ O `setup` **apaga todos os dados** do banco antes de inserir os de demonstração. Rode de novo sempre que quiser voltar ao estado inicial.

### 5. Rodar o sistema

```bash
npm run dev
```

Esse comando inicia a API em `http://localhost:3333/api` e o site em **http://localhost:5173**. Abra o site no navegador.

### Contas de demonstração

| Papel | E-mail | Senha |
| --- | --- | --- |
| Administrador | `admin@avaliaprestadores.dev` | `Admin@1234` |
| Cliente | `cliente@exemplo.com` | `Cliente@1234` |

Você também pode criar uma conta nova pela tela **Criar conta**. É preciso um CPF válido; geradores de CPF para teste funcionam.

---

## Roteiro para testar o fluxo principal

1. **Buscar:** na página inicial, digite um nome (ex.: `jose`) ou use só os filtros de categoria e nota.
2. **Ver perfil:** clique em um prestador para ver a média, a distribuição das notas e as avaliações.
3. **Avaliar:** clique em **Avaliar este prestador**. Sem login, o sistema pede para entrar e depois volta ao formulário. Entre como cliente, escolha as estrelas, o tipo de comprovante e anexe um PDF, JPG ou PNG.
4. **Prestador novo:** em **Avaliar um prestador**, informe um CPF que não está cadastrado. O formulário pede nome e categoria, e o prestador só aparece na busca depois que a avaliação for aprovada.
5. **Validar:** saia e entre como administrador. O **Painel de validação** lista as pendentes com o prazo de 2 dias úteis. Abra uma, veja o comprovante e **aprove** ou **rejeite** (com motivo).
6. **E-mail:** o resultado é enviado ao cliente. Sem servidor SMTP configurado, o e-mail aparece **no terminal** onde o `npm run dev` está rodando.
7. **Minha conta:** como cliente, veja o status das suas avaliações, exclua uma avaliação pendente ou publicada, troque e-mail ou senha, ou exclua a conta. As exclusões apagam os comprovantes e recalculam as médias (LGPD).

Para testar com uma caixa de e-mail de verdade (ex.: [Mailtrap](https://mailtrap.io/)), preencha `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` e `SMTP_PASS` em `backend/.env`.

---

## Testes automatizados

O projeto tem 100 testes automatizados em três níveis. Eles cobrem os casos de teste CT01 a CT16 do documento de software.

| Nível | Ferramenta | Onde | O que cobre |
| --- | --- | --- | --- |
| Unidade | Vitest | `shared/test`, `backend/test/unidade` | Validação de CPF, nota de 0 a 5, cadastro, máscara do CPF, prazo em dias úteis |
| Integração | Vitest + Supertest | `backend/test/integracao` | Todos os endpoints da API com PostgreSQL real: cadastro, login e bloqueio, busca e filtros, avaliação, validação, e-mails, permissões, exclusão de avaliação e de conta e desempenho com 10.000 prestadores |
| Ponta a ponta | Playwright | `e2e/` | Fluxos completos no navegador, em 1366 px e em 360 px de largura |

### Como rodar

Com o banco rodando (passo 3 acima):

```bash
npm test             # unidade + integração (cerca de 20 s)
npm run test:e2e     # ponta a ponta no navegador (cerca de 40 s)
npm run test:todos   # tudo
```

Na **primeira vez** que rodar os testes ponta a ponta, baixe o navegador usado pelo Playwright:

```bash
npx playwright install chromium
```

Os testes **não mexem nos seus dados**. Eles usam dois bancos próprios, `avalia_prestadores_teste` e `avalia_prestadores_e2e`, criados automaticamente no mesmo servidor PostgreSQL. A API e o site dos testes ponta a ponta sobem nas portas 3334 e 5174, então dá para rodá-los com o `npm run dev` aberto. O relatório do Playwright fica em `playwright-report/` (`npx playwright show-report`).

### Casos de teste do documento

| Caso | O que verifica | Teste |
| --- | --- | --- |
| CT01 | Cadastro com CPF repetido é recusado | Integração (`auth.test.ts`) |
| CT02 | Senha guardada como hash bcrypt | Integração (`auth.test.ts`) |
| CT03 | Bloqueio após 5 tentativas erradas | Integração e ponta a ponta (`sessao.spec.ts`) |
| CT04 | Token expirado: 401 e volta ao login | Integração e ponta a ponta (`sessao.spec.ts`) |
| CT05 | Homônimos com CPF mascarado | Integração e ponta a ponta (`busca.spec.ts`) |
| CT06 | Filtro de categoria e nota sem texto | Integração e ponta a ponta (`busca.spec.ts`) |
| CT07 | Busca com p95 < 2 s com 10.000 prestadores | Integração (`desempenho.test.ts`) |
| CT08 | Nota 6, −1 ou 2,5 recusada | Unidade e integração (`avaliacao.test.ts`) |
| CT09 | Visitante que clica em Avaliar vai ao login | Integração e ponta a ponta (`fluxo-avaliacao.spec.ts`) |
| CT10 | Rejeição sem publicar, com e-mail ao cliente | Integração e ponta a ponta |
| CT11 | Segunda avaliação do mesmo prestador recusada | Integração e ponta a ponta |
| CT12 | Telas sem rolagem horizontal em 360 px | Ponta a ponta (`celular.spec.ts`) |
| CT13 | Prestador novo só aparece após a aprovação | Integração e ponta a ponta |
| CT14 | Exclusão de conta apaga comprovantes e recalcula a média | Integração (`conta.test.ts`) e ponta a ponta |
| CT15 | Cliente não pode avaliar a si mesmo (RN07) | Integração (`avaliacao.test.ts`) |
| CT16 | Cliente exclui a própria avaliação: ela sai do perfil, o comprovante é apagado e a média é recalculada | Integração (`exclusao-avaliacao.test.ts`) e ponta a ponta (`exclusao-avaliacao.spec.ts`) |

A saída da última execução completa está em [`docs/testes/resultado-testes.txt`](docs/testes/resultado-testes.txt).

---

## Funcionalidades do MVP

| Nível (roteiro) | Funcionalidade | Requisitos |
| --- | --- | --- |
| Básico | Cadastro com CPF, e-mail e senha; login e logout | RF01, RF02 |
| Básico | Busca por nome ou CPF, filtros por categoria e nota mínima, ordenação | RF04, RF05 |
| Básico | Perfil do prestador com média, distribuição e avaliações aprovadas | RF06 |
| Básico | Envio de avaliação (0 a 5 estrelas) com comprovante anexado | RF07 |
| Intermediário | Edição de perfil (e-mail e senha) e exclusão de conta | RF11 |
| Intermediário | Persistência em PostgreSQL com migrações versionadas | RNF08 |
| Intermediário | Ciclo completo das avaliações: criar, consultar, aprovar ou rejeitar e excluir | RF07, RF09, RF12 |
| Avançado | Regras de negócio: uma avaliação ativa por cliente e prestador, nota inteira, CPF validado, ninguém avalia a si mesmo, bloqueio após 5 tentativas de login | RN01–RN07, RF03 |
| Avançado | Cadastro de prestador novo junto com a avaliação, validado na aprovação | RF08, RN05 |
| Avançado | Notificação por e-mail do resultado da validação | RF10 |
| Avançado | Painel com fila por prazo (atrasada / vence hoje / no prazo) | RNF07 |

**Segurança e LGPD:**
- As senhas são guardadas com bcrypt (custo 10).
- O token JWT expira em 2 h.
- O CPF aparece mascarado ao público (`***.456.789-**`).
- Os comprovantes ficam fora de qualquer pasta pública e só são entregues a administradores.
- A exclusão da conta apaga os dados pessoais e os comprovantes, e a exclusão de uma avaliação apaga o comprovante dela.

---

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Front-end | React 19 + Vite + TypeScript, Tailwind CSS, React Router |
| Back-end | Node.js + Express 5 + TypeScript |
| Banco de dados | PostgreSQL 16 |
| ORM / migrações | Drizzle ORM + drizzle-kit |
| Autenticação | bcrypt + JSON Web Token |
| Validação | Zod (o mesmo esquema valida front e back, no pacote `shared`) |
| Upload | Multer (PDF/JPG/PNG até 5 MB) |
| E-mail | Nodemailer (SMTP ou terminal em desenvolvimento) |
| Testes | Vitest (unidade e integração), Supertest (API), Playwright (navegador) |

## Estrutura

```
avalia-prestadores/
├── shared/            Validações comuns (CPF, nota, cadastro…) usadas pelo front e pelo back
│   └── test/          Testes de unidade das validações
├── backend/
│   ├── drizzle/       Migrações SQL do banco
│   └── src/
│       ├── controllers/   Rotas HTTP (recebem a requisição, devolvem JSON)
│       ├── middleware/    Autenticação JWT e controle de papel (cliente/admin)
│       ├── services/      Regras de negócio
│       ├── repositories/  Único acesso ao banco
│       ├── db/            Esquema, migração e dados de demonstração
│       └── lib/           E-mail, upload, erros
│   └── test/          Testes de unidade e de integração da API (inclui o de desempenho)
├── e2e/               Testes ponta a ponta no navegador (Playwright)
├── docs/testes/       Saída da última execução dos testes
├── frontend/src/
│   ├── pages/         Telas (busca, perfil, avaliar, minha conta, painel, validação)
│   ├── components/    Componentes de interface
│   └── lib/           Cliente da API e sessão
└── docker-compose.yml PostgreSQL para desenvolvimento
```

## Principais endpoints da API

| Método e rota | Função |
| --- | --- |
| `POST /api/auth/register` · `POST /api/auth/login` | Cadastro e login |
| `GET /api/categories` | Categorias para os filtros |
| `GET /api/providers?q=&categories=&minRating=&sort=&page=` | Busca |
| `GET /api/providers/:id` | Perfil do prestador |
| `GET /api/providers/cpf/:cpf` | Verifica se o CPF do prestador já está cadastrado (exige login) |
| `POST /api/reviews` (multipart) | Envia avaliação com comprovante |
| `GET /api/admin/reviews?status=PENDENTE` | Fila de validação |
| `GET /api/admin/reviews/:id` · `GET …/comprovante` | Detalhe e arquivo do comprovante |
| `PATCH /api/admin/reviews/:id` | Aprova ou rejeita |
| `GET` · `PATCH` · `DELETE /api/me` | Perfil, edição e exclusão da conta |
| `GET /api/me/reviews` | Avaliações do próprio cliente, com o status |
| `DELETE /api/me/reviews/:id` | Exclui uma avaliação própria pendente ou publicada |

## Telas

| Perfil do prestador | Avaliar |
| --- | --- |
| ![Perfil](docs/telas/2-perfil-prestador.png) | ![Avaliar](docs/telas/3-avaliar.png) |
| **Painel de validação** | **Validar avaliação** |
| ![Painel](docs/telas/4-painel-validacao.png) | ![Validar](docs/telas/5-validar-avaliacao.png) |

## Problemas comuns

- **`ECONNREFUSED` ao rodar `npm run setup`:** o PostgreSQL não está rodando. Confira o passo 3.
- **Porta 5432 já em uso:** já existe outro PostgreSQL no computador. Use a opção B com ele, ou troque a porta no `docker-compose.yml` e em `DATABASE_URL`.
- **"Não foi possível conectar ao servidor" no site:** a API não subiu. Veja o terminal do `npm run dev`.
- **Os testes não conseguem criar o banco de teste:** o usuário do PostgreSQL precisa da permissão `CREATEDB` (o Docker já dá). Sem ela, crie os bancos à mão: `CREATE DATABASE avalia_prestadores_teste OWNER avalia;` e `CREATE DATABASE avalia_prestadores_e2e OWNER avalia;`.
- **`npm run test:e2e` diz que o navegador não está instalado:** rode `npx playwright install chromium`.
