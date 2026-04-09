import { pgTable, uuid, text, timestamp, jsonb, index, varchar, integer, uniqueIndex } from "drizzle-orm/pg-core";
import { vector } from "drizzle-orm/pg-core";

// Every document or codebase you ingest becomes a "source"
export const sources = pgTable("documind_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 255 }).notNull(),          // "my-project" or "architecture.pdf"
  type: varchar("type", { length: 50 }).notNull(),            // "pdf" | "markdown" | "codebase"
  uri: text("uri").notNull(),                                  // file path or repo path
  fileHash: varchar("file_hash", { length: 64 }),             // SHA-256 hash for duplicate detection
  fileSize: integer("file_size"),                              // file size in bytes
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("documind_sources_file_hash_idx").on(table.fileHash),
]);

// Each source is split into chunks — these are what we search over
export const chunks = pgTable(
  "documind_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),  // delete chunks when source is deleted
    content: text("content").notNull(),                        // the actual text
    embedding: vector("embedding", { dimensions: 384 }),       // all-MiniLM-L6-v2 → 384 dimensions
    metadata: jsonb("metadata").$type<ChunkMetadata>(),        // flexible metadata per chunk type
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    // HNSW index for fast cosine similarity search
    // This is what makes vector search fast — without it, every query scans all rows
    index("documind_chunks_embedding_idx")
      .using("hnsw", table.embedding.op("vector_cosine_ops")),

    // B-tree index for filtering by source
    index("documind_chunks_source_id_idx").on(table.sourceId),
  ]
);

// Metadata varies by chunk type — PDF has page numbers, code has function names
type ChunkMetadata = {
  // Common
  chunkIndex?: number;

  // PDF / Markdown
  pageNumber?: number;
  section?: string;

  // Codebase
  filePath?: string;
  language?: string;
  nodeType?: string;      // "function" | "class" | "method" | etc.
  nodeName?: string;      // function/class name
  startLine?: number;
  endLine?: number;
};
