-- Adds page editing permission and keeps page routes unique.
ALTER TYPE "permission" ADD VALUE 'edit_pages';--> statement-breakpoint
ALTER TABLE "page" ADD CONSTRAINT "page_order_route_unique" UNIQUE("order","route");