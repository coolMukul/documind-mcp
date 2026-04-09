import { config } from "../config.js";

export interface Chunk {
  content: string;
  index: number;
}

/**
 * Split text into overlapping chunks of roughly `chunkSize` characters.
 * Tries to break at sentence boundaries to avoid mid-sentence splits.
 */
export function chunkText(text: string): Chunk[] {
  const { chunkSize, chunkOverlap } = config;
  const chunks: Chunk[] = [];

  // Normalize whitespace — collapse multiple newlines/spaces
  const cleaned = text.replace(/\s+/g, " ").trim();

  if (cleaned.length <= chunkSize) {
    return [{ content: cleaned, index: 0 }];
  }

  let start = 0;
  let index = 0;

  while (start < cleaned.length) {
    let end = Math.min(start + chunkSize, cleaned.length);

    // Try to break at a sentence boundary if we're not at the end
    if (end < cleaned.length) {
      const slice = cleaned.slice(start, end);
      const lastSentenceEnd = Math.max(
        slice.lastIndexOf(". "),
        slice.lastIndexOf("! "),
        slice.lastIndexOf("? "),
      );

      if (lastSentenceEnd > chunkSize * 0.3) {
        end = start + lastSentenceEnd + 2;
      }
    }

    chunks.push({ content: cleaned.slice(start, end).trim(), index });
    index++;

    // Ensure we always advance by at least (chunkSize - chunkOverlap)
    const step = Math.max(end - chunkOverlap, start + chunkSize - chunkOverlap);
    start = step;
  }

  return chunks;
}
