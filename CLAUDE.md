# DocuMind MCP Server

## Project Overview

An MCP (Model Context Protocol) server that ingests documents (PDFs, markdown) and codebases, builds a local vector store, and exposes intelligent retrieval tools to any MCP-compatible client (Claude Desktop, Claude Code, Cursor, VS Code Copilot, etc.).

## Key Decisions

- **Language:** TypeScript (developer's primary language, production-quality output)
- **MCP SDK:** `@modelcontextprotocol/sdk` (official TypeScript SDK)
- **Embeddings:** `@xenova/transformers` with `all-MiniLM-L6-v2` (free, local, CPU-only, ~80MB)
- **Vector Store:** pgvector on PostgreSQL (running on Ubuntu WSL)
- **PDF Parsing:** `pdf-parse` or `unpdf` (free, local, no API)
- **Code Parsing:** `tree-sitter` (AST-aware code chunking for better semantic understanding)
- **LLM:** None — the MCP client provides the LLM. Server only does retrieval. **Total API cost: $0**

## Architecture

MCP Server (stdio transport) exposing:
- **Tools:** ingest_document, ingest_codebase, semantic_search, ask_question, list_sources, get_summary
- **Resources:** documind://sources, documind://status

## Target Clients

- Claude Desktop (claude_desktop_config.json)
- Claude Code CLI / VS Code extension (.mcp.json)
- Any MCP-compatible client (Cursor, Windsurf, Continue.dev, etc.)

## Tech Stack

- TypeScript, Node.js
- @modelcontextprotocol/sdk
- @xenova/transformers (local embeddings)
- pgvector + PostgreSQL (via pg or drizzle-orm)
- pdf-parse (PDF text extraction)
- tree-sitter (code AST parsing)

## Development Environment

- Windows 11 with Ubuntu WSL
- PostgreSQL + pgvector running on WSL
- Node.js / pnpm
- i7-1265U, 32GB RAM (more than sufficient for local embeddings)

## Conventions

- Use pnpm as package manager
- Use strict TypeScript
- Use Zod for schema validation
- Structure: src/ with clear separation (server, tools, resources, ingestion, embeddings, db)
- Keep it simple — this is a weekend project, not an enterprise monorepo
