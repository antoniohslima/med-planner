import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const user = pgTable('user', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  timezone: text('timezone').notNull().default('America/Sao_Paulo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const session = pgTable(
  'session',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastUsedAt: timestamp('last_used_at'),
  },
  (table) => [index('session_user_id_idx').on(table.userId)],
);

export const passwordResetToken = pgTable(
  'password_reset_token',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('password_reset_token_user_id_idx').on(table.userId)],
);

export const preferences = pgTable('preferences', {
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => user.id),
  dailyGoal: integer('daily_goal').notNull().default(30),
  focusAreas: text('focus_areas').array(),
  journeyStage: text('journey_stage'),
  reminderEnabled: boolean('reminder_enabled').notNull().default(false),
  reminderTime: text('reminder_time'),
});

export const catalogVersion = pgTable('catalog_version', {
  number: serial('number').primaryKey(),
  publishedAt: timestamp('published_at'),
  fileHash: text('file_hash'),
});

export const catalogNode = pgTable(
  'catalog_node',
  {
    id: text('id').notNull(),
    parentId: text('parent_id'),
    name: text('name'),
    level: integer('level'),
    weight: integer('weight'),
    incidence: numeric('incidence'),
    archived: boolean('archived').notNull().default(false),
    catalogVersion: integer('catalog_version')
      .notNull()
      .references(() => catalogVersion.number),
  },
  (table) => [
    primaryKey({ columns: [table.id, table.catalogVersion] }),
    foreignKey({
      columns: [table.parentId, table.catalogVersion],
      foreignColumns: [table.id, table.catalogVersion],
      name: 'catalog_node_parent_fk',
    }),
  ],
);

export const activeSet = pgTable(
  'active_set',
  {
    userId: uuid('user_id').notNull(),
    subjectId: text('subject_id').notNull(),
    entryDay: date('entry_day'),
    active: boolean('active').notNull().default(true),
  },
  (table) => [primaryKey({ columns: [table.userId, table.subjectId] })],
);

export const reviewLog = pgTable(
  'review_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    subjectId: text('subject_id').notNull(),
    logicalDay: date('logical_day').notNull(),
    correctCount: integer('correct_count').notNull(),
    origin: text('origin').$type<'planned' | 'free'>().notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('review_log_user_id_idempotency_key_unique').on(
      table.userId,
      table.idempotencyKey,
    ),
    check(
      'review_log_correct_count_range',
      sql`${table.correctCount} between 0 and 5`,
    ),
  ],
);

export const subjectProgress = pgTable(
  'subject_progress',
  {
    userId: uuid('user_id').notNull(),
    subjectId: text('subject_id').notNull(),
    recentScores: integer('recent_scores').array(),
    lastReviewDay: date('last_review_day'),
    reviewCount: integer('review_count'),
    questionsAttempted: integer('questions_attempted').notNull().default(0),
    questionsCorrect: integer('questions_correct').notNull().default(0),
    nextReviewDay: date('next_review_day'),
  },
  (table) => [primaryKey({ columns: [table.userId, table.subjectId] })],
);

export const dayPlan = pgTable(
  'day_plan',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    logicalDay: date('logical_day').notNull(),
    engineVersion: text('engine_version'),
    snapshotVersion: integer('snapshot_version'),
    snapshotFactors: jsonb('snapshot_factors'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('day_plan_user_id_logical_day_unique').on(
      table.userId,
      table.logicalDay,
    ),
  ],
);

export const planItem = pgTable('plan_item', {
  id: uuid('id').primaryKey().defaultRandom(),
  planId: uuid('plan_id')
    .notNull()
    .references(() => dayPlan.id),
  subjectId: text('subject_id').notNull(),
  blocks: integer('blocks'),
  origin: text('origin'),
  factors: jsonb('factors'),
  status: text('status').$type<'pending' | 'done' | 'deferred' | 'discarded'>(),
});

export const dayLedger = pgTable(
  'day_ledger',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    logicalDay: date('logical_day').notNull(),
    outcome: text('outcome').$type<'kept' | 'frozen' | 'broken'>(),
    streakAfter: integer('streak_after'),
    goalMet: boolean('goal_met'),
  },
  (table) => [
    unique('day_ledger_user_id_logical_day_unique').on(
      table.userId,
      table.logicalDay,
    ),
  ],
);

export const streakState = pgTable(
  'streak_state',
  {
    userId: uuid('user_id').primaryKey(),
    currentStreak: integer('current_streak'),
    recordStreak: integer('record_streak'),
    totalGoalsMet: integer('total_goals_met'),
    freezeStock: integer('freeze_stock').notNull().default(0),
    lastClosedDay: date('last_closed_day'),
    lastGrantWeek: date('last_grant_week'),
  },
  (table) => [
    check('streak_state_freeze_stock_range', sql`${table.freezeStock} between 0 and 2`),
  ],
);

export const studyGoal = pgTable('study_goal', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => user.id),
  specialty: text('specialty'),
  institutions: jsonb('institutions').notNull().default([]),
  boards: text('boards').array(),
  examDate: date('exam_date'),
  configured: boolean('configured').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const customSubject = pgTable(
  'custom_subject',
  {
    id: text('id').primaryKey(), // format: "custom:{uuid}"
    userId: uuid('user_id').notNull().references(() => user.id),
    name: text('name').notNull(),
    parentId: text('parent_id').notNull(),
    weight: integer('weight').notNull(),
    incidence: numeric('incidence').notNull(),
    catalogVersion: integer('catalog_version')
      .notNull()
      .references(() => catalogVersion.number),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    check('custom_subject_weight_range', sql`${table.weight} between 1 and 5`),
    check('custom_subject_incidence_range', sql`${table.incidence} between 0 and 5`),
    foreignKey({
      columns: [table.parentId, table.catalogVersion],
      foreignColumns: [catalogNode.id, catalogNode.catalogVersion],
      name: 'custom_subject_parent_fk',
    }),
  ],
);

export interface QuestionCommentary {
  mainTheme: string | null;
  subtheme: string | null;
  specialty: string | null;
  correctExplanation: string;
  alternativeExplanations: (string | null)[];
  keyPoints: string | null;
  keyConcept: string | null;
  references: string | null;
  examUrl: string | null;
  answerKeyUrl: string | null;
  reviewStatus: string | null;
  updateNotes: string | null;
}

export const question = pgTable(
  'question',
  {
    id: text('id').primaryKey(),
    subjectId: text('subject_id').notNull(),
    statement: text('statement').notNull(),
    alternatives: jsonb('alternatives').$type<string[]>().notNull(),
    correctAlternative: integer('correct_alternative').notNull(),
    process: text('process'),
    institution: text('institution'),
    board: text('board'),
    year: integer('year'),
    examType: text('exam_type').$type<'R1' | 'R+'>().notNull().default('R1'),
    status: text('status')
      .$type<'valid' | 'annulled' | 'outdated' | 'problematic'>()
      .notNull()
      .default('valid'),
    comment: text('comment'),
    commentary: jsonb('commentary').$type<QuestionCommentary>(),
    acceptedAlternatives: jsonb('accepted_alternatives').$type<number[]>(),
    answerKey: text('answer_key').$type<'final' | 'preliminary'>().notNull().default('final'),
    source: text('source').$type<'example' | 'imported'>().notNull().default('imported'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('question_subject_id_idx').on(table.subjectId),
    index('question_status_idx').on(table.status),
    check(
      'question_correct_alternative_range',
      sql`${table.correctAlternative} between 0 and 4`,
    ),
    check('question_answer_key_values', sql`${table.answerKey} in ('final', 'preliminary')`),
  ],
);

export const questionSession = pgTable(
  'question_session',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    filters: jsonb('filters').notNull().default({}),
    name: text('name'),
    kind: text('kind').$type<'manual' | 'guided_day'>().notNull().default('manual'),
    logicalDay: date('logical_day'),
    dayPlanId: uuid('day_plan_id').references(() => dayPlan.id, {
      onDelete: 'set null',
    }),
    totalQuestions: integer('total_questions').notNull(),
    status: text('status')
      .$type<'in_progress' | 'paused' | 'finished'>()
      .notNull()
      .default('in_progress'),
    currentPosition: integer('current_position').notNull().default(0),
    elapsedSeconds: integer('elapsed_seconds').notNull().default(0),
    lastResumedAt: timestamp('last_resumed_at'),
    lastActivityAt: timestamp('last_activity_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    finishedAt: timestamp('finished_at'),
  },
  (table) => [
    index('question_session_user_id_idx').on(table.userId),
    uniqueIndex('question_session_guided_day_unique')
      .on(table.userId, table.logicalDay)
      .where(sql`${table.kind} = 'guided_day'`),
    check(
      'question_session_guided_day_fields',
      sql`(${table.kind} = 'manual') or (${table.kind} = 'guided_day' and ${table.logicalDay} is not null)`,
    ),
  ],
);

export const questionSessionItem = pgTable(
  'question_session_item',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => questionSession.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => question.id),
    position: integer('position').notNull(),
  },
  (table) => [
    unique('question_session_item_session_position_unique').on(table.sessionId, table.position),
    unique('question_session_item_session_question_unique').on(table.sessionId, table.questionId),
  ],
);

export const questionAttempt = pgTable(
  'question_attempt',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id').references(() => questionSession.id, {
      onDelete: 'cascade',
    }),
    questionId: text('question_id')
      .notNull()
      .references(() => question.id),
    subjectId: text('subject_id').notNull(),
    chosenAlternative: integer('chosen_alternative').notNull(),
    correct: boolean('correct').notNull(),
    metacognition: text('metacognition').$type<
      | 'wrong'
      | 'correct'
      | 'guessed'
      | 'confident_correct'
      | 'lucky_correct'
      | 'concept_error'
      | 'distraction_error'
    >(),
    logicalDay: date('logical_day').notNull(),
    nextReviewDay: date('next_review_day'),
    durationSeconds: integer('duration_seconds'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('question_attempt_session_question_unique').on(table.sessionId, table.questionId),
    index('question_attempt_user_id_idx').on(table.userId),
    index('question_attempt_subject_id_idx').on(table.subjectId),
    check(
      'question_attempt_chosen_alternative_range',
      sql`${table.chosenAlternative} between 0 and 4`,
    ),
  ],
);

export const achievementUnlock = pgTable(
  'achievement_unlock',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    achievementId: text('achievement_id').notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.achievementId] })],
);

export const achievementHighlight = pgTable(
  'achievement_highlight',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    achievementId: text('achievement_id').notNull(),
    position: integer('position').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.achievementId] }),
    unique('achievement_highlight_user_position_unique').on(table.userId, table.position),
    check(
      'achievement_highlight_position_range',
      sql`${table.position} between 0 and 7`,
    ),
  ],
);

export const userProfile = pgTable(
  'user_profile',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    displayName: text('display_name'),
    school: text('school'),
    privacy: text('privacy')
      .$type<'public' | 'friends' | 'private'>()
      .notNull()
      .default('friends'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    check(
      'user_profile_privacy_values',
      sql`${table.privacy} in ('public', 'friends', 'private')`,
    ),
  ],
);

export const friendship = pgTable(
  'friendship',
  {
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    addresseeId: uuid('addressee_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').$type<'pending' | 'accepted'>().notNull().default('pending'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    respondedAt: timestamp('responded_at'),
  },
  (table) => [
    primaryKey({ columns: [table.requesterId, table.addresseeId] }),
    index('friendship_addressee_idx').on(table.addresseeId),
    uniqueIndex('friendship_pair_unique').on(
      sql`least(${table.requesterId}, ${table.addresseeId})`,
      sql`greatest(${table.requesterId}, ${table.addresseeId})`,
    ),
    check('friendship_not_self', sql`${table.requesterId} <> ${table.addresseeId}`),
    check('friendship_status_values', sql`${table.status} in ('pending', 'accepted')`),
  ],
);

export const questionNote = pgTable(
  'question_note',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => question.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('question_note_user_question_idx').on(table.userId, table.questionId),
    index('question_note_user_updated_idx').on(table.userId, table.updatedAt),
  ],
);

export const questionHighlight = pgTable(
  'question_highlight',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => question.id, { onDelete: 'cascade' }),
    field: text('field').$type<'statement' | 'alternative'>().notNull(),
    alternativeIndex: integer('alternative_index'),
    startOffset: integer('start_offset').notNull(),
    endOffset: integer('end_offset').notNull(),
    color: text('color').$type<'yellow' | 'green' | 'pink' | 'blue'>().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('question_highlight_user_question_idx').on(table.userId, table.questionId),
    check(
      'question_highlight_offset_range',
      sql`${table.startOffset} >= 0 and ${table.endOffset} > ${table.startOffset}`,
    ),
    check(
      'question_highlight_alternative_index_range',
      sql`${table.alternativeIndex} is null or ${table.alternativeIndex} between 0 and 4`,
    ),
    check(
      'question_highlight_field_alternative',
      sql`(${table.field} = 'statement' and ${table.alternativeIndex} is null) or (${table.field} = 'alternative' and ${table.alternativeIndex} is not null)`,
    ),
  ],
);

export const abuseReport = pgTable(
  'abuse_report',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    category: text('category')
      .$type<'conta_compartilhada' | 'rateio' | 'conteudo_fora' | 'outro'>()
      .notNull(),
    description: text('description').notNull(),
    evidenceUrl: text('evidence_url'),
    status: text('status').$type<'open' | 'reviewing' | 'resolved'>().notNull().default('open'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('abuse_report_reporter_idx').on(table.reporterUserId),
    index('abuse_report_status_idx').on(table.status),
    check(
      'abuse_report_category_range',
      sql`${table.category} in ('conta_compartilhada', 'rateio', 'conteudo_fora', 'outro')`,
    ),
  ],
);
