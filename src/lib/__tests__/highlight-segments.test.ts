import { describe, expect, it } from 'vitest';

import { segmentHighlightedText } from '../highlight-segments';

describe('segmentHighlightedText', () => {
  it('returns the whole text unmarked when there are no highlights', () => {
    expect(segmentHighlightedText('Pré-eclâmpsia grave', [])).toEqual([
      { text: 'Pré-eclâmpsia grave', highlightId: null, color: null },
    ]);
  });

  it('splits plain and marked stretches', () => {
    const segments = segmentHighlightedText('pressão arterial elevada', [
      { id: 'h1', startOffset: 8, endOffset: 16, color: 'yellow' },
    ]);
    expect(segments).toEqual([
      { text: 'pressão ', highlightId: null, color: null },
      { text: 'arterial', highlightId: 'h1', color: 'yellow' },
      { text: ' elevada', highlightId: null, color: null },
    ]);
  });

  it('lets the most recently created highlight win where highlights overlap', () => {
    const segments = segmentHighlightedText('abcdefghij', [
      {
        id: 'older',
        startOffset: 0,
        endOffset: 8,
        color: 'yellow',
        createdAt: '2026-12-11T09:00:00.000Z',
      },
      {
        id: 'newer',
        startOffset: 4,
        endOffset: 10,
        color: 'pink',
        createdAt: '2026-12-11T10:00:00.000Z',
      },
    ]);
    expect(segments).toEqual([
      { text: 'abcd', highlightId: 'older', color: 'yellow' },
      { text: 'efghij', highlightId: 'newer', color: 'pink' },
    ]);
  });

  it('lets the later highlight in the list win when createdAt ties or is absent', () => {
    const segments = segmentHighlightedText('abcdef', [
      { id: 'first', startOffset: 0, endOffset: 6, color: 'green' },
      { id: 'second', startOffset: 2, endOffset: 4, color: 'blue' },
    ]);
    expect(segments).toEqual([
      { text: 'ab', highlightId: 'first', color: 'green' },
      { text: 'cd', highlightId: 'second', color: 'blue' },
      { text: 'ef', highlightId: 'first', color: 'green' },
    ]);
  });

  it('clamps out-of-range offsets and drops empty highlights', () => {
    const segments = segmentHighlightedText('abc', [
      { id: 'wide', startOffset: -5, endOffset: 99, color: 'blue' },
      { id: 'empty', startOffset: 2, endOffset: 2, color: 'pink' },
    ]);
    expect(segments).toEqual([{ text: 'abc', highlightId: 'wide', color: 'blue' }]);
    expect(segmentHighlightedText('', [])).toEqual([]);
  });
});
