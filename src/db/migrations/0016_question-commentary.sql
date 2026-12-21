ALTER TABLE "question" ADD COLUMN "commentary" jsonb;--> statement-breakpoint
ALTER TABLE "question" ADD COLUMN "accepted_alternatives" jsonb;--> statement-breakpoint
ALTER TABLE "question" ADD COLUMN "answer_key" text DEFAULT 'final' NOT NULL;--> statement-breakpoint
ALTER TABLE "question" ADD CONSTRAINT "question_answer_key_values" CHECK ("question"."answer_key" in ('final', 'preliminary'));