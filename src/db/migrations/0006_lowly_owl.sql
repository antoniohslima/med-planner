CREATE TABLE "question" (
	"id" text PRIMARY KEY NOT NULL,
	"subject_id" text NOT NULL,
	"statement" text NOT NULL,
	"alternatives" jsonb NOT NULL,
	"correct_alternative" integer NOT NULL,
	"institution" text NOT NULL,
	"board" text,
	"year" integer,
	"exam_type" text DEFAULT 'R1' NOT NULL,
	"status" text DEFAULT 'valid' NOT NULL,
	"comment" text,
	"source" text DEFAULT 'imported' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "question_correct_alternative_range" CHECK ("question"."correct_alternative" between 0 and 4)
);
--> statement-breakpoint
CREATE TABLE "question_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"session_id" uuid,
	"question_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"chosen_alternative" integer NOT NULL,
	"correct" boolean NOT NULL,
	"metacognition" text,
	"logical_day" date NOT NULL,
	"next_review_day" date,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "question_attempt_session_question_unique" UNIQUE("session_id","question_id"),
	CONSTRAINT "question_attempt_chosen_alternative_range" CHECK ("question_attempt"."chosen_alternative" between 0 and 4)
);
--> statement-breakpoint
CREATE TABLE "question_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"filters" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"total_questions" integer NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "question_session_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "question_session_item_session_position_unique" UNIQUE("session_id","position"),
	CONSTRAINT "question_session_item_session_question_unique" UNIQUE("session_id","question_id")
);
--> statement-breakpoint
ALTER TABLE "preferences" ADD COLUMN "reminder_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "preferences" ADD COLUMN "reminder_time" text;--> statement-breakpoint
ALTER TABLE "study_goal" ADD COLUMN "exam_date" date;--> statement-breakpoint
ALTER TABLE "subject_progress" ADD COLUMN "questions_attempted" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "subject_progress" ADD COLUMN "questions_correct" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "subject_progress" ADD COLUMN "next_review_day" date;--> statement-breakpoint
ALTER TABLE "question_attempt" ADD CONSTRAINT "question_attempt_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_attempt" ADD CONSTRAINT "question_attempt_session_id_question_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."question_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_attempt" ADD CONSTRAINT "question_attempt_question_id_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."question"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_session" ADD CONSTRAINT "question_session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_session_item" ADD CONSTRAINT "question_session_item_session_id_question_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."question_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_session_item" ADD CONSTRAINT "question_session_item_question_id_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."question"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "question_subject_id_idx" ON "question" USING btree ("subject_id");--> statement-breakpoint
CREATE INDEX "question_status_idx" ON "question" USING btree ("status");--> statement-breakpoint
CREATE INDEX "question_attempt_user_id_idx" ON "question_attempt" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "question_attempt_subject_id_idx" ON "question_attempt" USING btree ("subject_id");--> statement-breakpoint
CREATE INDEX "question_session_user_id_idx" ON "question_session" USING btree ("user_id");