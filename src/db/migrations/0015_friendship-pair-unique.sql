DELETE FROM "friendship" AS f
USING "friendship" AS g
WHERE f."requester_id" = g."addressee_id"
  AND f."addressee_id" = g."requester_id"
  AND (
    (f."status" = 'pending' AND g."status" = 'accepted')
    OR (f."status" = g."status" AND (f."created_at", f."requester_id") > (g."created_at", g."requester_id"))
  );--> statement-breakpoint
CREATE UNIQUE INDEX "friendship_pair_unique" ON "friendship" USING btree (least("requester_id", "addressee_id"),greatest("requester_id", "addressee_id"));