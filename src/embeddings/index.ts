import { pipeline } from "@xenova/transformers";
import { config } from "../config.js";

// Singleton — load the model once, reuse across all calls
let extractor: any = null;

async function getExtractor() {
  if (!extractor) {
    console.error(`Loading embedding model: ${config.embeddingModel}...`);
    extractor = await pipeline("feature-extraction", config.embeddingModel);
    console.error("Embedding model loaded.");
  }
  return extractor;
}

/**
 * Generate an embedding for a single text string.
 * Returns a 384-dimensional float array.
 */
export async function embed(text: string): Promise<number[]> {
  const ext = await getExtractor();
  const output = await ext(text, { pooling: "mean", normalize: true });
  return Array.from(output.data as Float32Array);
}

/**
 * Generate embeddings for multiple texts.
 * Processes one at a time to keep memory stable.
 */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  const results: number[][] = [];
  for (const text of texts) {
    results.push(await embed(text));
  }
  return results;
}
