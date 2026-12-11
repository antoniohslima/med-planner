CREATE TABLE "question_highlight" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"field" text NOT NULL,
	"alternative_index" integer,
	"start_offset" integer NOT NULL,
	"end_offset" integer NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "question_highlight_offset_range" CHECK ("question_highlight"."start_offset" >= 0 and "question_highlight"."end_offset" > "question_highlight"."start_offset"),
	CONSTRAINT "question_highlight_alternative_index_range" CHECK ("question_highlight"."alternative_index" is null or "question_highlight"."alternative_index" between 0 and 4),
	CONSTRAINT "question_highlight_field_alternative" CHECK (("question_highlight"."field" = 'statement' and "question_highlight"."alternative_index" is null) or ("question_highlight"."field" = 'alternative' and "question_highlight"."alternative_index" is not null))
);
--> statement-breakpoint
CREATE TABLE "question_note" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "question_highlight" ADD CONSTRAINT "question_highlight_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_highlight" ADD CONSTRAINT "question_highlight_question_id_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."question"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_note" ADD CONSTRAINT "question_note_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_note" ADD CONSTRAINT "question_note_question_id_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."question"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "question_highlight_user_question_idx" ON "question_highlight" USING btree ("user_id","question_id");--> statement-breakpoint
CREATE INDEX "question_note_user_question_idx" ON "question_note" USING btree ("user_id","question_id");--> statement-breakpoint
CREATE INDEX "question_note_user_updated_idx" ON "question_note" USING btree ("user_id","updated_at");