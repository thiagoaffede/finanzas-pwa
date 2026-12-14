CREATE TABLE "study_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_code" text,
	"title" text NOT NULL,
	"kind" text DEFAULT 'teorico_practica' NOT NULL,
	"weekday" integer NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"place" text,
	"starts_on" date,
	"ends_on" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_subjects" (
	"code" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'pendiente' NOT NULL,
	"term" text,
	"grade" integer,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "study_classes_weekday_idx" ON "study_classes" USING btree ("weekday");