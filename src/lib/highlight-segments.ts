export type HighlightColor = 'yellow' | 'green' | 'pink' | 'blue';

export interface TextHighlight {
  id: string;
  startOffset: number;
  endOffset: number;
  color: HighlightColor;
  createdAt?: string;
}

export interface HighlightSegment {
  text: string;
  highlightId: string | null;
  color: HighlightColor | null;
}

export const HIGHLIGHT_COLORS: { value: HighlightColor; label: string }[] = [
  { value: 'yellow', label: 'Amarelo' },
  { value: 'green', label: 'Verde' },
  { value: 'pink', label: 'Rosa' },
  { value: 'blue', label: 'Azul' },
];

export function segmentHighlightedText(
  text: string,
  highlights: TextHighlight[],
): HighlightSegment[] {
  if (text.length === 0) return [];
  const valid = highlights
    .map((highlight, order) => ({
      ...highlight,
      order,
      startOffset: Math.max(0, Math.min(text.length, highlight.startOffset)),
      endOffset: Math.max(0, Math.min(text.length, highlight.endOffset)),
    }))
    .filter((highlight) => highlight.endOffset > highlight.startOffset);
  if (valid.length === 0) return [{ text, highlightId: null, color: null }];

  const boundaries = new Set<number>([0, text.length]);
  for (const highlight of valid) {
    boundaries.add(highlight.startOffset);
    boundaries.add(highlight.endOffset);
  }
  const sortedBoundaries = [...boundaries].sort((a, b) => a - b);

  const segments: HighlightSegment[] = [];
  for (let index = 0; index < sortedBoundaries.length - 1; index += 1) {
    const start = sortedBoundaries[index];
    const end = sortedBoundaries[index + 1];
    if (end <= start) continue;
    const covering = valid
      .filter((highlight) => highlight.startOffset <= start && highlight.endOffset >= end)
      .sort((a, b) => {
        const byCreatedAt = (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
        return byCreatedAt !== 0 ? byCreatedAt : a.order - b.order;
      });
    const winner = covering.at(-1) ?? null;
    const segment: HighlightSegment = {
      text: text.slice(start, end),
      highlightId: winner?.id ?? null,
      color: winner?.color ?? null,
    };
    const previous = segments.at(-1);
    if (
      previous &&
      previous.highlightId === segment.highlightId &&
      previous.color === segment.color
    ) {
      previous.text += segment.text;
    } else {
      segments.push(segment);
    }
  }
  return segments;
}
