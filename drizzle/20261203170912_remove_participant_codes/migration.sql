-- Removes the old participant code tables after consent records replaced them.
ALTER TABLE "field_entry_participant" DROP CONSTRAINT "field_entry_participant_code_fkey";--> statement-breakpoint
DROP TABLE "field_entry_participant";--> statement-breakpoint
DROP TABLE "field_participant";