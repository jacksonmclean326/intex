-- Adds a start date and sustainability update to business projects.
ALTER TABLE "project" ADD COLUMN "business_start_date" date;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "self_sustaining_progress" text;