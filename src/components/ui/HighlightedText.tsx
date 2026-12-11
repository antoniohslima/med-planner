'use client';

import type { MouseEvent } from 'react';

import {
  segmentHighlightedText,
  type HighlightColor,
  type TextHighlight,
} from '@/lib/highlight-segments';

export interface HighlightedTextHighlight extends TextHighlight {
  field: 'statement' | 'alternative';
  alternativeIndex: number | null;
}

const HIGHLIGHT_BACKGROUND: Record<HighlightColor, string> = {
  yellow: 'var(--highlight-yellow)',
  green: 'var(--highlight-green)',
  pink: 'var(--highlight-pink)',
  blue: 'var(--highlight-blue)',
};

export function HighlightedText({
  text,
  highlights,
  onHighlightClick,
}: {
  text: string;
  highlights: TextHighlight[];
  onHighlightClick?: (highlightId: string) => void;
}) {
  const segments = segmentHighlightedText(text, highlights);
  return (
    <>
      {segments.map((segment, index) =>
        segment.highlightId && segment.color ? (
          <mark
            key={`${segment.highlightId}-${index}`}
            data-highlight-id={segment.highlightId}
            title={onHighlightClick ? 'Clique para remover a marcação' : undefined}
            onClick={
              onHighlightClick
                ? (event: MouseEvent) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onHighlightClick(segment.highlightId as string);
                  }
                : undefined
            }
            className={onHighlightClick ? 'cursor-pointer' : undefined}
            style={{
              backgroundColor: HIGHLIGHT_BACKGROUND[segment.color],
              color: 'inherit',
              borderRadius: '3px',
              padding: '0 1px',
            }}
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}
