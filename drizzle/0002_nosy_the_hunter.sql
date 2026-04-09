ALTER TABLE "documind_sources" ADD COLUMN "file_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "documind_sources" ADD COLUMN "file_size" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "documind_sources_file_hash_idx" ON "documind_sources" USING btree ("file_hash");