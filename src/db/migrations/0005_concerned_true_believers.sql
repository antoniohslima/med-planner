CREATE TABLE "study_goal" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"specialty" text,
	"institutions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"boards" text[],
	"configured" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "study_goal" ADD CONSTRAINT "study_goal_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;