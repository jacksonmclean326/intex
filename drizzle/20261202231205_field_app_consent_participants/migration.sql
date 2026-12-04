-- Adds consent records and participant details for field reports.
CREATE TYPE "field_consent_scope" AS ENUM('report', 'story', 'photo');--> statement-breakpoint
CREATE TABLE "field_consent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"field_entry_id" uuid NOT NULL,
	"scope" "field_consent_scope" NOT NULL,
	"photo_file_key" uuid,
	"subject_name" text NOT NULL,
	"is_minor" boolean NOT NULL,
	"guardian_name" text,
	"consented_on" date NOT NULL,
	"withdrawal_email" text,
	"withdrawn_at" timestamp(3) with time zone,
	CONSTRAINT "field_consent_photo_scope" CHECK (("scope" = 'photo') = ("photo_file_key" IS NOT NULL)),
	CONSTRAINT "field_consent_subject_name" CHECK (btrim("subject_name") <> ''),
	CONSTRAINT "field_consent_guardian_name" CHECK ((NOT "is_minor" OR "guardian_name" IS NOT NULL)
          AND ("guardian_name" IS NULL OR btrim("guardian_name") <> ''))
);
--> statement-breakpoint
CREATE TABLE "field_consent_withdrawal" (
	"consent_id" uuid PRIMARY KEY,
	"token_hash" text NOT NULL UNIQUE,
	"expires_at" timestamp(3) with time zone NOT NULL,
	"consumed_at" timestamp(3) with time zone,
	CONSTRAINT "field_consent_withdrawal_token_hash" CHECK ("token_hash" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "field_consent_withdrawal_consumed_before_expiry" CHECK ("consumed_at" <= "expires_at")
);
--> statement-breakpoint
CREATE TABLE "field_entry_participant" (
	"field_entry_id" uuid,
	"participant_code" text,
	CONSTRAINT "field_entry_participant_pkey" PRIMARY KEY("field_entry_id","participant_code"),
	CONSTRAINT "field_entry_participant_code_nonblank" CHECK ("participant_code" = btrim("participant_code") AND "participant_code" <> '')
);
--> statement-breakpoint
CREATE TABLE "field_participant" (
	"code" text PRIMARY KEY,
	"display_name" text,
	"username" text,
	"email" text,
	CONSTRAINT "field_participant_code_nonblank" CHECK ("code" = btrim("code") AND "code" <> '')
);
--> statement-breakpoint
ALTER TABLE "field_entry" ADD COLUMN "worked_minutes" integer;--> statement-breakpoint
ALTER TABLE "field_entry" ADD COLUMN "replaces_entry_id" uuid;--> statement-breakpoint
CREATE INDEX "field_consent_field_entry_id_scope_photo_file_key_index" ON "field_consent" ("field_entry_id","scope","photo_file_key");--> statement-breakpoint
CREATE INDEX "field_consent_withdrawal_email_index" ON "field_consent" (lower("withdrawal_email"));--> statement-breakpoint
CREATE UNIQUE INDEX "field_entry_one_pending_correction" ON "field_entry" ("replaces_entry_id") WHERE "review_status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "field_participant_username_unique" ON "field_participant" (lower("username"));--> statement-breakpoint
CREATE INDEX "field_participant_email_index" ON "field_participant" (lower("email"));--> statement-breakpoint
ALTER TABLE "field_consent" ADD CONSTRAINT "field_consent_field_entry_id_field_entry_id_fkey" FOREIGN KEY ("field_entry_id") REFERENCES "field_entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_consent" ADD CONSTRAINT "field_consent_entry_photo_fkey" FOREIGN KEY ("field_entry_id","photo_file_key") REFERENCES "field_entry_photo"("field_entry_id","photo_file_key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_consent_withdrawal" ADD CONSTRAINT "field_consent_withdrawal_consent_id_field_consent_id_fkey" FOREIGN KEY ("consent_id") REFERENCES "field_consent"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry_participant" ADD CONSTRAINT "field_entry_participant_field_entry_id_field_entry_id_fkey" FOREIGN KEY ("field_entry_id") REFERENCES "field_entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry_participant" ADD CONSTRAINT "field_entry_participant_code_fkey" FOREIGN KEY ("participant_code") REFERENCES "field_participant"("code") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry" ADD CONSTRAINT "field_entry_replaces_entry_id_field_entry_id_fkey" FOREIGN KEY ("replaces_entry_id") REFERENCES "field_entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry" ADD CONSTRAINT "field_entry_replaces_different_entry" CHECK ("replaces_entry_id" <> "id");--> statement-breakpoint
ALTER TABLE "field_entry" ADD CONSTRAINT "field_entry_worked_quarter_hours" CHECK ("worked_minutes" >= 0 AND "worked_minutes" % 15 = 0);