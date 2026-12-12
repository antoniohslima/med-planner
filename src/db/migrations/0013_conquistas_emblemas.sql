CREATE TABLE "achievement_highlight" (
	"user_id" uuid NOT NULL,
	"achievement_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "achievement_highlight_user_id_achievement_id_pk" PRIMARY KEY("user_id","achievement_id"),
	CONSTRAINT "achievement_highlight_user_position_unique" UNIQUE("user_id","position"),
	CONSTRAINT "achievement_highlight_position_range" CHECK ("achievement_highlight"."position" between 0 and 7)
);
--> statement-breakpoint
CREATE TABLE "achievement_unlock" (
	"user_id" uuid NOT NULL,
	"achievement_id" text NOT NULL,
	"unlocked_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "achievement_unlock_user_id_achievement_id_pk" PRIMARY KEY("user_id","achievement_id")
);
--> statement-breakpoint
ALTER TABLE "achievement_highlight" ADD CONSTRAINT "achievement_highlight_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement_unlock" ADD CONSTRAINT "achievement_unlock_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;