ALTER TABLE "question" ALTER COLUMN "institution" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "question" ADD COLUMN "process" text;--> statement-breakpoint
ALTER TABLE "question_session" ADD COLUMN "name" text;--> statement-breakpoint
UPDATE "question" SET "process" = "institution" WHERE "source" = 'imported' AND "process" IS NULL AND "institution" IS NOT NULL AND "institution" <> 'Exemplo Pulso';
