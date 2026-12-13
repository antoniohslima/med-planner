import { describe, expect, it } from 'vitest';

import { makeFakeReviewLogRepository } from '@/modules/testing/fakes';

import { getReviewHistory } from '../review-log.service';

describe('getReviewHistory', () => {
  it('returns the last seven logical days ending today, oldest first', async () => {
    const reviewLog = makeFakeReviewLogRepository();
    const insert = (logicalDay: string, idempotencyKey: string) =>
      reviewLog.insert({
        userId: 'user-1',
        subjectId: 's1',
        logicalDay,
        correctCount: 3,
        origin: 'free',
        idempotencyKey,
      });
    await insert('2026-12-13', 'a');
    await insert('2026-12-13', 'b');
    await insert('2026-12-08', 'c');
    await insert('2026-12-01', 'too-old');
    await reviewLog.insert({
      userId: 'someone-else',
      subjectId: 's1',
      logicalDay: '2026-12-13',
      correctCount: 1,
      origin: 'free',
      idempotencyKey: 'other',
    });

    const history = await getReviewHistory({ reviewLog }, { userId: 'user-1', logicalDay: '2026-12-13' });

    expect(history).toEqual([
      { date: '2026-12-07', blocksReviewed: 0 },
      { date: '2026-12-08', blocksReviewed: 1 },
      { date: '2026-12-09', blocksReviewed: 0 },
      { date: '2026-12-10', blocksReviewed: 0 },
      { date: '2026-12-11', blocksReviewed: 0 },
      { date: '2026-12-12', blocksReviewed: 0 },
      { date: '2026-12-13', blocksReviewed: 2 },
    ]);
  });
});
