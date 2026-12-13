# Fluxos do Pulso (med-planner)

Mapa dos fluxos do sistema, do front ao banco, no estado da branch `main` em 2026-12-13
(commit `0d1f0f5`). Para cada fluxo: passo a passo, arquivos, dados que trafegam, casos de
erro e o que falta. Os itens marcados com **[corrigido]** foram resolvidos na branch
`claude/revisao-geral` (detalhes em [relatorio-revisao.md](relatorio-revisao.md)).

## Visão geral da arquitetura

```mermaid
flowchart LR
  subgraph Browser
    P["Páginas client-side<br/>src/app/(app|auth|public)"]
    AC["src/lib/api-client.ts<br/>(envelope {data}/{error})"]
  end
  subgraph Next["Next.js 16 (Node runtime)"]
    PX["src/proxy.ts<br/>(gate por cookie)"]
    R["Rotas /api/v1/*<br/>Zod → service → JSON"]
    WA["withAuth<br/>src/lib/auth.ts"]
    C["Composition root<br/>src/modules/container.ts"]
    S["Services<br/>src/modules/*/*.service.ts"]
    E["Engine puro<br/>src/engine/*"]
    RP["Repositories (Drizzle)<br/>src/modules/*/*.repository.ts"]
  end
  DB[("Postgres<br/>src/db/schema.ts")]
  RS["Resend (e-mail)"]

  P --> AC --> PX --> R
  R --> WA --> C --> S
  S --> E
  S --> RP --> DB
  R -. reset de senha .-> RS
```

Pontos transversais:

- **Proxy** (`src/proxy.ts` → `src/lib/middleware.ts`): roda em `/` e `/api/v1/*`. Em `/api/v1/*`
  só checa a *presença* do cookie `pulso_session` (401 se ausente, exceto rotas públicas). Em `/`
  sem cookie faz rewrite para `/bem-vindo` (landing pública). A validação real da sessão fica no
  `withAuth`.
- **withAuth** (`src/lib/auth.ts`): lê o cookie, faz `sha256(token)`, busca a sessão no banco
  (`auth.authenticate`), checa expiração e chama o handler com `{ userId, email }`. `ApiError` vira
  `{ error }` com o status; qualquer outra exceção vira 500 `internal_error`.
- **Páginas do app** (`src/app/(app)/layout.tsx`): são client components. O layout chama
  `GET /api/v1/auth/me` e redireciona para `/login` em 401. Não há proteção server-side das páginas.
- **Transações**: `openDay`, `registerBlock`, `undoLastReview`, `addSubjectToDay`, `resetProgress`
  e `resetPassword` rodam em `getDatabase().transaction(...)` no container. O resto usa o pool.
- **Dia lógico** (`src/shared/logical-clock.ts`): o dia vira às 03:00 no fuso do usuário
  (`user.timezone`, padrão `America/Sao_Paulo`). Quase todo fluxo de estudo depende disso.

---

## 1. Autenticação (cadastro, login, sessão, logout)

Autenticação própria (Supabase Auth foi removido, ver
`docs/superpowers/specs/2026-09-02-replace-supabase-auth-design.md`): e-mail + senha com scrypt,
token de sessão opaco em cookie httpOnly, hash do token no banco.

```mermaid
sequenceDiagram
  actor U as Usuário
  participant F as LoginForm.tsx
  participant R as /api/v1/auth/register|login
  participant A as auth.service
  participant DB as Postgres (user, session)
  U->>F: e-mail + senha
  F->>R: POST {email, password}
  R->>R: Zod (email, senha 8..200 no cadastro)
  R->>A: register / login
  A->>A: normaliza e-mail (trim + lowercase)
  A->>DB: SELECT user by email
  alt cadastro
    A->>A: scrypt(senha, salt 16B) → scrypt$salt$hash
    A->>DB: INSERT user
  else login
    A->>A: verifyPassword (timingSafeEqual)
  end
  A->>A: token = randomBytes(32) base64url
  A->>DB: INSERT session(token_hash=sha256(token), expires_at=+30d)
  R-->>F: 201/200 {data:{user}} + Set-Cookie pulso_session (httpOnly, lax, secure em prod)
  F->>F: router.push('/')
```

**Arquivos**: `src/app/(auth)/login/{page.tsx,LoginForm.tsx}`,
`src/app/api/v1/auth/{register,login,logout,me}/route.ts`, `src/modules/auth/{auth.service.ts,
auth.repository.ts,password.ts}`, `src/lib/session-cookie.ts`, `src/lib/auth.ts`,
`src/lib/middleware.ts`, tabelas `user`, `session`.

**Dados**: entrada `{ email, password }`; saída `{ data: { user: { id, email } } }` + cookie
`pulso_session` (30 dias). No banco só o `sha256` do token.

**Sessão em cada request**: proxy checa presença do cookie → `withAuth` → `authenticate(token)`:
sessão inexistente ou expirada → 401 (a expirada é apagada).

**Logout**: `POST /api/v1/auth/logout` apaga a linha da sessão e zera o cookie (204). Chamado pelo
botão "Sair" do layout.

**Erros**:

| Situação | Resposta |
| --- | --- |
| Corpo inválido / e-mail inválido / senha < 8 | 422 `validation` |
| E-mail já cadastrado (inclusive corrida → `23505`) | 409 `email_taken` |
| Credenciais erradas | 401 `invalid_credentials` |
| Sem cookie em rota protegida | 401 `unauthorized` (proxy) |
| Cookie com token inválido/expirado | 401 `unauthorized` (withAuth) |
| Erro inesperado | 500 `internal_error` |

**Faltando / incompleto**:

- Sem rate limit ou bloqueio por tentativas no login e no cadastro (força bruta).
- Login de e-mail inexistente responde mais rápido (não roda scrypt): enumeração por tempo. O
  cadastro já revela `email_taken`, então o ganho de corrigir só isso é pequeno.
- E-mail com espaço nas pontas era rejeitado pela API (o Zod validava antes do trim).
  **[corrigido]**
- `session.last_used_at` nunca era gravado; a tela "Sessões ativas" mostrava sempre vazio.
  **[corrigido]**
- Erros 500 não eram logados em lugar nenhum. **[corrigido: logs estruturados]**
- Páginas autenticadas não têm guarda server-side (só o redirect client-side do layout).

## 2. Confirmação de e-mail

**Não existe.** Com a troca do Supabase Auth pela autenticação própria, o cadastro cria a conta e
já devolve a sessão; não há coluna `email_verified`, token de verificação nem tela de confirmação.
O ambiente local via Supabase (`npm run local:up`) também auto-confirmava cadastros.

Consequências: qualquer e-mail (inclusive de terceiros) pode ser cadastrado; o e-mail de
redefinição de senha pode ir para um endereço que nunca foi validado.

Se for implementar: coluna `user.email_verified_at`, tabela de tokens no mesmo molde de
`password_reset_token` (hash sha256, TTL, uso único), envio via `src/lib/mailer.ts`, rota
`POST /api/v1/auth/verify-email` e uma decisão de produto sobre bloquear ou não o uso antes da
confirmação.

## 3. Esqueci minha senha / redefinir senha

```mermaid
sequenceDiagram
  actor U as Usuário
  participant F1 as /esqueci-senha
  participant R1 as POST /auth/forgot-password
  participant A as auth.service
  participant M as mailer (Resend)
  participant F2 as /redefinir-senha?token=
  participant R2 as POST /auth/reset-password
  U->>F1: e-mail
  F1->>R1: {email}
  R1-->>F1: 200 {ok:true} (sempre, existindo ou não)
  R1->>A: after(): requestPasswordReset
  A->>A: token aleatório, guarda sha256, TTL 1h
  A->>M: link APP_URL/redefinir-senha?token=...
  U->>F2: abre o link, digita senha nova
  F2->>R2: {token, password}
  R2->>A: resetPassword (transação)
  A->>A: consome token (não usado, não expirado)
  A->>A: grava novo hash, invalida outros tokens, apaga TODAS as sessões
  R2-->>F2: 200 ok | 400 invalid_token
```

**Arquivos**: `src/app/(auth)/esqueci-senha/page.tsx`,
`src/app/(auth)/redefinir-senha/{page.tsx,ResetPasswordForm.tsx}`,
`src/app/api/v1/auth/{forgot-password,reset-password}/route.ts`, `src/lib/mailer.ts`,
`src/modules/auth/auth.service.ts`, tabela `password_reset_token`.

**Erros**: e-mail inválido → 422; token inválido/expirado/usado → 400 `invalid_token`; senha
< 8 → 422. Falha de envio era registrada só com `console.error('password_reset_email_not_sent')`.

**Faltando / incompleto**:

- Sem `RESEND_API_KEY`/`MAIL_FROM` (caso do ambiente local) o e-mail não sai e o link não aparece
  em lugar nenhum; não há como testar o fluxo localmente sem olhar o banco.
- Sem rate limit por e-mail/IP: dá para disparar muitos e-mails para a mesma pessoa.
- Sem `APP_URL` o link usa o `Host` da requisição (documentado no `.env.example`).

## 4. Landing pública

`/` sem cookie → rewrite para `/bem-vindo` (`src/app/(public)/bem-vindo/page.tsx`), sem chamar
API. Com cookie (mesmo inválido) vai para o app; aí o layout cai em 401 e manda para `/login`.

## 5. Onboarding

```mermaid
sequenceDiagram
  participant H as Home (/)
  participant O as /onboarding
  participant R as POST /api/v1/onboarding
  participant S as onboarding.service
  participant DB as Postgres
  H->>H: GET /me → onboarded=false → EmptyState com link
  O->>O: GET /api/v1/catalog (lista grandes áreas)
  O->>R: {journey_stage, daily_goal, focus_areas, timezone}
  R->>S: onboard()
  S->>DB: UPDATE user.timezone; UPSERT preferences
  S->>DB: catálogo atual → assuntos (filtrados pelas áreas de foco)
  S->>S: entry_day escalonado para trás em ceil(n / blocosPorDia) dias
  S->>DB: INSERT active_set ... ON CONFLICT DO NOTHING
  R-->>O: 201 {activeSubjectCount, cycleDays, dailyGoal}
  O->>H: router.push('/')
```

**Arquivos**: `src/app/(app)/onboarding/page.tsx`, `src/app/api/v1/onboarding/route.ts`,
`src/modules/onboarding/onboarding.service.ts`, `src/modules/account/*`,
`src/modules/active-set/*`, tabelas `user`, `preferences`, `active_set`.

**Erros**: corpo inválido → 400; sem catálogo publicado → 201 com `activeSubjectCount: 0` (plano
fica vazio sem aviso claro).

**Faltando / incompleto**:

- O fuso aceitava qualquer string. Um fuso inválido salvo em `user.timezone` fazia
  `toLogicalDay` lançar `RangeError` em toda requisição seguinte: `/day/open`, `/progress`,
  revisões e questões passavam a responder 500 para sempre. A UI usa `<select>`, mas a API
  confiava no cliente. **[corrigido]**
- Não há bloqueio de reenvio: refazer o onboarding só adiciona assuntos novos (não remove os
  desmarcados).
- O onboarding não é obrigatório: a home abre um plano vazio e só mostra um link.

## 6. Catálogo (árvore de assuntos, ativação, assuntos próprios)

**Publicação (fora do app)**: `catalog/tree.json` → `scripts/publish-catalog.ts` (CI no push para
`main`) → valida (`catalog.validator.ts`) → nova linha em `catalog_version` + `catalog_node`.

**Navegação e ativação** (`src/app/(app)/catalog/page.tsx`):

1. Carrega em paralelo `GET /catalog` (público), `/active-set`, `/custom-subjects`, `/goal`,
   `/progress`.
2. Monta a árvore (`src/lib/subject-tree.ts`, `TreeView`), com busca local e incidência por banca
   (`src/lib/board-incidence.ts`).
3. Ativar/desativar: `POST /active-set/mark { subject_id, active }` → upsert em `active_set`.
4. Assunto próprio: `NewCustomSubjectModal` → `POST /custom-subjects { name, parentId, weight,
   incidence }` → valida que `parentId` é área intermediária do catálogo atual → `custom_subject`
   com id `custom:<uuid>`. Excluir: `DELETE /custom-subjects/:id` (filtra por dono).

**Erros**: catálogo indisponível → 500 (agora logado); custom subject inválido → 422; corpo que
não é JSON em `POST /custom-subjects` dava 500. **[corrigido: 400]**

**Faltando / incompleto**:

- `active-set/mark` aceita qualquer `subject_id`, sem checar se existe no catálogo (o motor
  ignora ids desconhecidos, então não quebra, mas suja a tabela).
- Excluir um assunto próprio não o remove do `active_set` nem do plano do dia; o item do dia
  passa a mostrar o id cru (`custom:...`) como nome.
- `GET /catalog` monta a árvore inteira a cada chamada, sem cache HTTP.

## 7. Plano do dia (abrir o dia, reconciliação, streak)

A "porta única" do app: toda visita à home chama `POST /api/v1/day/open`.

```mermaid
flowchart TD
  A["POST /day/open"] --> B["withAuth"]
  B --> C["container.openDay (transação)"]
  C --> D["dia lógico = toLogicalDay(agora, user.timezone)"]
  D --> E["reconcileMissedDays:<br/>fecha cada dia entre last_closed_day e hoje<br/>(kept / frozen / broken, +1 freeze por semana)"]
  E --> F{"day_plan de hoje existe?"}
  F -- não --> G["buildSnapshot → composePlan (engine puro)<br/>INSERT day_plan + plan_item"]
  F -- "sim, vazio" --> H["backfill (onboarding feito depois)"]
  F -- "sim, meta mudou e nada feito" --> I["regenera itens"]
  F -- "sim" --> J["devolve como está"]
  G & H & I & J --> K["streak.getSnapshot"]
  K --> L["{logicalDay, plan, streak, reconciledDays}"]
```

**Snapshot → motor**: `day-plan.service.buildSnapshot` junta preferências, versão do catálogo,
`active_set`, `subject_progress`, assuntos próprios e meta (bancas). O motor
(`src/engine/compose-plan.ts`, `calculate-priority.ts`) calcula
`priority = importance × deficit × urgency × focusBoost` e distribui blocos de 5 questões até a
meta diária. Cada `plan_item` guarda os fatores em `factors` (jsonb) para explicar "por que hoje".

**Arquivos**: `src/app/(app)/page.tsx`, `src/app/api/v1/day/open/route.ts`,
`src/modules/day-plan/{ensure-day-open.ts,day-plan.service.ts,day-plan.repository.ts}`,
`src/modules/reconciliation/*`, `src/modules/streak/*`, `src/engine/*`, tabelas `day_plan`,
`plan_item`, `day_ledger`, `streak_state`.

**Ações no item** (home):

- Adiar / pular: `POST /day/items/:id/defer|discard` → confere dono → muda `status`.
- Adicionar assunto: `AddSubjectToDayModal` → `POST /day/items { subject_id }` → transação →
  item manual de 1 bloco (409 se já está no plano ou o plano não abriu; 400 se o assunto não está
  ativo).

**Erros**: fuso inválido derrubava tudo com 500 **[corrigido]**; id que não é UUID em
`/day/items/:id/*` dava 500 (erro de cast do Postgres) **[corrigido: 404]**; qualquer falha numa
ação substituía o plano inteiro pela mensagem "Não foi possível carregar o plano de hoje" com o
código cru (`internal_error`) **[corrigido: mensagem em português e o plano continua na tela]**.

**Faltando / incompleto**:

- Assunto novo mostrava "60% de acerto" (o prior bayesiano) e "161 dias" sem revisão (vem do
  `entry_day` escalonado no onboarding), o que confunde. **[corrigido: card de assunto novo mostra
  "Ainda não estudado"]**
- `resetProgress` não mexe no `day_plan` de hoje: itens já feitos continuam marcados como feitos.

## 8. Registro de revisão (blocos) e desfazer

```mermaid
sequenceDiagram
  participant H as Home
  participant R as POST /api/v1/reviews
  participant T as registerBlock (transação)
  participant DB as Postgres
  H->>R: {subject_id, correct_count, idempotency_key}
  R->>T: dia lógico do usuário
  T->>DB: item pendente do dia para o assunto?
  T->>T: divide correct_count em blocos de 5 ([5,2] para 7 em 2 blocos)
  loop cada bloco
    T->>DB: INSERT review_log ON CONFLICT (user, idempotency_key) DO NOTHING
    T->>DB: se criou, applyReview em subject_progress
  end
  T->>DB: item → done; streak.recordActivity(dia, planoCompleto)
  R-->>H: {review, currentStreak, remainingItems, duplicate}
```

**Desfazer**: `DELETE /reviews/last` → apaga o lote do mesmo dia do último assunto revisado,
recalcula `subject_progress` a partir do log restante, devolve o item para `pending` e, se o dia
ficou sem revisões, reverte o streak (`reverseKeptDay`).

**Arquivos**: `src/app/api/v1/reviews/{route.ts,last/route.ts}`,
`src/modules/review-log/*`, `src/modules/subject-progress/*`, `src/modules/streak/*`,
tabelas `review_log`, `subject_progress`, `plan_item`, `day_ledger`, `streak_state`.

**Erros / casos**:

- Revisão sem plano aberto ou fora do plano → `origin = 'free'` (aceita).
- Replay com a mesma `idempotency_key` deveria devolver `duplicate: true`. Para itens com 2+
  blocos, as chaves gravadas são `key:0`, `key:1`; no replay o item já está `done`, o código
  assumia 1 bloco e usava `key` sem sufixo, que não colidia: gravava uma revisão **extra**
  (`free`) e contava de novo no progresso. Reproduzido via API. **[corrigido]**

**Faltando**: o front gera uma chave nova a cada clique, então um retry de rede pelo usuário não
reaproveita a chave (a idempotência só protege retries automáticos).

## 9. Banco de questões (sessões, sessão guiada do dia, anotações, marcações)

**Sessão manual** (`src/app/(app)/questions/page.tsx`, `SessionSettings.tsx`):

1. `GET /questions/filters` (processos, anos, contagens) e `/catalog`.
2. `POST /questions/sessions { subject_ids, quantity, mode, order, filtros }` →
   `question-bank.service.createSession` → seleção (`src/engine/question-selection.ts`) → 422
   `no_questions_match` se nada casa.
3. Responder: `POST /questions/sessions/:id/answer { question_id, chosen_alternative,
   duration_seconds }` → grava `question_attempt` (primeira resposta vale; repetir devolve a
   mesma), atualiza `subject_progress` (`applyQuestionAttempt`), agenda próxima revisão.
4. Metacognição: `POST .../metacognition` (422 se incoerente com acerto/erro).
5. Pausar/retomar: `POST .../pause|resume`; sessões em andamento: `GET /questions/sessions`.

**Sessão guiada do dia**: `GET|POST /questions/guided-day` → abre o dia, converte os itens do
plano em alocações por assunto e cria (uma vez por dia lógico) uma sessão `guided_day`. Assuntos
sem questões no acervo voltam em `missingSubjects`.

**Anotações e marcações**: `GET|POST /questions/notes`, `PATCH|DELETE /questions/notes/:id`,
`GET|POST /questions/highlights`, `DELETE /questions/highlights/:id`; tela
`src/app/(app)/notes/page.tsx`. Todas filtram por `user_id`.

**Acervo**: perguntas de exemplo (`example-questions.ts`) semeadas na primeira leitura; acervo
real importado por `scripts/import-acervo.ts` (pasta `/acervo/`, fora do git).

**Erros**: sessão de outro usuário → 404; id não-UUID em notes/highlights dava 500
**[corrigido: 404]**.

**Faltando / incompleto**:

- `listQuestions()` carrega o acervo inteiro em memória a cada operação; com um acervo grande
  vira gargalo (precisa de consultas filtradas no banco).
- `question-bank.service.ts` tem ~1400 linhas e `questions/page.tsx` ~2100: candidatos a quebra.

## 10. Progresso

`GET /api/v1/progress` → `progress.service.getProgressOverview`: assuntos ativos, ciclo em dias,
alertas de esquecidos, desempenho por grande área (com questões do banco), cobertura de alta
incidência e contagem regressiva da prova (meta). `GET /api/v1/reviews/history` alimenta o
gráfico de 7 dias (`src/app/(app)/progress/page.tsx`, `StudyChart`).

**Erros / incompleto**:

- `reviews/history` acessava o banco direto da rota (viola `BOUNDARY_RULES.md`) e montava os 7
  dias em **UTC**, enquanto as revisões são gravadas no dia lógico do fuso do usuário. Das 21:00
  às 03:00 (Brasília) o último dia do gráfico ficava vazio e as revisões de hoje apareciam em
  "ontem". **[corrigido: usa o dia lógico; consulta movida para o repositório]**

## 11. Meta (especialidade, instituições, data da prova)

`src/app/(app)/meta/page.tsx` → `GET|POST /api/v1/goal` → `goal.service` (valida especialidade e
1..5 instituições, deriva `boards`) → `study_goal`. As bancas mudam a incidência efetiva no
motor (`resolveEffectiveIncidence`) a partir do próximo plano. Erros: 422 para entrada inválida.

## 12. Ajustes

| Tela | Endpoint | Observações |
| --- | --- | --- |
| `/preferences/estudo` | `GET /me`, `PATCH /me/preferences` | meta diária (10..200), áreas de foco, fuso, lembrete. Fuso agora validado. |
| `/preferences/conta` | `GET /me`, `GET|DELETE /me/sessions`, `GET /goal` | lista sessões ativas, encerra as outras. |
| `/preferences/recomecar` | `POST /me/reset-progress` | exige texto `RECOMEÇAR`; escopo tudo ou área; opcionalmente notas. |
| `/preferences/denunciar` | `POST /me/abuse-reports` | 5 por dia (429 acima disso). |
| `/preferences/plano` | — | informativo. |
| Lembrete | `ReminderScheduler` lê `/me` | notificação local do navegador; sem push server-side. |

## 13. Conquistas, perfil e social

- **Conquistas**: `GET /achievements` (galeria calculada por `src/engine/achievements.ts`),
  `PUT /achievements/highlights` (até 8 em destaque).
- **Perfil**: `GET /profile` (próprio), `GET /profile/:userId` (UUID validado; respeita
  privacidade `public|friends|private`), `GET|PUT /profile/settings`.
- **Social**: `GET /social`, `GET /social/search?q=`, `POST /social/requests { action, userId }`
  (`request|accept|decline|cancel|remove`); tabelas `friendship`, `user_profile`.

## 14. Suporte

`/suporte` é estático (`src/lib/support-links.ts`).

---

## Rotas da API (resumo)

| Rota | Método | Auth | Transação |
| --- | --- | --- | --- |
| `/auth/register`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password` | POST | pública | reset: sim |
| `/auth/logout` | POST | cookie (sem withAuth) | — |
| `/auth/me`, `/me` | GET | sim | — |
| `/catalog` | GET | pública | — |
| `/onboarding` | POST | sim | não |
| `/day/open` | POST | sim | sim |
| `/day/items` | POST | sim | sim |
| `/day/items/:id/defer`, `/discard` | POST | sim | — |
| `/reviews` | POST | sim | sim |
| `/reviews/last` | DELETE | sim | sim |
| `/reviews/history` | GET | sim | — |
| `/active-set`, `/active-set/mark` | GET/POST | sim | — |
| `/custom-subjects`, `/custom-subjects/:id` | GET/POST/DELETE | sim | — |
| `/goal` | GET/POST | sim | — |
| `/progress` | GET | sim | — |
| `/me/preferences` | PATCH | sim | — |
| `/me/sessions` | GET/DELETE | sim | — |
| `/me/reset-progress` | POST | sim | sim |
| `/me/abuse-reports` | POST | sim | — |
| `/questions/*` | vários | sim | — |
| `/achievements*`, `/profile*`, `/social*` | vários | sim | — |

Inconsistência conhecida: erros de validação respondem 422 nas rotas de auth e 400 nas demais.
