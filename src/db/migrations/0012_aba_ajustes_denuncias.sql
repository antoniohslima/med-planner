CREATE TABLE "abuse_report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_user_id" uuid NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"evidence_url" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "abuse_report_category_range" CHECK ("abuse_report"."category" in ('conta_compartilhada', 'rateio', 'conteudo_fora', 'outro'))
);
--> statement-breakpoint
ALTER TABLE "abuse_report" ADD CONSTRAINT "abuse_report_reporter_user_id_user_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "abuse_report_reporter_idx" ON "abuse_report" USING btree ("reporter_user_id");--> statement-breakpoint
CREATE INDEX "abuse_report_status_idx" ON "abuse_report" USING btree ("status");