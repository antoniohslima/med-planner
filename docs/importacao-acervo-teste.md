# Importação do acervo de questões (ambiente de teste)

Importa o dataset coletado (`questoes.jsonl`, 3.140 questões MC classificadas) para a tabela
`question`, para Pedro e os sócios verem a árvore com números reais e testarem filtros/sessões.
**Não é liberação para alunos**: avaliação jurídica pendente.

## Travas
- Sem `--apply`, o script é dry-run e não grava nada (sem `ACERVO_TEST_DATABASE_URL`, usa `catalog/tree.json`).
- Gravar exige `ACERVO_TESTE=1` + `ACERVO_TEST_DATABASE_URL` do banco de **teste**. `DATABASE_URL` é
  ignorada de propósito (é a de produção em `.env.local`, Vercel e CI), e o script recusa rodar na Vercel/CI.
- Idempotente: id `acervo:<id do dataset>` com `onConflictDoNothing`; rodar de novo não duplica e
  completa o que faltava (ex.: Preventiva após o catálogo ganhar a 5ª área).

## Como rodar em teste
1. Mergear PR #9 (migration 0010) e PR #10 (migration 0011 + árvore + Preventiva no catálogo),
   nesta ordem; rodar `npm run db:migrate` e `npm run publish:catalog`.
2. Copiar o `questoes.jsonl` para a máquina/ambiente de teste.
3. Dry-run: `npm run import:acervo -- --file=/caminho/questoes.jsonl`
4. Gravar: `ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:acervo -- --apply --file=/caminho/questoes.jsonl`
5. Conferir o relatório impresso contra o relatório da coleta (por processo/ano, anuladas,
   ocultas por imagem, sem vínculo, contagens por área).

## Mapeamento
- `caminho_arvore` → nó do catálogo publicado (caminho exato; senão folha única; senão ancestral
  mais próximo). Sem vínculo = fora da importação e listado no relatório.
- Fonte: processo no campo `institution` (rótulo atual da main; PR #10 move para `process`),
  banca em `board`, ano em `year`. Nunca hospital em processo compartilhado.
- Anuladas entram `status='annulled'`; dependentes de imagem entram `status='problematic'`
  (fora das sessões por padrão até os recortes). Gabarito duplo ("A/B") usa a primeira aceita.
- Resposta curta da UNICAMP (540) fica fora desta importação.

## Desfazer
`ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:acervo -- --undo`
Remove questões `acervo:%` sem tentativas, itens de sessão, notas ou marcações. Não toca nas
comentadas (`acervo:comentada:%`). Reaplicar o acervo antigo depois de um `--replace-legacy` traz de
volta as duplicadas; o script avisa, e a próxima importação comentada pede `--replace-legacy` de novo.

## Falta para produção
Avaliação jurídica, recortes das 319 questões com imagem, gabarito comentado, gabaritos
definitivos pendentes (FMUSP 2027, ENARE 2023/2024) e ENARE 2025/FGV (100q).

---

# Questões comentadas (ENARE, SES-PE, USP-SP)

Importa o `banco_geral.csv` (1.480 questões com comentário completo; é a união exata de
`questoes_enare.csv`, `questoes_ses-pe.csv` e `questoes_usp-sp.csv`). Mesmas travas do acervo:
dry-run por padrão, gravação só com `ACERVO_TESTE=1` + `ACERVO_TEST_DATABASE_URL`, nunca na Vercel/CI,
e o script **recusa** um `ACERVO_TEST_DATABASE_URL` que seja um banco de produção conhecido: compara com
toda URL Postgres do ambiente e de todo arquivo `.env*` da raiz, menos `.env.example`/`.env.sample`/
`.env.template` (`DATABASE_URL`, `DIRECT_URL`, `POSTGRES_URL`...), pelo projeto Supabase (host direto
`db.<ref>` ou usuário `postgres.<ref>` do pooler) ou, fora do Supabase, pelo host. Em `localhost`/
`127.0.0.1` compara host, porta e banco, para que o Supabase local do `.env.local` não bloqueie um
Postgres de teste em outra porta. A lógica fica em `src/modules/question-bank/acervo-database-guard.ts`,
com testes.
A trava vale também no dry-run quando a URL de teste está definida.
**Não é liberação para alunos**: avaliação jurídica e revisão médica dos comentários (escritos com IA) pendentes.

## Ordem de deploy
Subir antes a `fix/security-audit-findings` (migrations 0014 e 0015) e confirmar o migrate verde em
produção; só depois esta mudança (migration 0016). O código novo lê as colunas da 0016.

## Como rodar em teste
1. `npm run db:migrate` (migration 0016: `commentary`, `accepted_alternatives`, `answer_key` em `question`).
2. Dry-run: `npm run import:comentadas -- --file=/caminho/banco_geral.csv --control=/caminho/controle_de_provas.csv`
3. Gravar: `ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:comentadas -- --apply --file=... --control=...`
   - Se o banco já tem o acervo antigo das mesmas provas, o script para e pede `--replace-legacy`
     (remove as antigas sem dados de usuário; as que têm ficam e são listadas).
   - Se uma questão já usada mudar de texto, o script para e pede `--force`: enunciado de questão com
     marcações, ou alternativas de questão com marcações, tentativas ou itens de sessão. Com `--force` as
     marcações dessas questões são apagadas e as respostas antigas passam a ser corrigidas pelo novo
     gabarito na mesma posição. As checagens rodam dentro da transação de gravação.
4. Desfazer só as comentadas: `ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:comentadas -- --undo`.

## Mapeamento e regras
- Id: `acervo:comentada:<banca>-<ano>-q<NNN>`. Reimportar **atualiza** (upsert) e, na mesma transação:
  recalcula `question_attempt.correct`/`subject_id` das tentativas afetadas, ajusta `subject_progress`
  (contadores e datas de revisão), zera a metacognição que deixou de bater com o acerto, e trata as
  questões que saíram do plano (excluídas, quebradas, fora do CSV): removidas se não têm dados de
  usuário, senão marcadas `outdated`. Status `outdated` é preservado e só volta a `valid` à mão.
  Anulada nunca vira `outdated` (o gabarito dela é só um marcador e viraria "A"): continua `annulled`,
  e uma questão que passa a ser anulada sai de `outdated`.
- `scripts/data/commented-questions-subjects.json` (fora de `catalog/` para não disparar o publish do
  catálogo): por chave, `subject_id` (assunto folha; o planner rejeita nó com filhos), `depends_on_image`
  e correções opcionais: `exclude` (motivo), `explanation_order` (realinha justificativas deslocadas),
  `hidden_explanations`, `text_fixes` (OCR, notas internas de produção, citações de cursinho; valem para
  enunciado, alternativas, comentários e referências), `answer_override` (ex.: `ANULADA`) e
  `context_from`/`context_until` (questão que depende do caso de outra: o enunciado da questão de origem,
  cortado antes de `context_until`, entra no começo como "[Caso da questão N]").
- O dry-run lista avisos: enunciado que cita outra questão sem `context_from`; nota interna de produção
  (página do caderno ou do PDF, "imagem lida", "não inventar", "campo de gabarito"...); comentário que
  remete às observações, que o aluno não vê; e cursinho, site comercial ou cópia pirata (Apolo, Scribd,
  Passei Direto, Docsity...). A meta é zero avisos; hoje dá 1.440 prontas e nenhum aviso.
- `banca` vira `process`/`institution`; organizadora (`--control`) vira `board`; `ano` é o ano do processo.
- `ANULADA` → `status='annulled'`, sem gabarito: a resposta fica registrada como acerto (regra da banca),
  mas não entra em `subject_progress`, nas estatísticas, nos acertos da sessão, nas conquistas de
  acerto (Sem Chute, Precisão Cirúrgica, Volta por Cima) nem no agendamento de revisão (nem do assunto,
  nem da questão; "Revisão em Dia" ignora anuladas e `outdated`). Na sessão, em vez de "Como foi essa
  resposta?", aparece só "Seguir". O aviso da tela vale para os dois casos: anulada ou excluída do
  cálculo. Com `answer_override` anulado, o comentário ganha no começo uma nota dizendo que a questão
  foi excluída do cálculo e qual letra a banca divulgou. Anulada que depende de imagem é rejeitada
  (não há como responder nem gabarito para aprender).
- Dependente de imagem → `status='problematic'`, inclusive quando as alternativas são descrições de
  imagem (`[Imagem X] ...`, que entregariam a resposta). Alternativas que são só `[imagem]`, repetidas ou
  texto vazado de outra questão são rejeitadas. "Note e adote" na última alternativa vai para o
  enunciado; rodapé de página ("GRUPO 01 - ÁREAS BÁSICAS...") é removido; palavras partidas por quebra
  de linha ("pré- natal") são unidas no enunciado e nas alternativas.
- Gabarito duplo (`A/B`): as duas contam como acerto.
- "Pendente…" → `answer_key='preliminary'`: selo "Gabarito preliminar" na questão e filtro
  "Excluir gabarito preliminar" na sessão.
- O comentário fica só em `commentary` (o `comment` legado fica vazio). Vai ao cliente só depois da
  resposta: na resposta, na sessão (apenas para a questão ainda sem metacognição) e nas anotações
  (apenas questões que o usuário já respondeu; anotar antes de responder não revela gabarito nem
  comentário). `reviewStatus`/`updateNotes` (notas internas) nunca vão para o cliente. A tela mostra
  que o comentário foi feito com apoio de IA e está em revisão médica.
- Links de prova/gabarito só entram se forem de fonte oficial (gov.br, inep, fuvest, upenet, aocp);
  as cópias de cursinho do ENARE 2025 ficam sem link.

## Rejeitadas / pendências conhecidas
- Excluídas no mapeamento: SES-PE 2026 Q68 (alternativas misturadas com o enunciado) e USP-SP 2023 Q115
  (A e B idênticas; itens da prescrição vazaram para a Q116). Corrigir no CSV de origem.
- Questões excluídas do cálculo pelo Inep (desajuste estatístico) entram como anuladas nos dois anos:
  ENARE 2026 Q2/40/88 (já `ANULADA` no CSV) e ENARE 2027 Q12/33/80 (`answer_override`). A ENARE 2027 Q67
  depende de imagem e fica de fora.
- Rejeitadas por serem anuladas e dependentes de imagem: USP-SP 2023 Q35, USP-SP 2024 Q55, ENARE 2027 Q67.
- 35 questões da USP-SP têm alternativas só de imagem (`[imagem]`, tabelas recortadas) e são rejeitadas
  como `unparseable-alternatives` até os recortes; a lista completa sai no dry-run. A USP-SP 2023 Q116
  é uma delas. Total do dry-run: 1.480 no CSV, 1.440 prontas, 40 rejeitadas.
- `text_fixes` de questões rejeitadas ficam no mapeamento de propósito, prontos para quando a questão
  voltar (algumas forçam a rejeição de um cabeçalho vazado, como USP-SP 2023 Q106/Q116).
- Questões de caso encadeado da SES-PE recebem o caso de origem (`context_from`): 2023 Q37/Q83,
  2024 Q37/Q83, 2025 Q36/Q37/Q39. As 2025 Q36/Q37 continuam `problematic` porque o caso de origem
  (Q35) depende de uma tomografia.
- Sem folha melhor no catálogo: colangiocarcinoma (SES-PE 2023 Q30, 2024 Q22) fica em câncer de
  vesícula; SES-PE 2025 Q70 (diferencial de lesões vesicobolhosas) fica em Kawasaki, a resposta.
- ENARE 2025: montado de cópias secundárias (autenticidade conferida, gabarito definitivo retificado);
  substituir pelos PDFs oficiais quando possível.
- Recortes de imagem, revisão médica, avaliação jurídica e SES-PE 2027 (aguardando definitivo).
