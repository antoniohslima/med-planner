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
Remove questões `acervo:%` sem tentativas, itens de sessão, notas ou marcações.

## Falta para produção
Avaliação jurídica, recortes das 319 questões com imagem, gabarito comentado, gabaritos
definitivos pendentes (FMUSP 2027, ENARE 2023/2024) e ENARE 2025/FGV (100q).

---

# Questões comentadas (ENARE, SES-PE, USP-SP)

Importa o `banco_geral.csv` (1.480 questões com comentário completo; é a união exata de
`questoes_enare.csv`, `questoes_ses-pe.csv` e `questoes_usp-sp.csv`). Mesmas travas do acervo:
dry-run por padrão, gravação só com `ACERVO_TESTE=1` + `ACERVO_TEST_DATABASE_URL`, nunca na Vercel/CI,
e o script **recusa** um `ACERVO_TEST_DATABASE_URL` no mesmo host do `DATABASE_URL` (env ou `.env*`).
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
   - Se uma questão com marcações de usuário mudar de texto, o script para e pede `--force`
     (grava e apaga essas marcações, cujos offsets ficariam errados).
4. Desfazer só as comentadas: `ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:comentadas -- --undo`.

## Mapeamento e regras
- Id: `acervo:comentada:<banca>-<ano>-q<NNN>`. Reimportar **atualiza** (upsert) e, na mesma transação,
  recalcula `question_attempt.correct`/`subject_id` das tentativas afetadas e ajusta `subject_progress`.
  Status `outdated` marcado à mão é preservado.
- `scripts/data/commented-questions-subjects.json` (fora de `catalog/` para não disparar o publish do
  catálogo): por chave, `subject_id` (sempre um assunto folha), `depends_on_image` e correções opcionais:
  `exclude` (motivo), `explanation_order` (realinha justificativas deslocadas), `hidden_explanations`
  e `text_fixes` (erros de OCR).
- `banca` vira `process`/`institution`; organizadora (`--control`) vira `board`; `ano` é o ano do processo.
- `ANULADA` → `status='annulled'`, sem gabarito: qualquer resposta conta como acerto (regra da banca).
- Dependente de imagem → `status='problematic'`; alternativas que são só `[imagem]`, repetidas ou texto
  vazado de outra questão são rejeitadas. "Note e adote" na última alternativa vai para o enunciado.
- Gabarito duplo (`A/B`): as duas contam como acerto.
- "Pendente…" → `answer_key='preliminary'`: selo "Gabarito preliminar" na questão e filtro
  "Excluir gabarito preliminar" na sessão.
- O comentário fica só em `commentary` (o `comment` legado fica vazio) e é lido apenas para questões
  respondidas/anotadas. `reviewStatus`/`updateNotes` (notas internas) nunca vão para o cliente.
- Links de prova/gabarito só entram se forem de fonte oficial (gov.br, inep, fuvest, upenet, aocp);
  as cópias de cursinho do ENARE 2025 ficam sem link.

## Rejeitadas / pendências conhecidas
- Excluídas no mapeamento: SES-PE 2026 Q68 (alternativas misturadas com o enunciado) e USP-SP 2023 Q115
  (A e B idênticas; itens da prescrição vazaram para a Q116). Corrigir no CSV de origem.
- ENARE 2026 Q2/40/88 (excluídas do cálculo pelo Inep) entram como anuladas, como no controle; as do
  ENARE 2027 com o mesmo motivo mantêm a letra, também como no controle.
- Recortes de imagem, revisão médica, avaliação jurídica e SES-PE 2027 (aguardando definitivo).
