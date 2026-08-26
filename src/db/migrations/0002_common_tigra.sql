DELETE FROM "active_set" WHERE "subject_id" LIKE 'custom:%';--> statement-breakpoint
TRUNCATE TABLE "custom_subject";--> statement-breakpoint
ALTER TABLE "custom_subject" ADD COLUMN "parent_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "custom_subject" ADD COLUMN "weight" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "custom_subject" ADD COLUMN "incidence" numeric NOT NULL;--> statement-breakpoint
ALTER TABLE "custom_subject" ADD COLUMN "catalog_version" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "custom_subject" ADD CONSTRAINT "custom_subject_parent_id_catalog_node_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."catalog_node"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_subject" ADD CONSTRAINT "custom_subject_catalog_version_catalog_version_number_fk" FOREIGN KEY ("catalog_version") REFERENCES "public"."catalog_version"("number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_subject" ADD CONSTRAINT "custom_subject_weight_range" CHECK ("custom_subject"."weight" between 1 and 5);--> statement-breakpoint
ALTER TABLE "custom_subject" ADD CONSTRAINT "custom_subject_incidence_range" CHECK ("custom_subject"."incidence" between 0 and 5);