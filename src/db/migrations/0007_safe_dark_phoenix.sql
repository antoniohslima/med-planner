ALTER TABLE "question_attempt" ADD COLUMN "duration_seconds" integer;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "current_position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "elapsed_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "last_resumed_at" timestamp;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "last_activity_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
-- Backfill: sessions created before the clock existed have no running segment.
-- Park them as paused with their real last activity so they show up honestly in
-- "Questões em andamento" and the clock starts cleanly on the next resume.
UPDATE "question_session" AS s
SET
  "status" = 'paused',
  "last_activity_at" = COALESCE(
    (SELECT max(a."created_at") FROM "question_attempt" AS a WHERE a."session_id" = s."id"),
    s."created_at"
  )
WHERE s."status" = 'in_progress' AND s."last_resumed_at" IS NULL;
