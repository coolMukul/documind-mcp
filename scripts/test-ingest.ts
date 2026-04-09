import { ingestDocument } from "../src/ingestion/document.js";

const files = process.argv.slice(2);

if (files.length === 0) {
  console.error("Usage: npx tsx scripts/test-ingest.ts <file1> [file2] ...");
  process.exit(1);
}

for (const file of files) {
  console.error(`\nIngesting: ${file}`);
  const result = await ingestDocument(file);
  console.error(result);
}

console.error("\nDone!");
