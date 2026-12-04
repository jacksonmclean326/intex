-- Creates the donation table for completed Stripe payments.
CREATE TYPE "donation_frequency" AS ENUM('one_time', 'monthly');--> statement-breakpoint
CREATE TABLE "donation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"stripe_payment_id" text NOT NULL UNIQUE,
	"stripe_customer_id" text,
	"stripe_subscription_id" text,
	"frequency" "donation_frequency" NOT NULL,
	"amount_cents" integer NOT NULL,
	"currency" text NOT NULL,
	"donor_name" text,
	"donor_email" text,
	"paid_at" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "donation_amount_positive" CHECK ("amount_cents" > 0),
	CONSTRAINT "donation_monthly_subscription" CHECK (("frequency" = 'monthly') = ("stripe_subscription_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX "donation_paid_at_index" ON "donation" ("paid_at");