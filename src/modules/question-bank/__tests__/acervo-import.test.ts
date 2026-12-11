import { describe, expect, it } from 'vitest';

import {
  planImport,
  type AcervoQuestion,
  type CatalogNodeRef,
} from '../acervo-import';

const nodes: CatalogNodeRef[] = [
  { id: 'cm', parentId: null, name: 'Clínica Médica' },
  { id: 'cm-infecto', parentId: 'cm', name: 'Infectologia' },
  { id: 'cm-infecto-snc', parentId: 'cm-infecto', name: 'Infecções do SNC' },
  {
    id: 'cm-infecto-snc-meningites',
    parentId: 'cm-infecto-snc',
    name: 'Meningites em Adultos',
  },
];

function question(overrides: Partial<AcervoQuestion>): AcervoQuestion {
  return {
    id: 'ses-pe-2025.1-q001',
    processo: 'SES-PE',
    banca: 'IAUPE',
    ano: 2025,
    edicao: '2025.I',
    numero: 1,
    enunciado: 'Enunciado',
    alternativas: { A: 'a', B: 'b', C: 'c', D: 'd' },
    gabarito: 'B',
    anulada: false,
    depende_imagem: false,
    caminho_arvore: [
      'Clínica Médica',
      'Infectologia',
      'Infecções do SNC',
      'Meningites em Adultos',
    ],
    assunto_guia_id: null,
    ...overrides,
  };
}

describe('planImport', () => {
  it('maps exact path, source label and idempotent id', () => {
    const plan = planImport([question({})], nodes);
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]).toMatchObject({
      id: 'acervo:ses-pe-2025.1-q001',
      subjectId: 'cm-infecto-snc-meningites',
      institution: 'SES-PE',
      board: 'IAUPE',
      year: 2025,
      correctAlternative: 1,
      status: 'valid',
    });
  });

  it('marks annulled and hides image-dependent as problematic', () => {
    const plan = planImport(
      [
        question({ id: 'a', anulada: true }),
        question({ id: 'b', depende_imagem: true }),
      ],
      nodes,
    );
    expect(plan.rows.map((row) => row.status)).toEqual(['annulled', 'problematic']);
    expect(plan.annulled).toBe(1);
    expect(plan.hiddenByImage).toBe(1);
  });

  it('reports unlinked subjects instead of importing them', () => {
    const plan = planImport(
      [question({ caminho_arvore: ['Preventiva & Social', 'SUS'] })],
      nodes,
    );
    expect(plan.rows).toHaveLength(0);
    expect(plan.unlinked).toHaveLength(1);
  });
});
