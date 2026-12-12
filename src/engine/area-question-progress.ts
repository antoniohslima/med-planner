export interface AreaQuestionStats {
  areaId: string;
  name: string;
  doneQuestions: number;
  totalQuestions: number;
  remainingQuestions: number;
  percent: number;
  attempts: number;
  correctAttempts: number;
  accuracyPercent: number | null;
}

export interface QuestionBankProgress {
  areas: AreaQuestionStats[];
  doneQuestions: number;
  totalQuestions: number;
  remainingQuestions: number;
  percent: number;
}

export interface SubjectQuestionCounts {
  subjectId: string;
  totalQuestions: number;
  doneQuestions: number;
  attempts: number;
  correctAttempts: number;
}

function percentOf(done: number, total: number): number {
  if (total <= 0) return 0;
  if (done >= total) return 100;
  return Math.min(99, Math.round((done / total) * 100));
}

export function buildAreaQuestionProgress(input: {
  areas: { areaId: string; name: string }[];
  rootIdBySubjectId: Map<string, string>;
  countsBySubject: SubjectQuestionCounts[];
}): QuestionBankProgress {
  const buckets = new Map(
    input.areas.map((area) => [
      area.areaId,
      { ...area, doneQuestions: 0, totalQuestions: 0, attempts: 0, correctAttempts: 0 },
    ]),
  );

  for (const counts of input.countsBySubject) {
    const rootId = input.rootIdBySubjectId.get(counts.subjectId);
    if (rootId === undefined) continue;
    const bucket = buckets.get(rootId);
    if (bucket === undefined) continue;
    bucket.totalQuestions += counts.totalQuestions;
    bucket.doneQuestions += Math.min(counts.doneQuestions, counts.totalQuestions);
    bucket.attempts += counts.attempts;
    bucket.correctAttempts += counts.correctAttempts;
  }

  const areas: AreaQuestionStats[] = [...buckets.values()].map((bucket) => ({
    areaId: bucket.areaId,
    name: bucket.name,
    doneQuestions: bucket.doneQuestions,
    totalQuestions: bucket.totalQuestions,
    remainingQuestions: Math.max(0, bucket.totalQuestions - bucket.doneQuestions),
    percent: percentOf(bucket.doneQuestions, bucket.totalQuestions),
    attempts: bucket.attempts,
    correctAttempts: bucket.correctAttempts,
    accuracyPercent:
      bucket.attempts > 0 ? Math.round((bucket.correctAttempts / bucket.attempts) * 100) : null,
  }));

  const doneQuestions = areas.reduce((sum, area) => sum + area.doneQuestions, 0);
  const totalQuestions = areas.reduce((sum, area) => sum + area.totalQuestions, 0);

  return {
    areas,
    doneQuestions,
    totalQuestions,
    remainingQuestions: Math.max(0, totalQuestions - doneQuestions),
    percent: percentOf(doneQuestions, totalQuestions),
  };
}
