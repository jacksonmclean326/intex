-- Links donations to projects when a donor chooses a specific project.
ALTER TABLE "donation" ADD COLUMN "project_id" uuid;--> statement-breakpoint
CREATE INDEX "donation_project_id_index" ON "donation" ("project_id");--> statement-breakpoint
ALTER TABLE "donation" ADD CONSTRAINT "donation_project_id_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE SET NULL ON UPDATE CASCADE;