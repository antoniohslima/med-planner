export type AchievementDifficulty = 'Fácil' | 'Média' | 'Difícil' | 'Lendária';
export type AchievementCategory = 'Grandes áreas' | 'Especialidades' | 'Marcos do caminho';

export type AchievementRule =
  | { kind: 'scope'; nodeNames: string[] }
  | { kind: 'allQuestions' }
  | { kind: 'distinctCount'; target: number }
  | { kind: 'dayStreak'; target: number }
  | { kind: 'hourWindow'; fromHour: number; toHour: number }
  | { kind: 'weekend' }
  | { kind: 'noGuessStreak'; target: number }
  | { kind: 'accuracyBlock'; size: number; rate: number }
  | { kind: 'reviews'; target: number }
  | { kind: 'pendingZero' }
  | { kind: 'comeback'; target: number }
  | { kind: 'explorer'; target: number }
  | { kind: 'process' }
  | { kind: 'future' };

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  difficulty: AchievementDifficulty;
  category: AchievementCategory;
  art: string;
  future: boolean;
  rule: AchievementRule;
}

export interface AchievementAttemptFact {
  questionId: string;
  subjectId: string;
  sessionId: string | null;
  correct: boolean;
  metacognition: string | null;
  localDay: string;
  localHour: number;
  at: string;
}

export interface AchievementQuestionFact {
  id: string;
  subjectId: string;
  status: string;
  process: string | null;
}

export interface AchievementCatalogNodeFact {
  id: string;
  parentId: string | null;
  name: string | null;
}

export interface AchievementFacts {
  attempts: AchievementAttemptFact[];
  questions: AchievementQuestionFact[];
  catalogNodes: AchievementCatalogNodeFact[];
  pendingReviews: number;
}

export interface AchievementProgress {
  id: string;
  unlocked: boolean;
  current: number;
  target: number;
}

const AREAS = 'Grandes áreas' as const;
const SPECIALTIES = 'Especialidades' as const;
const MILESTONES = 'Marcos do caminho' as const;

function scope(nodeNames: string[]): AchievementRule {
  return { kind: 'scope', nodeNames };
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  { id: 'mestre-clinica-medica', title: 'Mestre da Clínica Médica', description: 'Complete todas as questões de Clínica Médica.', difficulty: 'Difícil', category: AREAS, art: '/emblemas/01-mestre-clinica-medica.webp', future: false, rule: scope(['Clínica Médica']) },
  { id: 'mestre-clinica-cirurgica', title: 'Mestre da Clínica Cirúrgica', description: 'Complete todas as questões de Clínica Cirúrgica.', difficulty: 'Difícil', category: AREAS, art: '/emblemas/02-mestre-clinica-cirurgica.webp', future: false, rule: scope(['Clínica Cirúrgica']) },
  { id: 'guardiao-vida-que-nasce', title: 'Guardião da Vida que Nasce', description: 'Complete todas as questões de Ginecologia e Obstetrícia.', difficulty: 'Difícil', category: AREAS, art: '/emblemas/03-guardiao-vida-que-nasce.webp', future: false, rule: scope(['Ginecologia e Obstetrícia']) },
  { id: 'mestre-pediatria', title: 'Mestre da Pediatria', description: 'Complete todas as questões de Pediatria.', difficulty: 'Difícil', category: AREAS, art: '/emblemas/04-mestre-pediatria.webp', future: false, rule: scope(['Pediatria']) },
  { id: 'escudo-saude-coletiva', title: 'Escudo da Saúde Coletiva', description: 'Complete todas as questões de Preventiva & Social.', difficulty: 'Difícil', category: AREAS, art: '/emblemas/05-escudo-saude-coletiva.webp', future: false, rule: scope(['Preventiva & Social']) },
  { id: 'lenda-do-pulso', title: 'Lenda do Pulso', description: 'Complete o acervo inteiro: todas as questões do Pulso.', difficulty: 'Lendária', category: AREAS, art: '/emblemas/06-lenda-do-pulso.webp', future: false, rule: { kind: 'allQuestions' } },
  { id: 'mestre-neuroclinica', title: 'Mestre da Neuroclínica', description: 'Complete Neurologia na Clínica Médica e na Pediatria.', difficulty: 'Difícil', category: SPECIALTIES, art: '/emblemas/07-mestre-neuroclinica.webp', future: false, rule: scope(['Neurologia']) },
  { id: 'coracao-de-ouro', title: 'Coração de Ouro', description: 'Complete todas as questões de Cardiologia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/08-coracao-de-ouro.webp', future: false, rule: scope(['Cardiologia']) },
  { id: 'cacador-de-parasitas', title: 'Caçador de Parasitas', description: 'Complete todas as questões de Infectologia.', difficulty: 'Difícil', category: SPECIALTIES, art: '/emblemas/09-cacador-de-microbios.webp', future: false, rule: scope(['Infectologia']) },
  { id: 'pulmao-de-aco', title: 'Pulmão de Aço', description: 'Complete todas as questões de Pneumologia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/10-pulmao-de-aco.webp', future: false, rule: scope(['Pneumologia']) },
  { id: 'protetor-dos-rins', title: 'Protetor dos Rins', description: 'Complete todas as questões de Nefrologia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/11-guardiao-dos-rins.webp', future: false, rule: scope(['Nefrologia']) },
  { id: 'alquimista-hormonal', title: 'Alquimista Hormonal', description: 'Complete todas as questões de Endocrinologia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/12-alquimista-hormonal.webp', future: false, rule: scope(['Endocrinologia']) },
  { id: 'mestre-do-bisturi', title: 'Mestre do Bisturi', description: 'Complete todas as questões de Cirurgia Geral.', difficulty: 'Difícil', category: SPECIALTIES, art: '/emblemas/13-mestre-do-bisturi.webp', future: false, rule: scope(['Cirurgia Geral']) },
  { id: 'osso-forte', title: 'Osso Forte', description: 'Complete todas as questões de Ortopedia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/14-osso-forte.webp', future: false, rule: scope(['Ortopedia']) },
  { id: 'olho-de-aguia', title: 'Olho de Águia', description: 'Complete todas as questões de Oftalmologia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/15-olho-de-aguia.webp', future: false, rule: scope(['Oftalmologia']) },
  { id: 'pele-de-diamante', title: 'Pele de Diamante', description: 'Complete todas as questões de Dermatologia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/16-pele-de-diamante.webp', future: false, rule: scope(['Dermatologia']) },
  { id: 'mente-serena', title: 'Mente Serena', description: 'Complete todas as questões de Psiquiatria.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/17-mente-serena.webp', future: false, rule: scope(['Psiquiatria']) },
  { id: 'sangue-real', title: 'Sangue Real', description: 'Complete todas as questões de Hematologia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/18-sangue-real.webp', future: false, rule: scope(['Hematologia']) },
  { id: 'anjo-da-emergencia', title: 'Anjo da Emergência', description: 'Complete todas as questões de Urgência e Emergência.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/19-anjo-da-emergencia.webp', future: false, rule: scope(['Urgência e Emergência']) },
  { id: 'mestre-da-digestao', title: 'Mestre da Digestão', description: 'Complete todas as questões de Gastroenterologia.', difficulty: 'Média', category: SPECIALTIES, art: '/emblemas/20-mestre-da-digestao.webp', future: false, rule: scope(['Gastroenterologia']) },
  { id: 'primeiro-pulso', title: 'Primeiro Pulso', description: 'Responda sua primeira questão no Pulso.', difficulty: 'Fácil', category: MILESTONES, art: '/emblemas/21-primeiro-pulso.webp', future: false, rule: { kind: 'distinctCount', target: 1 } },
  { id: 'aquecendo-os-motores', title: 'Aquecendo os Motores', description: 'Faça 100 questões no total.', difficulty: 'Fácil', category: MILESTONES, art: '/emblemas/22-aquecendo-os-motores.webp', future: false, rule: { kind: 'distinctCount', target: 100 } },
  { id: 'ritmo-de-prova', title: 'Ritmo de Prova', description: 'Faça 500 questões no total.', difficulty: 'Média', category: MILESTONES, art: '/emblemas/23-ritmo-de-prova.webp', future: false, rule: { kind: 'distinctCount', target: 500 } },
  { id: 'mil-e-contando', title: 'Mil e Contando', description: 'Faça 1.000 questões no total.', difficulty: 'Média', category: MILESTONES, art: '/emblemas/24-mil-questoes.webp', future: false, rule: { kind: 'distinctCount', target: 1000 } },
  { id: 'maratonista-do-saber', title: 'Maratonista do Saber', description: 'Faça 2.500 questões no total.', difficulty: 'Difícil', category: MILESTONES, art: '/emblemas/25-maratonista-do-saber.webp', future: false, rule: { kind: 'distinctCount', target: 2500 } },
  { id: 'semana-perfeita', title: 'Semana Perfeita', description: 'Estude 7 dias seguidos.', difficulty: 'Fácil', category: MILESTONES, art: '/emblemas/26-semana-perfeita.webp', future: false, rule: { kind: 'dayStreak', target: 7 } },
  { id: 'mes-de-ferro', title: 'Mês de Ferro', description: 'Estude 30 dias seguidos.', difficulty: 'Difícil', category: MILESTONES, art: '/emblemas/27-mes-de-ferro.webp', future: false, rule: { kind: 'dayStreak', target: 30 } },
  { id: 'cem-dias-de-pulso', title: 'Cem Dias de Pulso', description: 'Estude 100 dias seguidos.', difficulty: 'Lendária', category: MILESTONES, art: '/emblemas/28-cem-dias-de-pulso.webp', future: false, rule: { kind: 'dayStreak', target: 100 } },
  { id: 'madrugador', title: 'Madrugador', description: 'Estude entre 00:00 e 6:00 da manhã.', difficulty: 'Fácil', category: MILESTONES, art: '/emblemas/29-madrugador.webp', future: false, rule: { kind: 'hourWindow', fromHour: 0, toHour: 6 } },
  { id: 'coruja-da-noite', title: 'Coruja da Noite', description: 'Estude depois das 23h.', difficulty: 'Fácil', category: MILESTONES, art: '/emblemas/30-coruja-da-noite.webp', future: false, rule: { kind: 'hourWindow', fromHour: 23, toHour: 24 } },
  { id: 'fim-de-semana-sagrado', title: 'Fim de Semana Sagrado', description: 'Estude no sábado e no domingo.', difficulty: 'Fácil', category: MILESTONES, art: '/emblemas/31-fim-de-semana-sagrado.webp', future: false, rule: { kind: 'weekend' } },
  { id: 'sem-chute', title: 'Sem Chute', description: 'Acerte 50 questões seguidas sem marcar “chutei”.', difficulty: 'Difícil', category: MILESTONES, art: '/emblemas/32-sem-chute.webp', future: false, rule: { kind: 'noGuessStreak', target: 50 } },
  { id: 'precisao-cirurgica', title: 'Precisão Cirúrgica', description: 'Alcance 90% de acerto num bloco de 50 questões.', difficulty: 'Difícil', category: MILESTONES, art: '/emblemas/33-precisao-cirurgica.webp', future: false, rule: { kind: 'accuracyBlock', size: 50, rate: 0.9 } },
  { id: 'memoria-de-elefante', title: 'Memória de Elefante', description: 'Faça 200 revisões espaçadas.', difficulty: 'Média', category: MILESTONES, art: '/emblemas/34-memoria-de-elefante.webp', future: false, rule: { kind: 'reviews', target: 200 } },
  { id: 'revisao-em-dia', title: 'Revisão em Dia', description: 'Zere suas revisões pendentes.', difficulty: 'Fácil', category: MILESTONES, art: '/emblemas/35-revisao-em-dia.webp', future: false, rule: { kind: 'pendingZero' } },
  { id: 'volta-por-cima', title: 'Volta por Cima', description: 'Acerte 20 questões que você já tinha errado antes.', difficulty: 'Média', category: MILESTONES, art: '/emblemas/36-volta-por-cima.webp', future: false, rule: { kind: 'comeback', target: 20 } },
  { id: 'explorador', title: 'Explorador', description: 'Faça questões das 5 grandes áreas no mesmo dia.', difficulty: 'Fácil', category: MILESTONES, art: '/emblemas/37-explorador.webp', future: false, rule: { kind: 'explorer', target: 5 } },
  { id: 'especialista-em-banca', title: 'Especialista em Banca', description: 'Complete todas as questões de um processo (ex.: SES-PE).', difficulty: 'Lendária', category: MILESTONES, art: '/emblemas/38-especialista-em-banca.webp', future: false, rule: { kind: 'process' } },
  { id: 'simulado-completo', title: 'Simulado Completo', description: 'Termine uma prova inteira no modo simulado.', difficulty: 'Média', category: MILESTONES, art: '/emblemas/39-simulado-completo.webp', future: true, rule: { kind: 'future' } },
  { id: 'embaixador-do-pulso', title: 'Embaixador do Pulso', description: 'Convide um amigo que assina o Pulso.', difficulty: 'Média', category: MILESTONES, art: '/emblemas/40-embaixador.webp', future: true, rule: { kind: 'future' } },
];

export const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

const DAY_MS = 86_400_000;

function dayToMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function progress(id: string, current: number, target: number): AchievementProgress {
  return { id, current, target, unlocked: target > 0 && current >= target };
}

export function evaluateAchievements(facts: AchievementFacts): AchievementProgress[] {
  const attempts = [...facts.attempts].sort((a, b) => a.at.localeCompare(b.at));
  const validQuestions = facts.questions.filter((q) => q.status === 'valid');
  const annulledQuestionIds = new Set(
    facts.questions.filter((q) => q.status === 'annulled').map((q) => q.id),
  );
  const scoredAttempts = attempts.filter((attempt) => !annulledQuestionIds.has(attempt.questionId));
  const validIds = new Set(validQuestions.map((q) => q.id));
  const answeredValid = new Set(
    attempts.map((a) => a.questionId).filter((id) => validIds.has(id)),
  );
  const distinctAnswered = new Set(attempts.map((a) => a.questionId)).size;

  const parentOf = new Map(facts.catalogNodes.map((n) => [n.id, n.parentId]));
  const rootOf = (nodeId: string): string => {
    let current = nodeId;
    const seen = new Set<string>();
    while (parentOf.get(current) && !seen.has(current)) {
      seen.add(current);
      current = parentOf.get(current)!;
    }
    return current;
  };
  const descendantsOf = (rootIds: string[]): Set<string> => {
    const children = new Map<string, string[]>();
    for (const node of facts.catalogNodes) {
      if (!node.parentId) continue;
      children.set(node.parentId, [...(children.get(node.parentId) ?? []), node.id]);
    }
    const result = new Set<string>();
    const stack = [...rootIds];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (result.has(id)) continue;
      result.add(id);
      stack.push(...(children.get(id) ?? []));
    }
    return result;
  };

  const scopeProgress = (nodeNames: string[]) => {
    const roots = facts.catalogNodes
      .filter((n) => n.name !== null && nodeNames.includes(n.name))
      .map((n) => n.id);
    const subjects = descendantsOf(roots);
    const inScope = validQuestions.filter((q) => subjects.has(q.subjectId));
    const done = inScope.filter((q) => answeredValid.has(q.id)).length;
    return { current: done, target: inScope.length };
  };

  const studyDays = [...new Set(attempts.map((a) => a.localDay))].sort();
  let bestStreak = 0;
  let run = 0;
  let previousMs: number | null = null;
  for (const day of studyDays) {
    const ms = dayToMs(day);
    run = previousMs !== null && ms - previousMs === DAY_MS ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    previousMs = ms;
  }

  const weekendBest = (() => {
    const days = new Set(studyDays);
    let best = 0;
    for (const day of studyDays) {
      const weekday = new Date(dayToMs(day)).getUTCDay();
      if (weekday === 6) {
        const sunday = new Date(dayToMs(day) + DAY_MS).toISOString().slice(0, 10);
        best = Math.max(best, days.has(sunday) ? 2 : 1);
      } else if (weekday === 0) {
        best = Math.max(best, 1);
      }
    }
    return best;
  })();

  let bestNoGuess = 0;
  let noGuessRun = 0;
  for (const attempt of scoredAttempts) {
    const guessed = attempt.metacognition === 'guessed' || attempt.metacognition === 'lucky_correct';
    noGuessRun = attempt.correct && !guessed ? noGuessRun + 1 : 0;
    bestNoGuess = Math.max(bestNoGuess, noGuessRun);
  }

  const bestBlockCorrect = (size: number): number => {
    const bySession = new Map<string, boolean[]>();
    for (const attempt of scoredAttempts) {
      if (!attempt.sessionId) continue;
      bySession.set(attempt.sessionId, [...(bySession.get(attempt.sessionId) ?? []), attempt.correct]);
    }
    let best = 0;
    for (const results of bySession.values()) {
      const window = Math.min(size, results.length);
      let correct = results.slice(0, window).filter(Boolean).length;
      best = Math.max(best, correct);
      for (let i = window; i < results.length; i += 1) {
        correct += (results[i] ? 1 : 0) - (results[i - window] ? 1 : 0);
        best = Math.max(best, correct);
      }
    }
    return best;
  };

  const seenQuestions = new Set<string>();
  let reviewCount = 0;
  const wrongBefore = new Set<string>();
  const comeback = new Set<string>();
  for (const attempt of scoredAttempts) {
    if (seenQuestions.has(attempt.questionId)) reviewCount += 1;
    seenQuestions.add(attempt.questionId);
    if (!attempt.correct) wrongBefore.add(attempt.questionId);
    else if (wrongBefore.has(attempt.questionId)) comeback.add(attempt.questionId);
  }

  const areasPerDay = new Map<string, Set<string>>();
  for (const attempt of attempts) {
    const areas = areasPerDay.get(attempt.localDay) ?? new Set<string>();
    areas.add(rootOf(attempt.subjectId));
    areasPerDay.set(attempt.localDay, areas);
  }
  const explorerBest = Math.max(0, ...[...areasPerDay.values()].map((s) => s.size));

  const processBest = (() => {
    const groups = new Map<string, { done: number; total: number }>();
    for (const question of validQuestions) {
      if (!question.process) continue;
      const group = groups.get(question.process) ?? { done: 0, total: 0 };
      group.total += 1;
      if (answeredValid.has(question.id)) group.done += 1;
      groups.set(question.process, group);
    }
    let best = { current: 0, target: 0 };
    for (const group of groups.values()) {
      const ratio = group.total > 0 ? group.done / group.total : 0;
      const bestRatio = best.target > 0 ? best.current / best.target : 0;
      if (ratio > bestRatio || (ratio === bestRatio && group.done > best.current)) {
        best = { current: group.done, target: group.total };
      }
    }
    return best;
  })();

  return ACHIEVEMENTS.map((definition) => {
    const rule = definition.rule;
    switch (rule.kind) {
      case 'scope': {
        const { current, target } = scopeProgress(rule.nodeNames);
        return progress(definition.id, current, target);
      }
      case 'allQuestions':
        return progress(
          definition.id,
          validQuestions.filter((q) => answeredValid.has(q.id)).length,
          validQuestions.length,
        );
      case 'distinctCount':
        return progress(definition.id, Math.min(distinctAnswered, rule.target), rule.target);
      case 'dayStreak':
        return progress(definition.id, Math.min(bestStreak, rule.target), rule.target);
      case 'hourWindow': {
        const hit = attempts.some((a) => a.localHour >= rule.fromHour && a.localHour < rule.toHour);
        return progress(definition.id, hit ? 1 : 0, 1);
      }
      case 'weekend':
        return progress(definition.id, weekendBest, 2);
      case 'noGuessStreak':
        return progress(definition.id, Math.min(bestNoGuess, rule.target), rule.target);
      case 'accuracyBlock':
        return progress(
          definition.id,
          Math.min(bestBlockCorrect(rule.size), Math.ceil(rule.size * rule.rate)),
          Math.ceil(rule.size * rule.rate),
        );
      case 'reviews':
        return progress(definition.id, Math.min(reviewCount, rule.target), rule.target);
      case 'pendingZero':
        return progress(
          definition.id,
          attempts.length > 0 && facts.pendingReviews === 0 ? 1 : 0,
          1,
        );
      case 'comeback':
        return progress(definition.id, Math.min(comeback.size, rule.target), rule.target);
      case 'explorer':
        return progress(definition.id, Math.min(explorerBest, rule.target), rule.target);
      case 'process':
        return progress(definition.id, processBest.current, processBest.target);
      case 'future':
        return { id: definition.id, current: 0, target: 0, unlocked: false };
    }
  });
}
