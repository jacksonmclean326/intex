-- Adds the newsletter opt-in choice to saved donations.
ALTER TABLE "donation" ADD COLUMN "newsletter_opt_in" boolean DEFAULT false NOT NULL;