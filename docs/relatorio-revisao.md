# Relatório da revisão geral — branch `claude/revisao-geral`

Data: 2026-12-13. Base: `main` em `0d1f0f5`. Trabalho autônomo, sem push, sem merge, sem deploy
e sem nenhuma operação contra o banco de produção.

## Estado final

| Verificação | Antes | Depois |
| --- | --- | --- |
| `vitest run` | 31 arquivos, 231 testes, todos passando | 39 arquivos, 256 testes, todos passando |
| `npm run lint` | 1022 problemas (todos em `.claude/worktrees/`, fora do código) | limpo |
| `npm run typecheck` | ok | ok |
| `npm run build` | — | ok |

Commits da branch (do mais antigo ao mais novo):

```
1d6c3cc docs: map end-to-end system flows
2dcf431 chore(lint): ignore local agent worktrees under .claude
1fc0f73 fix(account): reject invalid timezones and recover accounts that stored one
30ddb9d fix(reviews): treat replays of multi-block registrations as duplicates
521f0e2 fix(progress): build the 7-day review history from the user's logical day
fffafb6 fix(api): answer 404 instead of 500 for non-uuid ids in path params
5ffd381 fix(today): keep the plan visible and explain failed actions in Portuguese
9b2e3d0 fix(today): stop showing prior accuracy and stagger days on new subjects
c2953e2 fix(custom-subjects): answer 400 for a request body that is not JSON
7180c28 fix(auth): trim emails before validating them
c1ad008 fix(auth): record when each session was last used
f5532c7 test: cover onboarding activation and the day-open gate
3355e53 feat(observability): add structured logging with request context
caa7abc feat(observability): log domain events for transactional operations
```

---

## Tarefa 1 — Fluxos

[docs/fluxos.md](fluxos.md) cobre: visão de arquitetura, autenticação, confirmação de e-mail (que
não existe), esqueci/redefinir senha, landing, onboarding, catálogo, plano do dia, registro e
desfazer de revisão, banco de questões, progresso, meta, ajustes, conquistas/perfil/social e
suporte, além de uma tabela com todas as rotas. Cada fluxo traz passo a passo, arquivos, dados,
erros e o que falta, com diagramas Mermaid nos fluxos principais.

## Tarefa 2 — Revisão e testes

Como foi feito:

1. Leitura de README, `ARCHITECTURE.md`, `BOUNDARY_RULES.md`, `NAMING_CONVENTIONS.md`,
   `FEATURES.md`, `DEPLOY.md`, specs em `docs/superpowers/` e de todo o backend (rotas, módulos,
   container, schema) e das telas principais.
2. Suíte, lint e typecheck rodados na base (resultados na tabela acima).
3. Postgres 15 local e descartável (porta 5544, em diretório temporário), migrations aplicadas e
   catálogo publicado nele. App rodando com `next dev` apontado para esse banco.
4. Cada fluxo exercitado pela API com `curl` (cadastro, login, logout, onboarding, abrir dia,
   revisão, desfazer, adiar/pular, sessão de questões, resposta, pausa, anotação, meta, reset,
   denúncia, social, esqueci/redefinir senha, sessões ativas, histórico) e as telas percorridas no
   navegador embutido (login, hoje, meta, questões, anotações, progresso, conquistas, social,
   catálogo, ajustes, perfil).
5. Testes novos onde faltavam nos fluxos principais: onboarding (ativação por área, escalonamento,
   catálogo ausente), `ensureDayOpen` (dia lógico no fuso + ordem reconciliar → abrir), serviço de
   conta (fuso), histórico de revisões, idempotência com vários blocos, `last_used_at` da sessão,
   validações compartilhadas, mapeamento de mensagens de erro, logger e um primeiro teste de rota
   (`POST /custom-subjects`) que serve de modelo para testar handlers com o container mockado.

Não usei Playwright: as telas são client components finos sobre a API e o ganho de montar e
manter um harness de navegador agora era pequeno perto dos testes de serviço/rota. Ficou como
próximo passo.

## Tarefa 3 — Bugs encontrados e corrigidos

Em ordem de gravidade. Todos reproduzidos antes da correção (via API, navegador ou teste que
falhava) e verificados depois.

| # | Gravidade | Bug | Correção | Teste |
| --- | --- | --- | --- | --- |
| 1 | Alta | Fuso inválido em `PATCH /me/preferences` ou no onboarding era salvo e travava a conta: `/day/open`, `/progress`, revisões e questões passavam a dar 500 para sempre. | Fuso validado com `Intl` (`timezoneSchema`); preferências efetivas caem no fuso padrão se o salvo for inválido, o que também recupera contas já afetadas. | `validation.test.ts`, `account.service.test.ts` |
| 2 | Alta | Replay de `POST /reviews` com a mesma `idempotency_key` num item de 2+ blocos gravava uma revisão extra (`free`) e contava de novo no progresso. | Antes de qualquer escrita, procura `key` e `key:0`; se existir, devolve `duplicate: true`. | `register-block.test.ts` |
| 3 | Média | Gráfico de 7 dias montado em UTC, enquanto revisões são gravadas no dia lógico do fuso: das 21:00 às 03:00 (Brasília) as revisões de hoje apareciam em "ontem". A rota também consultava o banco direto (viola as regras de fronteira). | Janela termina no dia lógico do usuário; consulta foi para `review-log.repository` e a lógica para `getReviewHistory`. | `review-history.test.ts` |
| 4 | Média | Ids que não são UUID em `/day/items/:id/*`, `/questions/notes/:id` e `/questions/highlights/:id` davam 500 (erro de cast do Postgres). | Checagem de formato e 404; helper `isUuid` compartilhado com a rota de perfil. | `validation.test.ts` + verificação via API |
| 5 | Média (UX) | Falha ao salvar revisão, pular, adiar ou desfazer trocava o plano inteiro pela tela "Não foi possível carregar o plano de hoje" com o código cru `internal_error`. | Banner inline, dispensável, com mensagem em português; o plano continua na tela. | `api-error-messages.test.ts` + verificação no navegador (fetch forçado a 500) |
| 6 | Baixa (UX) | Assunto nunca estudado mostrava "60% de acerto" (prior bayesiano) e "161 dias" (deslocamento do onboarding). | Card de assunto novo mostra "Ainda não estudado"; revisões mantêm as duas métricas. | Verificação no navegador |
| 7 | Baixa | `POST /custom-subjects` com corpo que não é JSON dava 500. | `req.json().catch(() => null)` → 400. | `custom-subjects/__tests__/route.test.ts` |
| 8 | Baixa | E-mail com espaço nas pontas era rejeitado no cadastro, login e "esqueci a senha" (o Zod validava antes do trim). | `emailSchema` com `trim()` antes do `email()`. | `validation.test.ts` + verificação via API |
| 9 | Baixa | `session.last_used_at` nunca era gravado; "Sessões ativas" mostrava sempre vazio. | `authenticate` grava, no máximo uma vez a cada 15 min por sessão. | `auth.service.test.ts` |
| — | Infra | `npm run lint` acusava 1022 problemas por varrer worktrees antigas em `.claude/worktrees/`. | `.claude/**` nos ignores do ESLint. | `npm run lint` limpo |

## Bugs e problemas que ficaram de fora (e por quê)

| Problema | Motivo de ter ficado |
| --- | --- |
| Sem confirmação de e-mail. | É funcionalidade nova (schema, tokens, e-mail, tela, decisão de produto sobre bloquear uso). Desenho sugerido em `fluxos.md` §2. |
| Sem rate limit em login, cadastro e "esqueci a senha". | Precisa de armazenamento compartilhado (Postgres ou Redis/Upstash) por ser serverless; é decisão de infraestrutura. |
| Enumeração de e-mail por tempo no login (não roda scrypt para e-mail inexistente). | O cadastro já revela `email_taken`; corrigir só o login não fecha a enumeração. Tratar junto com rate limit. |
| Excluir assunto próprio não o tira do `active_set` nem do plano do dia (item passa a exibir `custom:<uuid>`). | Exige orquestração entre módulos (custom-subject, active-set, day-plan) no container; mudança de comportamento que preferi não fazer sozinho. |
| `resetProgress` não mexe no plano de hoje (itens feitos continuam feitos). | Mesmo motivo: decisão de produto sobre regenerar ou não o dia. |
| `active-set/mark` aceita qualquer `subject_id`. | O motor ignora ids desconhecidos; não quebra nada hoje. Validar contra o catálogo custa uma leitura extra por clique. |
| `question-bank` carrega o acervo inteiro em memória (`listQuestions()`) a cada operação. | Correção certa é mover filtros para SQL; é refatoração maior. |
| Erros de validação respondem 422 nas rotas de auth e 400 nas demais. | Mudar quebra o contrato que o front já trata (`LoginForm` lê os códigos). |
| Páginas autenticadas sem guarda server-side (só redirect no layout). | Não expõe dados (a API é protegida), e mudar o modelo de páginas client-side é arquitetural. |
| Fluxo de redefinição de senha não testável localmente sem Resend (o link não aparece em lugar nenhum). | Sugestão: em desenvolvimento, logar o link em `debug`. Não fiz para não arriscar vazar token se `LOG_LEVEL=debug` for ligado em produção. |
| Colunas `timestamp` sem fuso (`created_at`, `expires_at`...): num Postgres com fuso diferente de UTC os horários saem deslocados. | Visto só no banco local (fuso do Mac). O Supabase roda em UTC, então produção não é afetada; migrar para `timestamptz` é mudança de schema. |

## Tarefa 4 — Logs

- **Lib**: `pino` 9 (JSON, níveis, redaction; já está na lista de pacotes externos do Next, então
  não é empacotado). Sem transports, saída direta em stdout, compatível com a Vercel.
- **Níveis**: `LOG_LEVEL` (documentado no `.env.example`); padrão `debug` em dev, `info` em
  produção e `silent` no Vitest.
- **Contexto**: `AsyncLocalStorage` com `requestId` (reaproveita `x-request-id` ou `x-vercel-id`
  quando bem formados, senão gera UUID e devolve no header `x-request-id`), método, rota e
  `userId` depois da autenticação. O contexto chega às queries e aos callbacks de `after()`.
- **Eventos**: entrada/saída de API com status e duração (`api.request.*`), erros não tratados
  (antes engolidos num 500 sem rastro), autenticação (`auth.login.*`, `auth.register.*`,
  `auth.logout.*`, `auth.session.rejected`, `auth.password_reset.*`), chamada externa ao Resend
  com status e duração (`mailer.*`), SQL em `debug` (`db.query`, só o texto parametrizado e a
  contagem de parâmetros) e eventos de domínio (`day_plan.opened`, `review.registered`,
  `review.undone`, `progress.reset`).
- **O que nunca vai para o log**: senhas, hashes, tokens, cookies, corpos de requisição, e-mail
  completo (só o domínio), acertos, respostas e texto de anotações. Há redaction por chave e um
  serializer de erro que descarta `parameters`/`query` dos erros do `postgres-js` (testado).

## Decisões que tomei sozinho

1. **Rodar os testes.** O `CLAUDE.md` global proíbe rodar testes sem ordem explícita; o pedido
   desta tarefa mandava rodar a suíte e garantir que passa, o que tomei como a ordem explícita.
   Rodei sempre com `--maxWorkers=2` para não pesar a máquina (a suíte leva ~5 s).
2. **Não usar o `.env.local`.** O `DATABASE_URL` dele aponta para um pooler Supabase remoto
   (provavelmente produção). Todo teste manual usou um Postgres local descartável, e o build
   rodou com `DATABASE_URL` sobrescrito para esse banco local.
3. **pino em vez de logger caseiro**: lib leve e padrão no ecossistema Node; ver Tarefa 4.
4. **Fuso inválido já salvo cai no padrão** em vez de exigir migração de dados.
5. **`last_used_at` com intervalo de 15 min**, para não gerar uma escrita por requisição.
6. **Sem Playwright** nesta rodada (motivo na Tarefa 2).
7. **Sem comentários no código novo**, seguindo a regra 7 do `BOUNDARY_RULES.md`.
8. **`.claude/launch.json` não foi alterado** no fim (adicionei uma configuração temporária e
   reverti).

## Próximos passos sugeridos

**Curto prazo**

1. Rate limit em login, cadastro e "esqueci a senha" (tabela no Postgres ou Upstash).
2. Confirmação de e-mail (desenho em `fluxos.md` §2).
3. Limpeza em cascata ao excluir assunto próprio; decidir o que o reset faz com o plano do dia.
4. Testes de rota para os endpoints principais usando o molde de
   `src/app/api/v1/custom-subjects/__tests__/route.test.ts`, e um teste de integração com
   Postgres real (container no CI) para `openDay`/`registerBlock`.
5. Playwright cobrindo cadastro → onboarding → registrar revisão → desfazer.
6. Enviar os logs para um destino consultável (Vercel Log Drains → Axiom/Datadog/Better Stack)
   e criar alertas para `api.request.unhandled_error` e `mailer.send.failed`.

**Reorganização do código (fica para depois, por pedido)**

1. **Quebrar os arquivos gigantes**: `question-bank.service.ts` (~1400 linhas) em sessão,
   sessão guiada, anotações/marcações e estatísticas; `questions/page.tsx` (~2100) e
   `(app)/page.tsx` (~770) em componentes e hooks de dados.
2. **Camada de dados no front**: as telas repetem `useEffect` + `apiGet` + estados de
   erro/carregamento. Um hook comum (ou SWR/React Query) com o mapeamento de mensagens de
   `src/lib/api-error-messages.ts` uniformiza erros e cache.
3. **Rotas mais finas e uniformes**: um wrapper único para handlers (auth opcional, parse de JSON,
   Zod, mapeamento de erros de domínio para status) acabaria com os `try/catch` repetidos e com a
   diferença 400/422.
4. **Remover `ensureUser`** (é no-op desde a troca do Supabase Auth) e as chamadas espalhadas
   pelas rotas.
5. **Consultas do acervo no banco** em vez de filtrar o acervo inteiro em memória, com índices
   pelos filtros usados (`subject_id`, processo, ano).
6. **`timestamptz`** nas colunas de data/hora.
7. Atualizar `ARCHITECTURE.md` (ainda é placeholder) e `FEATURES.md` (desatualizado: já existem
   questões, notificações locais e gráficos) a partir de `docs/fluxos.md`.

## Como reproduzir a verificação

```bash
npx vitest run --maxWorkers=2
```

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
DATABASE_URL=postgres://postgres@localhost:5544/pulso_test npm run build
```

O build não precisa de banco, mas sobrescrever o `DATABASE_URL` evita que o `.env.production.local`
seja a fonte da variável durante o build.
