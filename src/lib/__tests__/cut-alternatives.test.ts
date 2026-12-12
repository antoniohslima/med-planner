import { describe, expect, it } from 'vitest';

import { nextSelectableAlternative, toggleCutAlternative } from '../cut-alternatives';

describe('toggleCutAlternative', () => {
  it('corta uma alternativa sem mexer na seleção de outra', () => {
    const result = toggleCutAlternative(new Set(), 2, 0);
    expect([...result.cut]).toEqual([2]);
    expect(result.chosen).toBe(0);
  });

  it('cortar a alternativa selecionada desmarca a seleção', () => {
    const result = toggleCutAlternative(new Set(), 1, 1);
    expect([...result.cut]).toEqual([1]);
    expect(result.chosen).toBeNull();
  });

  it('tocar de novo restaura a alternativa', () => {
    const result = toggleCutAlternative(new Set([1, 3]), 1, null);
    expect([...result.cut]).toEqual([3]);
    expect(result.chosen).toBeNull();
  });
});

describe('nextSelectableAlternative', () => {
  it('pula alternativas cortadas ao navegar', () => {
    expect(nextSelectableAlternative(5, 0, 1, new Set([1, 2]))).toBe(3);
    expect(nextSelectableAlternative(5, 4, -1, new Set([3]))).toBe(2);
  });

  it('sem seleção, começa na primeira ou última não cortada', () => {
    expect(nextSelectableAlternative(5, null, 1, new Set([0]))).toBe(1);
    expect(nextSelectableAlternative(5, null, -1, new Set([4]))).toBe(3);
  });

  it('não sai dos limites', () => {
    expect(nextSelectableAlternative(5, 4, 1, new Set())).toBe(4);
    expect(nextSelectableAlternative(5, 0, -1, new Set())).toBe(0);
    expect(nextSelectableAlternative(5, 3, 1, new Set([4]))).toBe(3);
  });
});
