ALTER TABLE "question_attempt" ADD COLUMN "duration_seconds" integer;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "current_position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "elapsed_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "last_resumed_at" timestamp;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "last_activity_at" timestamp DEFAULT now() NOT NULL;