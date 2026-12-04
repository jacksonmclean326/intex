-- Updates field report reviewer references to point at user records.
ALTER TABLE "field_entry" RENAME CONSTRAINT "field_entry_reviewer_id_project_id_fkey" TO "field_entry_reviewer_id_user_id_fkey";--> statement-breakpoint
ALTER TABLE "field_entry" ALTER COLUMN "reviewer_id" DROP NOT NULL;--> statement-breakpoint
UPDATE "field_entry"
SET "reviewer_id" = NULL
WHERE "reviewer_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "user"
    WHERE "user"."id" = "field_entry"."reviewer_id"
  );--> statement-breakpoint
ALTER TABLE "field_entry" DROP CONSTRAINT "field_entry_reviewer_id_user_id_fkey";--> statement-breakpoint
ALTER TABLE "field_entry" ADD CONSTRAINT "field_entry_reviewer_id_user_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
