import { cosineDistance, sql, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { chunks, sources } from "../db/schema.js";
import { embed } from "../embeddings/index.js";

interface SearchResult {
  content: string;
  score: number;
  sourceName: string;
  sourceType: string;
  metadata: Record<string, unknown> | null;
}

/**
 * Semantic search across all ingested content.
 * Embeds the query, then finds nearest neighbors via pgvector cosine distance.
 */
export async function semanticSearch(
  query: string,
  limit: number = 5,
  sourceId?: string
): Promise<SearchResult[]> {
  // Step 1: Embed the query using the same model that embedded the chunks
  const queryEmbedding = await embed(query);

  // Step 2: Find nearest neighbors
  // cosineDistance returns 0 (identical) to 2 (opposite)
  // We convert to a 0-1 similarity score: 1 - (distance / 2)
  const distance = cosineDistance(chunks.embedding, queryEmbedding);

  let query_ = db
    .select({
      content: chunks.content,
      distance: sql<number>`${distance}`.as("distance"),
      sourceName: sources.name,
      sourceType: sources.type,
      metadata: chunks.metadata,
    })
    .from(chunks)
    .innerJoin(sources, eq(chunks.sourceId, sources.id))
    .$dynamic();

  if (sourceId) {
    query_ = query_.where(eq(chunks.sourceId, sourceId));
  }

  const results = await query_
    .orderBy(sql`${distance}`)
    .limit(limit);

  return results.map((r) => ({
    content: r.content,
    score: Number((1 - r.distance / 2).toFixed(4)), // convert distance to 0-1 similarity
    sourceName: r.sourceName,
    sourceType: r.sourceType,
    metadata: r.metadata as Record<string, unknown> | null,
  }));
}
