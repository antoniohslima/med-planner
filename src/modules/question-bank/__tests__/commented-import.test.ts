import { describe, expect, it } from 'vitest';

import type { CatalogNodeRef } from '../acervo-import';
import {
  commentedQuestionKey,
  parseAlternatives,
  parseAnswer,
  parseCommentedDataset,
  parseCsv,
  parseExamBoards,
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
    link_prova_original: 'https://example.org/prova.pdf',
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
    expect(plan.rows[0].commentary.examUrl).toBe('https://example.org/prova.pdf');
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
    const question = { correctAlternative: 1, acceptedAlternatives: [1, 3] };
    expect(acceptedAlternativesOf(question)).toEqual([1, 3]);
    expect(isAcceptedAlternative(question, 3)).toBe(true);
    expect(isAcceptedAlternative(question, 0)).toBe(false);
    expect(acceptedAlternativesOf({ correctAlternative: 2, acceptedAlternatives: null })).toEqual([2]);
  });
});
