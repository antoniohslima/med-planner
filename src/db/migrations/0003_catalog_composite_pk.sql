-- Fix catalog_node primary key to include catalog_version so multiple immutable
-- versions of the catalog can coexist (publish flow was broken with PK on id alone).
-- Also updates the self-referencing parent_id FK and custom_subject.parent_id FK
-- to carry catalog_version so children resolve to the correct version.

ALTER TABLE "custom_subject" DROP CONSTRAINT IF EXISTS "custom_subject_parent_id_catalog_node_id_fk";--> statement-breakpoint
ALTER TABLE "catalog_node" DROP CONSTRAINT IF EXISTS "catalog_node_parent_id_catalog_node_id_fk";--> statement-breakpoint

ALTER TABLE "catalog_node" DROP CONSTRAINT IF EXISTS "catalog_node_pkey";--> statement-breakpoint
ALTER TABLE "catalog_node" ADD CONSTRAINT "catalog_node_pkey" PRIMARY KEY ("id", "catalog_version");--> statement-breakpoint

ALTER TABLE "catalog_node" ADD CONSTRAINT "catalog_node_parent_fk"
  FOREIGN KEY ("parent_id", "catalog_version")
  REFERENCES "public"."catalog_node"("id", "catalog_version")
  ON DELETE NO ACTION ON UPDATE NO ACTION;--> statement-breakpoint

ALTER TABLE "custom_subject" ADD CONSTRAINT "custom_subject_parent_fk"
  FOREIGN KEY ("parent_id", "catalog_version")
  REFERENCES "public"."catalog_node"("id", "catalog_version")
  ON DELETE NO ACTION ON UPDATE NO ACTION;
