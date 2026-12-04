-- Sets up the first tables, permissions, and report types for the app.
-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations

CREATE TYPE "role" AS ENUM('admin', 'field_operator');--> statement-breakpoint
CREATE TYPE "permission" AS ENUM('manage_inquiries', 'approve_field_changes', 'make_field_changes');--> statement-breakpoint
CREATE TYPE "entry_type" AS ENUM('visit', 'people_served', 'business_metrics', 'story');--> statement-breakpoint
CREATE TYPE "giving_range" AS ENUM('one_time', 'monthly', 'yearly');--> statement-breakpoint
CREATE TYPE "inquiry_type" AS ENUM('donor', 'funder', 'university', 'business', 'volunter_or_mentor', 'other');--> statement-breakpoint
CREATE TYPE "pillar" AS ENUM('education', 'basic_human_needs', 'job_creation');--> statement-breakpoint
CREATE TYPE "review_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "status" AS ENUM('pending', 'contacted', 'spam-no-contact');--> statement-breakpoint
CREATE TYPE "support_type" AS ENUM('funding', 'student_projects', 'mentoring', 'expertise', 'in_kind', 'other');--> statement-breakpoint
CREATE TABLE "benefitted_employee" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"first_name" text,
	"last_name" text
);
--> statement-breakpoint
CREATE TABLE "field_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"project_id" uuid NOT NULL,
	"field_operator_id" uuid NOT NULL,
	"pillar" "pillar" NOT NULL,
	"entry_type" "entry_type" NOT NULL,
	"date_of_entry" timestamp(3),
	"location_id" uuid NOT NULL,
	"people_served" integer,
	"hours" integer,
	"monthly_revenue" integer,
	"note" text,
	"review_status" "review_status" DEFAULT 'pending'::"review_status" NOT NULL,
	"reviewer_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "field_entry_employee" (
	"employee_id" uuid,
	"field_entry_id" uuid,
	CONSTRAINT "field_entry_employee_pkey" PRIMARY KEY("field_entry_id","employee_id")
);
--> statement-breakpoint
CREATE TABLE "field_entry_photo" (
	"photo_file_key" uuid,
	"field_entry_id" uuid,
	CONSTRAINT "field_entry_photo_pkey" PRIMARY KEY("field_entry_id","photo_file_key")
);
--> statement-breakpoint
CREATE TABLE "inquiry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"type" "inquiry_type" NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"email" text NOT NULL,
	"organization" text,
	"role" text,
	"country" text NOT NULL,
	"state" text NOT NULL,
	"pillar" "pillar"[] DEFAULT '{}'::"pillar"[] NOT NULL,
	"type_of_support" "support_type"[] DEFAULT '{}'::"support_type"[] NOT NULL,
	"giving_range" "giving_range",
	"university" text,
	"program" text,
	"message" text NOT NULL,
	"newsletter_opt_in" boolean DEFAULT false NOT NULL,
	"consent_to_contact" boolean DEFAULT false NOT NULL,
	"status" "status" DEFAULT 'pending'::"status" NOT NULL,
	"note" text,
	"is_spam" boolean DEFAULT false NOT NULL,
	"source_page" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"name" text NOT NULL,
	"address" text NOT NULL,
	"latitude" text NOT NULL,
	"longitude" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "page" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"route" text NOT NULL,
	"text" text NOT NULL,
	"order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photo" (
	"file_key" uuid PRIMARY KEY,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"consent_given" boolean NOT NULL,
	"first_name" text,
	"last_name" text,
	"consent_given_date" timestamp(3),
	"guardian_first_name" text,
	"guardian_last_name" text,
	"alt_text" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"name" text NOT NULL,
	"pillar" "pillar" NOT NULL,
	"description" text NOT NULL,
	"location_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_employee" (
	"employee_id" uuid,
	"project_id" uuid,
	CONSTRAINT "project_employee_pkey" PRIMARY KEY("project_id","employee_id")
);
--> statement-breakpoint
CREATE TABLE "project_photo" (
	"photo_file_key" uuid,
	"project_id" uuid,
	CONSTRAINT "project_photo_pkey" PRIMARY KEY("project_id","photo_file_key")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"last_login" timestamp(3),
	"cognito_sub" text NOT NULL CONSTRAINT "user_cognito_sub_key" UNIQUE,
	"roles" "role"[] DEFAULT '{}'::"role"[] NOT NULL,
	"permissions" "permission"[] DEFAULT '{}'::"permission"[] NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"email" text CONSTRAINT "user_email_key" UNIQUE
);
--> statement-breakpoint
ALTER TABLE "field_entry_employee" ADD CONSTRAINT "field_entry_employee_employee_id_benefitted_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "benefitted_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry_employee" ADD CONSTRAINT "field_entry_employee_field_entry_id_field_entry_id_fkey" FOREIGN KEY ("field_entry_id") REFERENCES "field_entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry_photo" ADD CONSTRAINT "field_entry_photo_field_entry_id_field_entry_id_fkey" FOREIGN KEY ("field_entry_id") REFERENCES "field_entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry_photo" ADD CONSTRAINT "field_entry_photo_photo_file_key_photo_file_key_fkey" FOREIGN KEY ("photo_file_key") REFERENCES "photo"("file_key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry" ADD CONSTRAINT "field_entry_field_operator_id_user_id_fkey" FOREIGN KEY ("field_operator_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry" ADD CONSTRAINT "field_entry_location_id_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry" ADD CONSTRAINT "field_entry_project_id_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "field_entry" ADD CONSTRAINT "field_entry_reviewer_id_project_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "project"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "project_employee" ADD CONSTRAINT "project_employee_employee_id_benefitted_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "benefitted_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "project_employee" ADD CONSTRAINT "project_employee_project_id_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "project_photo" ADD CONSTRAINT "project_photo_photo_file_key_photo_file_key_fkey" FOREIGN KEY ("photo_file_key") REFERENCES "photo"("file_key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "project_photo" ADD CONSTRAINT "project_photo_project_id_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_location_id_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
