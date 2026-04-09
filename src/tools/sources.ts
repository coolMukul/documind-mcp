import { sql, eq, count } from "drizzle-orm";
import { db } from "../db/index.js";
import { sources, chunks } from "../db/schema.js";

interface SourceInfo {
  id: string;
  name: string;
  type: string;
  uri: string;
  fileSize: number | null;
  chunkCount: number;
  createdAt: Date;
}

/**
 * List all ingested sources with chunk counts.
 */
export async function listSources(): Promise<SourceInfo[]> {
  const results = await db
    .select({
      id: sources.id,
      name: sources.name,
      type: sources.type,
      uri: sources.uri,
      fileSize: sources.fileSize,
      chunkCount: count(chunks.id),
      createdAt: sources.createdAt,
    })
    .from(sources)
    .leftJoin(chunks, eq(sources.id, chunks.sourceId))
    .groupBy(sources.id)
    .orderBy(sources.createdAt);

  return results.map((r) => ({
    ...r,
    chunkCount: Number(r.chunkCount),
  }));
}

/**
 * Get detailed info about a specific source.
 */
export async function getSourceSummary(sourceId: string) {
  const [source] = await db
    .select({
      id: sources.id,
      name: sources.name,
      type: sources.type,
      uri: sources.uri,
      fileSize: sources.fileSize,
      createdAt: sources.createdAt,
    })
    .from(sources)
    .where(eq(sources.id, sourceId));

  if (!source) return null;

  const [stats] = await db
    .select({
      chunkCount: count(chunks.id),
      totalChars: sql<number>`COALESCE(SUM(LENGTH(content)), 0)`,
    })
    .from(chunks)
    .where(eq(chunks.sourceId, sourceId));

  return {
    ...source,
    chunkCount: Number(stats.chunkCount),
    totalChars: Number(stats.totalChars),
  };
}
