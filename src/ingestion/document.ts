import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import pdfParse from "pdf-parse";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { sources, chunks } from "../db/schema.js";
import { embedBatch } from "../embeddings/index.js";
import { chunkText } from "../utils/chunker.js";

/**
 * Ingest a PDF or Markdown file:
 * 1. Read file and compute hash for duplicate detection
 * 2. Extract text from the file
 * 3. Chunk the text
 * 4. Embed all chunks in batches
 * 5. Store source + chunks in the database
 */
export async function ingestDocument(filePath: string): Promise<string> {
  const absolutePath = path.resolve(filePath);
  const ext = path.extname(absolutePath).toLowerCase();
  const fileName = path.basename(absolutePath);

  // Step 1: Read file, compute hash and size
  const buffer = await fs.readFile(absolutePath);
  const fileHash = crypto.createHash("sha256").update(buffer).digest("hex");
  const fileSize = buffer.length;

  // Check for duplicate
  const existing = await db
    .select({ id: sources.id, name: sources.name })
    .from(sources)
    .where(eq(sources.fileHash, fileHash))
    .limit(1);

  if (existing.length > 0) {
    return `Skipped "${fileName}": already ingested as "${existing[0].name}" (same hash).`;
  }

  // Step 2: Extract text
  let text: string;
  if (ext === ".pdf") {
    const parsed = await pdfParse(buffer);
    text = parsed.text;
  } else if (ext === ".md" || ext === ".txt") {
    text = buffer.toString("utf-8");
  } else {
    throw new Error(`Unsupported file type: ${ext}. Supported: .pdf, .md, .txt`);
  }

  // Step 3: Chunk the text
  const textChunks = chunkText(text);

  if (textChunks.length === 0) {
    throw new Error(`No text content found in ${fileName}`);
  }

  // Step 4: Create the source record
  const [source] = await db
    .insert(sources)
    .values({
      name: fileName,
      type: ext === ".pdf" ? "pdf" : "markdown",
      uri: absolutePath,
      fileHash,
      fileSize,
    })
    .returning();

  // Step 5: Embed and store in batches of 32
  const BATCH_SIZE = 32;
  for (let i = 0; i < textChunks.length; i += BATCH_SIZE) {
    const batch = textChunks.slice(i, i + BATCH_SIZE);
    const embeddings = await embedBatch(batch.map((c) => c.content));

    await db.insert(chunks).values(
      batch.map((chunk, j) => ({
        sourceId: source.id,
        content: chunk.content,
        embedding: embeddings[j],
        metadata: {
          chunkIndex: chunk.index,
          ...(ext === ".pdf" ? { pageNumber: undefined } : { section: undefined }),
        },
      }))
    );

    console.error(`  Processed ${Math.min(i + BATCH_SIZE, textChunks.length)}/${textChunks.length} chunks`);
  }

  return `Ingested "${fileName}": ${textChunks.length} chunks stored.`;
}
