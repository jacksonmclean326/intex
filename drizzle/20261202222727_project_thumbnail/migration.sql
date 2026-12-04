-- Adds and backfills a thumbnail photo for each project.
ALTER TABLE "project" ADD COLUMN "thumbnail_file_key" uuid;--> statement-breakpoint
UPDATE "project" AS project
SET "thumbnail_file_key" = (
  SELECT project_photo."photo_file_key"
  FROM "project_photo" AS project_photo
  INNER JOIN "photo" AS photo
    ON photo."file_key" = project_photo."photo_file_key"
  WHERE project_photo."project_id" = project."id"
  ORDER BY photo."created_at", project_photo."photo_file_key"
  LIMIT 1
);--> statement-breakpoint
ALTER TABLE "project" ALTER COLUMN "thumbnail_file_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_thumbnail_file_key_photo_file_key_fkey" FOREIGN KEY ("thumbnail_file_key") REFERENCES "photo"("file_key") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
DROP TABLE "project_photo";
