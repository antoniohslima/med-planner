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
dry-run por padrão, gravação só com `ACERVO_TESTE=1` + `ACERVO_TEST_DATABASE_URL`, nunca na Vercel/CI.

## Como rodar em teste
1. `npm run db:migrate` (migration 0016: `commentary`, `accepted_alternatives`, `answer_key` em `question`).
2. Dry-run: `npm run import:comentadas -- --file=/caminho/banco_geral.csv --control=/caminho/controle_de_provas.csv`
3. Gravar: `ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:comentadas -- --apply --file=/caminho/banco_geral.csv --control=/caminho/controle_de_provas.csv`
4. Desfazer só as comentadas: `ACERVO_TESTE=1 ACERVO_TEST_DATABASE_URL=<teste> npm run import:comentadas -- --undo`
   (o `import:acervo -- --undo` também as remove, porque o id começa com `acervo:`).

## Mapeamento
- Id: `acervo:comentada:<banca>-<ano>-q<NNN>` (ex.: `acervo:comentada:usp-sp-2023-q001`). Reimportar
  **atualiza** a questão (upsert): é assim que entra o gabarito definitivo quando sair.
- Assunto do catálogo e dependência de imagem vêm de `catalog/sources/commented-questions-subjects.json`
  (chave → `subject_id`, `depends_on_image`), gerado por classificação revisada contra `catalog/tree.json`.
- `banca` vira `process`/`institution`; a organizadora (`--control`) vira `board`; `ano` é o ano do processo.
- `ANULADA` → `status='annulled'`; dependente de imagem → `status='problematic'`.
- Gabarito duplo (`A/B`): as duas contam como acerto (`accepted_alternatives`).
- `situacao_questao` "Pendente…" → `answer_key='preliminary'`; a tela avisa que o gabarito é preliminar.
- Comentário: `comment` recebe o comentário da correta; `commentary` guarda justificativa por
  alternativa, "o que você precisa saber", conceito-chave, referências e links (só http/https).

## Rejeitadas conhecidas
- SES-PE 2026 Q68: alternativas misturadas com os casos do enunciado na extração. Precisa ser
  corrigida no CSV de origem antes de entrar.
