CREATE TABLE "home_list_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"product_id" uuid,
	"name" text NOT NULL,
	"qty" numeric(10, 2) DEFAULT '1' NOT NULL,
	"estimate_cents" bigint,
	"status" text DEFAULT 'pendiente' NOT NULL,
	"room" text,
	"priority" text,
	"link" text,
	"notes" text,
	"paid_cents" bigint,
	"store" text,
	"purchased_on" date,
	"transaction_id" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"month" text,
	"name" text NOT NULL,
	"budget_cents" bigint,
	"goal_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_owned" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"room" text,
	"acquired_on" date,
	"item_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"store" text NOT NULL,
	"date" date NOT NULL,
	"price_cents" bigint NOT NULL,
	"promo_cents" bigint,
	"promo_label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"area" text DEFAULT 'alimentos' NOT NULL,
	"usual_qty" numeric(10, 2) DEFAULT '1' NOT NULL,
	"monthly" boolean DEFAULT false NOT NULL,
	"ean" text,
	"coope_code" text,
	"vital_sku" text,
	"vital_pack_units" integer,
	"vital_by_pack" boolean DEFAULT false NOT NULL,
	"last_paid_cents" bigint,
	"notes" text,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_store_catalog" (
	"store" text NOT NULL,
	"ean" text NOT NULL,
	"name" text NOT NULL,
	"brand" text,
	"date" date NOT NULL,
	"price_cents" bigint NOT NULL,
	"promo_cents" bigint,
	"promo_label" text
);
--> statement-breakpoint
ALTER TABLE "home_list_items" ADD CONSTRAINT "home_list_items_list_id_home_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."home_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_list_items" ADD CONSTRAINT "home_list_items_product_id_home_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."home_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_list_items" ADD CONSTRAINT "home_list_items_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_lists" ADD CONSTRAINT "home_lists_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_owned" ADD CONSTRAINT "home_owned_item_id_home_list_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."home_list_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_prices" ADD CONSTRAINT "home_prices_product_id_home_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."home_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "home_list_items_list_idx" ON "home_list_items" USING btree ("list_id");--> statement-breakpoint
CREATE UNIQUE INDEX "home_lists_month_unique" ON "home_lists" USING btree ("kind","month");--> statement-breakpoint
CREATE UNIQUE INDEX "home_prices_unique" ON "home_prices" USING btree ("product_id","store","date");--> statement-breakpoint
CREATE INDEX "home_products_ean_idx" ON "home_products" USING btree ("ean");--> statement-breakpoint
CREATE UNIQUE INDEX "home_store_catalog_pk" ON "home_store_catalog" USING btree ("store","ean");