-- Adds a log of newsletters sent by staff.
CREATE TABLE "newsletter_send" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"sent_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"sent_by" uuid
);
--> statement-breakpoint
CREATE INDEX "newsletter_send_sent_at_index" ON "newsletter_send" ("sent_at");--> statement-breakpoint
ALTER TABLE "newsletter_send" ADD CONSTRAINT "newsletter_send_sent_by_user_id_fkey" FOREIGN KEY ("sent_by") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;