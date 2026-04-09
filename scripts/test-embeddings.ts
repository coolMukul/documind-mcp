import { embed, embedBatch } from "../src/embeddings/index.js";

async function main() {
  console.error("Testing single embed...");
  const v = await embed("From Mukul -- Hello world");
  console.error(`Dimensions: ${v.length}`);
  console.error(`First 5 values: ${v.slice(0, 5).map((n) => n.toFixed(4))}`);

  console.error("\nTesting batch embed...");
  const batch = await embedBatch(["From Mukul -- Hello world", "From Mukul -- Goodbye world"]);
  console.error(`Batch size: ${batch.length}`);
  console.error(`Each has ${batch[0].length} dimensions`);

  console.error("\nDone!");
}

main().catch(console.error);
