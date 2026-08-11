CREATE TABLE "active_set" (
	"user_id" uuid NOT NULL,
	"subject_id" text NOT NULL,
	"entry_day" date,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "active_set_user_id_subject_id_pk" PRIMARY KEY("user_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "catalog_node" (
	"id" text PRIMARY KEY NOT NULL,
	"parent_id" text,
	"name" text,
	"level" integer,
	"weight" integer,
	"incidence" numeric,
	"archived" boolean DEFAULT false NOT NULL,
	"catalog_version" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_version" (
	"number" serial PRIMARY KEY NOT NULL,
	"published_at" timestamp,
	"file_hash" text
);
--> statement-breakpoint
CREATE TABLE "day_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"logical_day" date NOT NULL,
	"outcome" text,
	"streak_after" integer,
	"goal_met" boolean,
	CONSTRAINT "day_ledger_user_id_logical_day_unique" UNIQUE("user_id","logical_day")
);
--> statement-breakpoint
CREATE TABLE "day_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"logical_day" date NOT NULL,
	"engine_version" text,
	"snapshot_version" integer,
	"snapshot_factors" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "day_plan_user_id_logical_day_unique" UNIQUE("user_id","logical_day")
);
--> statement-breakpoint
CREATE TABLE "plan_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"subject_id" text NOT NULL,
	"blocks" integer,
	"origin" text,
	"factors" jsonb,
	"status" text
);
--> statement-breakpoint
CREATE TABLE "preferences" (
	"user_id" uuid NOT NULL,
	"daily_goal" integer DEFAULT 30 NOT NULL,
	"focus_areas" text[],
	"journey_stage" text,
	CONSTRAINT "preferences_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "review_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"subject_id" text NOT NULL,
	"logical_day" date NOT NULL,
	"correct_count" integer NOT NULL,
	"origin" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "review_log_user_id_idempotency_key_unique" UNIQUE("user_id","idempotency_key"),
	CONSTRAINT "review_log_correct_count_range" CHECK ("review_log"."correct_count" between 0 and 5)
);
--> statement-breakpoint
CREATE TABLE "streak_state" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"current_streak" integer,
	"record_streak" integer,
	"total_goals_met" integer,
	"freeze_stock" integer DEFAULT 0 NOT NULL,
	"last_closed_day" date,
	"last_grant_week" date,
	CONSTRAINT "streak_state_freeze_stock_range" CHECK ("streak_state"."freeze_stock" between 0 and 2)
);
--> statement-breakpoint
CREATE TABLE "subject_progress" (
	"user_id" uuid NOT NULL,
	"subject_id" text NOT NULL,
	"recent_scores" integer[],
	"last_review_day" date,
	"review_count" integer,
	CONSTRAINT "subject_progress_user_id_subject_id_pk" PRIMARY KEY("user_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"timezone" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalog_node" ADD CONSTRAINT "catalog_node_parent_id_catalog_node_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."catalog_node"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_node" ADD CONSTRAINT "catalog_node_catalog_version_catalog_version_number_fk" FOREIGN KEY ("catalog_version") REFERENCES "public"."catalog_version"("number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_item" ADD CONSTRAINT "plan_item_plan_id_day_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."day_plan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preferences" ADD CONSTRAINT "preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;