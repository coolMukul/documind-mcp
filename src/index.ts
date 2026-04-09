import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { semanticSearch } from "./tools/search.js";
import { listSources, getSourceSummary } from "./tools/sources.js";
import { ingestDocument } from "./ingestion/document.js";
import { ingestCodebase } from "./ingestion/codebase.js";

const server = new McpServer({
  name: "documind",
  version: "0.1.0",
});

// ═══════════════════════════════════════════════════════════════════════
// TOOLS
// ═══════════════════════════════════════════════════════════════════════

// ── semantic_search ────────────────────────────────────────────────────
server.tool(
  "semantic_search",
  "Search across all ingested documents and codebases by semantic similarity. Returns the most relevant chunks.",
  {
    query: z.string().describe("The search query — a question or topic to find relevant content for"),
    limit: z.number().min(1).max(20).default(5).describe("Number of results to return (default 5)"),
  },
  async ({ query, limit }) => {
    const results = await semanticSearch(query, limit);

    if (results.length === 0) {
      return { content: [{ type: "text", text: "No results found. Try ingesting some documents first." }] };
    }

    const formatted = results.map((r, i) => {
      const meta = r.metadata;
      const location = meta?.filePath
        ? `${meta.filePath}${meta.startLine ? `:${meta.startLine}-${meta.endLine}` : ""}`
        : r.sourceName;

      return [
        `### Result ${i + 1} (score: ${r.score})`,
        `**Source:** ${location} (${r.sourceType})`,
        "```",
        r.content,
        "```",
      ].join("\n");
    });

    return { content: [{ type: "text", text: formatted.join("\n\n") }] };
  }
);

// ── ingest_document ────────────────────────────────────────────────────
server.tool(
  "ingest_document",
  "Ingest a PDF, Markdown, or text file into the vector store for later search.",
  {
    filePath: z.string().describe("Absolute path to the file to ingest (.pdf, .md, .txt)"),
  },
  async ({ filePath }) => {
    const result = await ingestDocument(filePath);
    return { content: [{ type: "text", text: result }] };
  }
);

// ── ingest_codebase ────────────────────────────────────────────────────
server.tool(
  "ingest_codebase",
  "Ingest a local code repository into the vector store with AST-aware chunking.",
  {
    dirPath: z.string().describe("Absolute path to the repository root directory"),
  },
  async ({ dirPath }) => {
    const result = await ingestCodebase(dirPath);
    return { content: [{ type: "text", text: result }] };
  }
);

// ── list_sources ───────────────────────────────────────────────────────
server.tool(
  "list_sources",
  "List all ingested documents and codebases with their metadata and chunk counts.",
  {},
  async () => {
    const sourceList = await listSources();

    if (sourceList.length === 0) {
      return { content: [{ type: "text", text: "No sources ingested yet." }] };
    }

    const formatted = sourceList.map((s) => {
      const size = s.fileSize ? `${(s.fileSize / 1024).toFixed(0)} KB` : "N/A";
      return `- **${s.name}** (${s.type}) — ${s.chunkCount} chunks, ${size}, ingested ${s.createdAt.toISOString().split("T")[0]}`;
    });

    return {
      content: [{ type: "text", text: `## Ingested Sources (${sourceList.length})\n\n${formatted.join("\n")}` }],
    };
  }
);

// ── get_summary ────────────────────────────────────────────────────────
server.tool(
  "get_summary",
  "Get detailed information about a specific ingested source by its ID.",
  {
    sourceId: z.string().uuid().describe("The UUID of the source to get details for (from list_sources)"),
  },
  async ({ sourceId }) => {
    const summary = await getSourceSummary(sourceId);

    if (!summary) {
      return { content: [{ type: "text", text: `Source not found: ${sourceId}` }] };
    }

    const text = [
      `## ${summary.name}`,
      `- **Type:** ${summary.type}`,
      `- **Path:** ${summary.uri}`,
      `- **Chunks:** ${summary.chunkCount}`,
      `- **Total text:** ${(summary.totalChars / 1024).toFixed(1)} KB`,
      `- **File size:** ${summary.fileSize ? `${(summary.fileSize / 1024).toFixed(0)} KB` : "N/A"}`,
      `- **Ingested:** ${summary.createdAt.toISOString()}`,
    ].join("\n");

    return { content: [{ type: "text", text }] };
  }
);

// ── ask_question ───────────────────────────────────────────────────────
server.tool(
  "ask_question",
  "Ask a question about ingested documents/code. Retrieves relevant context and formats it for answering.",
  {
    question: z.string().describe("The question to answer based on ingested content"),
    limit: z.number().min(1).max(10).default(5).describe("Number of context chunks to retrieve (default 5)"),
  },
  async ({ question, limit }) => {
    const results = await semanticSearch(question, limit);

    if (results.length === 0) {
      return {
        content: [{ type: "text", text: "No relevant content found. Try ingesting some documents first." }],
      };
    }

    // Format as structured context for the LLM to answer from
    const context = results.map((r, i) => {
      const meta = r.metadata;
      const location = meta?.filePath
        ? `${meta.filePath}${meta.startLine ? `:${meta.startLine}-${meta.endLine}` : ""}`
        : r.sourceName;

      return `[Source ${i + 1}: ${location} (${r.sourceType}, score: ${r.score})]\n${r.content}`;
    }).join("\n\n---\n\n");

    const text = [
      `## Question: ${question}`,
      "",
      "## Retrieved Context",
      "",
      context,
      "",
      "---",
      "*Answer the question based on the context above. Cite sources by number when possible.*",
    ].join("\n");

    return { content: [{ type: "text", text }] };
  }
);

// ═══════════════════════════════════════════════════════════════════════
// RESOURCES
// ═══════════════════════════════════════════════════════════════════════

// ── documind://sources ─────────────────────────────────────────────────
// Static resource — lists all ingested sources (user can attach to conversation)
server.resource(
  "sources",
  "documind://sources",
  { description: "List of all ingested documents and codebases" },
  async () => {
    const sourceList = await listSources();
    const text = sourceList.length === 0
      ? "No sources ingested yet."
      : sourceList.map((s) =>
          `${s.name} (${s.type}) — ${s.chunkCount} chunks [id: ${s.id}]`
        ).join("\n");

    return { contents: [{ uri: "documind://sources", text, mimeType: "text/plain" }] };
  }
);

// ── documind://status ──────────────────────────────────────────────────
// Static resource — server health and stats
server.resource(
  "status",
  "documind://status",
  { description: "DocuMind server health, vector store stats, and config" },
  async () => {
    const sourceList = await listSources();
    const totalChunks = sourceList.reduce((sum, s) => sum + s.chunkCount, 0);

    const text = [
      "DocuMind MCP Server — Status",
      "============================",
      `Sources ingested: ${sourceList.length}`,
      `Total chunks: ${totalChunks}`,
      `Embedding model: ${process.env.EMBEDDING_MODEL || "Xenova/all-MiniLM-L6-v2"}`,
      `Embedding dimensions: 384`,
      `Vector index: HNSW (cosine)`,
      `Database: connected`,
    ].join("\n");

    return { contents: [{ uri: "documind://status", text, mimeType: "text/plain" }] };
  }
);

// ═══════════════════════════════════════════════════════════════════════
// START
// ═══════════════════════════════════════════════════════════════════════

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("DocuMind MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
