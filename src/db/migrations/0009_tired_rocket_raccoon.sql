ALTER TABLE "question_session" ADD COLUMN "kind" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "logical_day" date;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "day_plan_id" uuid;--> statement-breakpoint
ALTER TABLE "question_session" ADD CONSTRAINT "question_session_day_plan_id_day_plan_id_fk" FOREIGN KEY ("day_plan_id") REFERENCES "public"."day_plan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "question_session_guided_day_unique" ON "question_session" USING btree ("user_id","logical_day") WHERE "question_session"."kind" = 'guided_day';--> statement-breakpoint
ALTER TABLE "question_session" ADD CONSTRAINT "question_session_guided_day_fields" CHECK (("question_session"."kind" = 'manual') or ("question_session"."kind" = 'guided_day' and "question_session"."logical_day" is not null));--> statement-breakpoint
UPDATE "question_attempt"
SET "metacognition" = CASE "metacognition"
  WHEN 'confident_correct' THEN 'correct'
  WHEN 'lucky_correct' THEN 'guessed'
  WHEN 'concept_error' THEN 'wrong'
  WHEN 'distraction_error' THEN 'wrong'
  ELSE "metacognition"
END
WHERE "metacognition" IN (
  'confident_correct',
  'lucky_correct',
  'concept_error',
  'distraction_error'
);
