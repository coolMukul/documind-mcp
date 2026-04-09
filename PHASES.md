# DocuMind MCP — Build Phases

## Phase 1: Project Setup + MCP Basics ✅
- **Concepts learned:** MCP primitives (tools, resources, prompts), JSON-RPC over stdin/stdout, why no console.log
- **Files:** `src/index.ts` (minimal server with ping tool)
- **Tested via:** Raw JSON-RPC pipe, MCP Inspector, Claude Code via .mcp.json

## Phase 2: Database Schema with pgvector ✅
- **Concepts learned:** pgvector extension, HNSW vs IVFFlat indexing, vector(384) column type
- **Files:** `src/db/schema.ts`, `src/db/index.ts`
- **Key decision:** HNSW index with cosine distance — best recall for our scale

## Phase 3: Embedding Pipeline (Local Model) ✅
- **Concepts learned:** @xenova/transformers pipeline, ONNX runtime, singleton model loading, 384-dim vectors
- **Files:** `src/embeddings/index.ts`, `src/config.ts`
- **Key decision:** Switched from @huggingface/transformers v3 (OOM issues) to @xenova/transformers v2

## Phase 4: Document Ingestion (PDF + Markdown) ✅
- **Concepts learned:** pdf-parse for text extraction, fixed-size chunking with sentence boundaries, SHA-256 dedup
- **Files:** `src/ingestion/document.ts`, `src/utils/chunker.ts`
- **Bug fixed:** Infinite loop in chunker when overlap > sentence boundary distance

## Phase 5: Code Ingestion (tree-sitter AST Chunking) ✅
- **Concepts learned:** tree-sitter WASM grammars, AST node extraction, .gitignore filtering
- **Files:** `src/ingestion/codebase.ts`
- **Key decision:** No dedup for codebases — always re-ingest fresh since code changes often

## Phase 6: MCP Server + First Tool (semantic_search) ✅
- **Concepts learned:** Zod schemas for tool params, pgvector cosine distance queries, tool result formatting
- **Files:** `src/tools/search.ts`, updated `src/index.ts`
- **Tested:** End-to-end search via Claude Code calling the MCP tool

## Phase 7: Remaining Tools + Resources ✅
- **Tools added:** `ask_question`, `list_sources`, `get_summary`
- **Resources added:** `documind://sources`, `documind://status`
- **Files:** `src/tools/sources.ts`, updated `src/index.ts`

## Phase 8: Polish + README ✅
- **README:** Updated with accurate params, setup instructions, project structure
- **Cleanup:** Removed debug scripts, updated PHASES.md
