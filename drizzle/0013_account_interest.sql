ALTER TYPE "public"."account_kind" ADD VALUE 'plazo_fijo';--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "annual_rate_bps" integer;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "start_date" date;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "term_days" integer;