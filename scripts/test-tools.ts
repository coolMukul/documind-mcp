/**
 * End-to-end test harness for DocuMind MCP Server.
 * Spawns the server as a child process, connects as an MCP client, and exercises each tool.
 *
 * Usage: pnpm test:tools
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

async function main() {
  console.log("=== DocuMind MCP Server — Test Harness ===\n");

  const transport = new StdioClientTransport({
    command: "npx",
    args: ["tsx", "src/index.ts"],
    env: { ...process.env } as Record<string, string>,
  });

  const client = new Client({ name: "test-client", version: "0.1.0" });

  console.log("Connecting to server...");
  await client.connect(transport);
  console.log("Connected!\n");

  // 1. List tools
  console.log("--- Available Tools ---");
  const { tools } = await client.listTools();
  for (const tool of tools) {
    console.log(`  ${tool.name}: ${tool.description}`);
  }
  console.log();

  // 2. List resources
  console.log("--- Available Resources ---");
  const { resources } = await client.listResources();
  for (const resource of resources) {
    console.log(`  ${resource.uri}: ${resource.description ?? resource.name}`);
  }
  console.log();

  // 3. Read status resource
  console.log("--- Server Status ---");
  const statusResource = await client.readResource({ uri: "documind://status" });
  console.log(statusResource.contents[0]?.text);
  console.log();

  // 4. List sources
  console.log("--- List Sources ---");
  const listResult = await client.callTool({ name: "list_sources", arguments: {} });
  console.log((listResult.content as { type: string; text: string }[])[0]?.text);
  console.log();

  // 5. Semantic search
  console.log('--- Semantic Search: "vector store" ---');
  const searchResult = await client.callTool({
    name: "semantic_search",
    arguments: { query: "vector store", limit: 3 },
  });
  console.log((searchResult.content as { type: string; text: string }[])[0]?.text);
  console.log();

  // 6. Ask question
  console.log('--- Ask Question: "What embedding model does DocuMind use?" ---');
  const askResult = await client.callTool({
    name: "ask_question",
    arguments: { question: "What embedding model does DocuMind use?", limit: 3 },
  });
  console.log((askResult.content as { type: string; text: string }[])[0]?.text);
  console.log();

  console.log("=== All tests passed! ===");
  await client.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
