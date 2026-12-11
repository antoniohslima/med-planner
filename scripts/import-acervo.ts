import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { desc, eq, sql } from 'drizzle-orm';

import { getDatabase } from '../src/db/client';
import { catalogNode, catalogVersion, question } from '../src/db/schema';
import {
  planImport,
  type AcervoQuestion,
} from '../src/modules/question-bank/acervo-import';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const undo = args.includes('--undo');
const fileArg = args.find((arg) => arg.startsWith('--file='));
const datasetPath = path.resolve(
  fileArg ? fileArg.slice('--file='.length) : 'acervo/questoes.jsonl',
);

function requireTestEnvironment(): void {
  if (process.env.ACERVO_TESTE !== '1') {
    throw new Error(
      'Trava de teste: defina ACERVO_TESTE=1 para gravar. Sem a flag, rode só o dry-run.',
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL é obrigatória (banco de teste).');
  }
}

async function main(): Promise<void> {

  if (undo) {
    requireTestEnvironment();
    const db = getDatabase();
    const removed = await db
      .delete(question)
      .where(
        sql`${question.id} like 'acervo:%' and not exists (select 1 from question_attempt where question_attempt.question_id = ${question.id})`,
      )
      .returning({ id: question.id });
    console.log(`Desfeito: ${removed.length} questões do acervo removidas (sem tentativas).`);
    return;
  }

  const raw = await readFile(datasetPath, 'utf8');
  const questions = raw
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as AcervoQuestion);

  let nodes: { id: string; parentId: string | null; name: string | null }[];
  if (process.env.DATABASE_URL) {
    const db = getDatabase();
    const [latest] = await db
      .select()
      .from(catalogVersion)
      .orderBy(desc(catalogVersion.number))
      .limit(1);
    if (!latest) throw new Error('Nenhuma versão de catálogo publicada. Rode publish:catalog antes.');
    nodes = await db
      .select({ id: catalogNode.id, parentId: catalogNode.parentId, name: catalogNode.name })
      .from(catalogNode)
      .where(eq(catalogNode.catalogVersion, latest.number));
  } else if (!apply) {
    const tree = JSON.parse(
      await readFile(path.resolve(process.cwd(), 'catalog/tree.json'), 'utf8'),
    ) as { nodes: { id: string; parent_id: string | null; name: string }[] };
    nodes = tree.nodes.map((node) => ({
      id: node.id,
      parentId: node.parent_id,
      name: node.name,
    }));
    console.log('Dry-run sem DATABASE_URL: usando catalog/tree.json como referência da árvore.');
  } else {
    throw new Error('DATABASE_URL é obrigatória para gravar (banco de teste).');
  }

  const plan = planImport(questions, nodes);
  console.log(`Dataset: ${plan.total} questões | prontas: ${plan.rows.length} | inválidas: ${plan.invalid}`);
  console.log('Por processo/ano:', plan.byProcessYear);
  console.log('Vínculo com a árvore:', plan.byMatchKind);
  console.log(`Anuladas: ${plan.annulled} | ocultas por imagem (problematic): ${plan.hiddenByImage}`);
  console.log('Contagens por grande área:', plan.treeCounts);
  if (plan.unlinked.length > 0) {
    console.log(
      `Sem vínculo (${plan.unlinked.length}) — fora da importação até o catálogo cobrir o caminho. Exemplos:`,
      plan.unlinked.slice(0, 5),
    );
  }

  if (!apply) {
    console.log('Dry-run: nada gravado. Para gravar em teste: ACERVO_TESTE=1 npm run import:acervo -- --apply');
    return;
  }

  requireTestEnvironment();
  const db = getDatabase();
  let inserted = 0;
  for (let i = 0; i < plan.rows.length; i += 500) {
    const batch = plan.rows.slice(i, i + 500);
    const result = await db
      .insert(question)
      .values(batch)
      .onConflictDoNothing({ target: question.id })
      .returning({ id: question.id });
    inserted += result.length;
  }
  console.log(
    `Importadas ${inserted} novas; ${plan.rows.length - inserted} já existiam (idempotente).`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('Importação do acervo falhou:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
