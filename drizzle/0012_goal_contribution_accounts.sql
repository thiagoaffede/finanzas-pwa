ALTER TABLE "goal_contributions" ADD COLUMN "from_account_id" uuid;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD COLUMN "from_amount_cents" bigint;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD COLUMN "to_account_id" uuid;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD COLUMN "destination" text;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_from_account_id_accounts_id_fk" FOREIGN KEY ("from_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_to_account_id_accounts_id_fk" FOREIGN KEY ("to_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;