import "dotenv/config";

export const config = {
  // Embedding model — must output vectors matching the DB column dimensions
  embeddingModel: process.env.EMBEDDING_MODEL || "Xenova/all-MiniLM-L6-v2",
  embeddingDimensions: 384,

  // Chunking
  chunkSize: Number(process.env.CHUNK_SIZE) || 512,
  chunkOverlap: Number(process.env.CHUNK_OVERLAP) || 50,

  // Database
  databaseUrl: process.env.DATABASE_URL || "",
};
