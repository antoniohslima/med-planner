import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { CatalogNodeRef } from '../acervo-import';
import {
  commentedQuestionKey,
  isOfficialSourceUrl,
  joinLineBreakHyphens,
  normalizeExtractedText,
  parseAlternatives,
  parseAnswer,
  parseCommentedDataset,
  parseCsv,
  parseExamBoards,
  parseSubjectLinks,
  planCommentedImport,
  type CommentedQuestion,
  type CommentedSubjectLink,
} from '../commented-import';
import { acceptedAlternativesOf, isAcceptedAlternative } from '../question-bank.service';

const nodes: CatalogNodeRef[] = [
  { id: 'cc', parentId: null, name: 'Clínica Cirúrgica' },
  { id: 'cc-principios', parentId: 'cc', name: 'Princípios de Cirurgia' },
  { id: 'cc-principios-ferida', parentId: 'cc-principios', name: 'Ferida Operatória' },
];

function commented(overrides: Partial<CommentedQuestion> = {}): CommentedQuestion {
  return {
    banca: 'ENARE',
    ano: 2023,
    processo_seletivo: 'ENARE 2022/2023',
    especialidade: 'Cirurgia Geral',
    numero_original: 1,
    tema_principal: 'Classificação da ferida operatória',
    subtema: 'Perioperatório',
    enunciado_original: 'Classifique a cirurgia.',
    alternativas_originais: '(A) limpa. (B) contaminada. (C) potencialmente contaminada. (D) suja. (E) infectada.',
    gabarito_oficial: 'C',
    comentario_alternativa_correta: 'Gabarito C.',
    justificativa_a: 'Errada A.',
    justificativa_b: 'Errada B.',
    justificativa_c: 'Correta.',
    justificativa_d: 'Errada D.',
    justificativa_e: 'Errada E.',
    o_que_voce_precisa_saber: 'Pontos.',
    conceito_chave: 'Conceito.',
    referencias_bibliograficas: 'Sabiston.',
    link_prova_original: 'https://www.fuvest.br/prova.pdf',
    link_gabarito_oficial: 'javascript:alert(1)',
    situacao_questao: 'Comentário elaborado',
    observacoes_atualizacoes: '',
    ...overrides,
  };
}

const link = (subjectId: string, dependsOnImage = false): CommentedSubjectLink => ({
  subjectId,
  dependsOnImage,
});

describe('parseCsv', () => {
  it('handles quoted commas, escaped quotes and multi-line fields', () => {
    expect(parseCsv('a,b\n"x, y","linha 1\nlinha ""2"""\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'linha 1\nlinha "2"'],
    ]);
  });

  it('rejects an unterminated quote', () => {
    expect(() => parseCsv('a\n"aberto')).toThrow();
  });
});

describe('parseAlternatives', () => {
  it('parses the inline parenthesis format', () => {
    expect(parseAlternatives('(A) limpa. (B) contaminada. (C) potencialmente contaminada. (D) suja.')).toEqual([
      'limpa.',
      'contaminada.',
      'potencialmente contaminada.',
      'suja.',
    ]);
  });

  it('parses the pipe format', () => {
    expect(parseAlternatives('(A) Um. | (B) Dois. | (C) Três. | (D) Quatro.')).toEqual([
      'Um.',
      'Dois.',
      'Três.',
      'Quatro.',
    ]);
  });

  it('parses the line format and keeps continuation lines', () => {
    expect(parseAlternatives('A) Um\ncontinua\nB) Dois\nC) Três\nD) Quatro\nE) Cinco')).toEqual([
      'Um\ncontinua',
      'Dois',
      'Três',
      'Quatro',
      'Cinco',
    ]);
  });

  it('drops text of the next question leaked into the last alternative', () => {
    expect(
      parseAlternatives('(A) Um. | (B) Dois. | (C) Três. | (D) Quatro. Caso 1 (Questões 101 e 102) Mulher, 65 anos'),
    ).toEqual(['Um.', 'Dois.', 'Três.', 'Quatro.']);
  });

  it('rejects alternatives that swallowed other alternatives', () => {
    expect(
      parseAlternatives('A) Caso um\nB) Caso dois\nC) Caso três A) Tóxico B) Positivo\nD) Positivo\nE) Tóxico'),
    ).toBeNull();
  });
});

describe('parseAnswer', () => {
  it('reads single, multiple and annulled answers', () => {
    expect(parseAnswer('C', 5)).toEqual({ kind: 'answered', correctAlternative: 2, acceptedAlternatives: null });
    expect(parseAnswer('B/A', 4)).toEqual({ kind: 'answered', correctAlternative: 1, acceptedAlternatives: [0, 1] });
    expect(parseAnswer('ANULADA', 4)).toEqual({ kind: 'annulled' });
  });

  it('rejects letters outside the alternatives', () => {
    expect(parseAnswer('E', 4)).toBeNull();
    expect(parseAnswer('X', 5)).toBeNull();
  });
});

describe('parseCommentedDataset and parseExamBoards', () => {
  it('parses a CSV row into a commented question', () => {
    const header = Object.keys(commented()).join(',');
    const values = Object.values(commented()).map((value) => `"${String(value).replace(/"/g, '""')}"`);
    const [parsed] = parseCommentedDataset(`${header}\n${values.join(',')}\n`);
    expect(parsed).toMatchObject({ banca: 'ENARE', ano: 2023, numero_original: 1 });
  });

  it('reads the exam board by process and year', () => {
    const boards = parseExamBoards('banca,ano_processo,organizadora\nENARE,2023,Ebserh / Instituto AOCP\n');
    expect(boards.get('ENARE|2023')).toBe('Ebserh / Instituto AOCP');
  });
});

describe('planCommentedImport', () => {
  it('builds an idempotent row with structured commentary and safe links', () => {
    const question = commented();
    const plan = planCommentedImport(
      [question],
      new Map([[commentedQuestionKey(question), link('cc-principios-ferida')]]),
      nodes,
      new Map([['ENARE|2023', 'Instituto AOCP']]),
    );
    expect(plan.rejected).toEqual([]);
    expect(plan.rows[0]).toMatchObject({
      id: 'acervo:comentada:enare-2023-q001',
      subjectId: 'cc-principios-ferida',
      correctAlternative: 2,
      acceptedAlternatives: null,
      answerKey: 'final',
      process: 'ENARE',
      board: 'Instituto AOCP',
      status: 'valid',
    });
    expect(plan.rows[0].commentary.alternativeExplanations).toHaveLength(5);
    expect(plan.rows[0].commentary.examUrl).toBe('https://www.fuvest.br/prova.pdf');
    expect(plan.rows[0].commentary.answerKeyUrl).toBeNull();
    expect(plan.byArea).toEqual({ 'Clínica Cirúrgica': 1 });
  });

  it('flags annulled, image-dependent and preliminary questions', () => {
    const annulled = commented({ numero_original: 2, gabarito_oficial: 'ANULADA' });
    const image = commented({ numero_original: 3 });
    const preliminary = commented({
      numero_original: 4,
      gabarito_oficial: 'A/D',
      situacao_questao: 'Pendente — comentada sobre gabarito preliminar oficial',
    });
    const plan = planCommentedImport(
      [annulled, image, preliminary],
      new Map([
        [commentedQuestionKey(annulled), link('cc-principios-ferida')],
        [commentedQuestionKey(image), link('cc-principios-ferida', true)],
        [commentedQuestionKey(preliminary), link('cc-principios-ferida')],
      ]),
      nodes,
    );
    expect(plan.rows.map((row) => row.status)).toEqual(['annulled', 'problematic', 'valid']);
    expect(plan.rows[2]).toMatchObject({ answerKey: 'preliminary', acceptedAlternatives: [0, 3] });
    expect(plan).toMatchObject({ annulled: 1, problematic: 1, preliminary: 1, multipleAccepted: 1 });
  });

  it('rejects unmapped, unknown subjects, duplicates and unparseable rows', () => {
    const unmapped = commented({ numero_original: 5 });
    const unknown = commented({ numero_original: 6 });
    const broken = commented({ numero_original: 7, alternativas_originais: 'sem marcadores' });
    const plan = planCommentedImport(
      [unmapped, unknown, unknown, broken],
      new Map([
        [commentedQuestionKey(unknown), link('nao-existe')],
        [commentedQuestionKey(broken), link('cc-principios-ferida')],
        ['enare-2023-q999', link('cc-principios-ferida')],
      ]),
      nodes,
    );
    expect(plan.rows).toEqual([]);
    expect(plan.rejected.map((rejection) => rejection.reason)).toEqual([
      'unmapped',
      'unknown-subject',
      'duplicate-key',
      'unparseable-alternatives',
    ]);
    expect(plan.unusedLinks).toEqual(['enare-2023-q999']);
  });
});

describe('accepted alternatives', () => {
  it('accepts any alternative the board accepted', () => {
    const question = { correctAlternative: 1, acceptedAlternatives: [1, 3], status: 'valid' as const };
    expect(acceptedAlternativesOf(question)).toEqual([1, 3]);
    expect(isAcceptedAlternative(question, 3)).toBe(true);
    expect(isAcceptedAlternative(question, 0)).toBe(false);
    expect(
      acceptedAlternativesOf({ correctAlternative: 2, acceptedAlternatives: null, status: 'valid' }),
    ).toEqual([2]);
  });

  it('has no key for an annulled question and accepts every answer', () => {
    const annulled = { correctAlternative: 0, acceptedAlternatives: null, status: 'annulled' as const };
    expect(acceptedAlternativesOf(annulled)).toEqual([]);
    expect(isAcceptedAlternative(annulled, 3)).toBe(true);
  });
});

describe('data corrections and source safety', () => {
  it('rejects placeholder, duplicated and fully leaked alternatives', () => {
    expect(parseAlternatives('(A) [imagem] | (B) [imagem] | (C) [imagem] | (D) [imagem]')).toBeNull();
    expect(parseAlternatives('(A) (C) | (B) (D) | (C) [imagem] | (D) [imagem]')).toBeNull();
    expect(parseAlternatives('(A) Igual | (B) Igual | (C) Três | (D) Quatro')).toBeNull();
    expect(parseAlternatives('(A) Um | (B) Dois | (C) Três | (D) Caso 4 (Questões 107 e 108)')).toBeNull();
  });

  it('moves a trailing "Note e adote" from the last alternative to the statement', () => {
    const question = commented({
      alternativas_originais: 'A) Um.\nB) Dois.\nC) Três.\nD) Quatro. Note e adote: R é rifampicina.',
    });
    const plan = planCommentedImport(
      [question],
      new Map([[commentedQuestionKey(question), link('cc-principios-ferida')]]),
      nodes,
    );
    expect(plan.rows[0].alternatives[3]).toBe('Quatro.');
    expect(plan.rows[0].statement).toBe('Classifique a cirurgia.\n\nNote e adote: R é rifampicina.');
  });

  it('applies exclusions, text fixes and explanation realignment from the mapping', () => {
    const excluded = commented({ numero_original: 8 });
    const fixed = commented({ numero_original: 9, enunciado_original: 'Agente: CanTiTa sp.' });
    const plan = planCommentedImport(
      [excluded, fixed],
      new Map<string, CommentedSubjectLink>([
        [commentedQuestionKey(excluded), { ...link('cc-principios-ferida'), exclude: 'quebrada' }],
        [
          commentedQuestionKey(fixed),
          {
            ...link('cc-principios-ferida'),
            textFixes: [['CanTiTa', 'Candida']],
            explanationOrder: ['b', 'a', 'c', 'd', 'e'],
            hiddenExplanations: ['e'],
          },
        ],
      ]),
      nodes,
    );
    expect(plan.rejected).toEqual([{ key: 'enare-2023-q008', reason: 'excluded', detail: 'quebrada' }]);
    expect(plan.rows[0].statement).toBe('Agente: Candida sp.');
    expect(plan.rows[0].commentary.alternativeExplanations).toEqual([
      'Errada B.',
      'Errada A.',
      'Correta.',
      'Errada D.',
      null,
    ]);
  });

  it('keeps only official source links', () => {
    expect(isOfficialSourceUrl('https://www.fuvest.br/prova.pdf')).toBe(true);
    expect(isOfficialSourceUrl('https://download.inep.gov.br/enamed/x.pdf')).toBe(true);
    expect(isOfficialSourceUrl('https://arquivos.qconcursos.com/prova.pdf')).toBe(false);
    expect(isOfficialSourceUrl('https://evilgov.br/x')).toBe(false);
  });

  it('does not duplicate the correct explanation into the legacy comment', () => {
    const question = commented();
    const plan = planCommentedImport(
      [question],
      new Map([[commentedQuestionKey(question), link('cc-principios-ferida')]]),
      nodes,
    );
    expect(plan.rows[0].comment).toBeNull();
    expect(plan.rows[0].commentary.correctExplanation).toBe('Gabarito C.');
  });

  it('drops a leaked page footer from the last alternative', () => {
    expect(
      parseAlternatives('(A) um. (B) dois. (C) três. (D) quatro. (E) cinco. GRUPO 01 - ÁREAS BÁSICAS COM ACESSO DIRETO -'),
    ).toEqual(['um.', 'dois.', 'três.', 'quatro.', 'cinco.']);
  });

  it('joins words split by a line break but keeps suspended hyphens and ion charges', () => {
    expect(joinLineBreakHyphens('consulta de pré- natal; encontra- se; BI- RADS')).toBe(
      'consulta de pré-natal; encontra-se; BI-RADS',
    );
    expect(joinLineBreakHyphens('pré- e pós-operatório; Cl- normal')).toBe(
      'pré- e pós-operatório; Cl- normal',
    );
  });

  it('turns symbol-font bullets from the PDF into readable bullets', () => {
    expect(normalizeExtractedText('Exames: \uf0b7 TSH: 0,1 \uf0b7 T4: 8')).toBe('Exames: • TSH: 0,1 • T4: 8');
  });

  it('treats alternatives that describe images as image-dependent', () => {
    const question = commented({
      alternativas_originais: '(A) [Imagem A] Foto um. (B) [Imagem B] Foto dois. (C) [Imagem C] Foto três. (D) [Imagem D] Foto quatro.',
      gabarito_oficial: 'C',
    });
    const plan = planCommentedImport(
      [question],
      new Map([[commentedQuestionKey(question), link('cc-principios-ferida')]]),
      nodes,
    );
    expect(plan.rows[0].status).toBe('problematic');
  });

  it('rejects annulled image-dependent questions and subjects that are not leaves', () => {
    const annulledImage = commented({ gabarito_oficial: 'ANULADA' });
    const nonLeaf = commented({ numero_original: 2 });
    const plan = planCommentedImport(
      [annulledImage, nonLeaf],
      new Map([
        [commentedQuestionKey(annulledImage), link('cc-principios-ferida', true)],
        [commentedQuestionKey(nonLeaf), link('cc-principios')],
      ]),
      nodes,
    );
    expect(plan.rows).toEqual([]);
    expect(plan.rejected.map((rejection) => rejection.reason)).toEqual([
      'annulled-image-dependent',
      'subject-has-children',
    ]);
  });

  it('prepends the referenced case, applies an answer override and warns about loose references', () => {
    const parent = commented({ numero_original: 82, enunciado_original: 'Caso clínico do paciente. Qual o diagnóstico?' });
    const child = commented({ numero_original: 83, enunciado_original: 'Ainda sobre o caso da questão anterior, a conduta é' });
    const loose = commented({ numero_original: 84, enunciado_original: 'O paciente da questão anterior evoluiu mal.' });
    const plan = planCommentedImport(
      [parent, child, loose],
      new Map([
        [commentedQuestionKey(parent), link('cc-principios-ferida')],
        [
          commentedQuestionKey(child),
          {
            ...link('cc-principios-ferida'),
            contextFrom: commentedQuestionKey(parent),
            contextUntil: 'Qual o diagnóstico',
            answerOverride: 'ANULADA',
          },
        ],
        [commentedQuestionKey(loose), link('cc-principios-ferida')],
      ]),
      nodes,
    );
    const childRow = plan.rows.find((row) => row.id.endsWith('q083'));
    expect(childRow?.statement).toBe(
      '[Caso da questão 82] Caso clínico do paciente.\n\nAinda sobre o caso da questão anterior, a conduta é',
    );
    expect(childRow?.status).toBe('annulled');
    expect(childRow?.commentary?.correctExplanation).toMatch(
      /^Questão excluída do cálculo do resultado pela banca\. A letra divulgada como gabarito era C,/,
    );
    expect(plan.warnings).toContainEqual({
      key: 'enare-2023-q084',
      detail: 'enunciado cita outra questão e não tem context_from',
    });
  });

  it('warns about production notes and prep-course citations left in the commentary', () => {
    const question = commented({
      comentario_alternativa_correta: 'Leitura do ECG (p. 9 do PDF): ritmo sinusal.',
      referencias_bibliograficas: 'Medway. Resumo de cirurgia.',
    });
    const plan = planCommentedImport(
      [question],
      new Map([[commentedQuestionKey(question), link('cc-principios-ferida')]]),
      nodes,
    );
    expect(plan.warnings.map((warning) => warning.detail)).toEqual([
      'comentário contém nota interna de produção',
      'comentário cita cursinho ou site comercial',
    ]);
  });

  it('warns about booklet page references, pointers to hidden notes and pirated copies', () => {
    const question = commented({
      comentario_alternativa_correta: 'Na imagem da p. 8 há consolidação; ver observações.',
      referencias_bibliograficas: 'Apostila em https://pt.scribd.com/document/1',
    });
    const plan = planCommentedImport(
      [question],
      new Map([[commentedQuestionKey(question), link('cc-principios-ferida')]]),
      nodes,
    );
    expect(plan.warnings.map((warning) => warning.detail)).toEqual([
      'comentário contém nota interna de produção',
      'comentário remete às observações, que o aluno não vê',
      'comentário cita cursinho ou site comercial',
    ]);
  });

  it('reads every optional field of the subject mapping', () => {
    const links = parseSubjectLinks(
      JSON.stringify({
        'enare-2023-q083': {
          subject_id: 'cc-principios-ferida',
          depends_on_image: true,
          exclude: 'itens vazaram para a questão seguinte',
          explanation_order: ['b', 'a', 'c', 'd', 'e'],
          hidden_explanations: ['c'],
          text_fixes: [['antes', 'depois']],
          answer_override: 'ANULADA',
          context_from: 'enare-2023-q082',
          context_until: 'Qual o diagnóstico',
        },
      }),
    );
    expect(links.get('enare-2023-q083')).toEqual({
      subjectId: 'cc-principios-ferida',
      dependsOnImage: true,
      exclude: 'itens vazaram para a questão seguinte',
      explanationOrder: ['b', 'a', 'c', 'd', 'e'],
      hiddenExplanations: ['c'],
      textFixes: [['antes', 'depois']],
      answerOverride: 'ANULADA',
      contextFrom: 'enare-2023-q082',
      contextUntil: 'Qual o diagnóstico',
    });
  });

  it('keeps the committed mapping pointed at catalog subjects and existing cases', () => {
    const tree = JSON.parse(readFileSync(path.resolve('catalog/tree.json'), 'utf8')) as {
      nodes: { id: string; parent_id: string | null }[];
    };
    const ids = new Set(tree.nodes.map((node) => node.id));
    const parents = new Set(tree.nodes.map((node) => node.parent_id));
    const links = parseSubjectLinks(
      readFileSync(path.resolve('scripts/data/commented-questions-subjects.json'), 'utf8'),
    );
    for (const [key, mapped] of links) {
      if (mapped.exclude) continue;
      expect(ids.has(mapped.subjectId), `${key} -> ${mapped.subjectId}`).toBe(true);
      expect(parents.has(mapped.subjectId), `${key} -> ${mapped.subjectId}`).toBe(false);
      if (mapped.contextFrom) expect(links.has(mapped.contextFrom), `${key} context`).toBe(true);
    }
  });
});
