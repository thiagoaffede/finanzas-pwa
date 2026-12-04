ALTER TYPE "public"."document_kind" ADD VALUE 'ticket';--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "document_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;