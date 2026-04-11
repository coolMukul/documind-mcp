# DocuMind — Intelligent Document & Code RAG MCP Server

> Turn your docs and code into a private, searchable knowledge base for any AI assistant.

## What is this?

An MCP server that turns any document collection or codebase into a searchable, queryable knowledge base — accessible from Claude Desktop, Claude Code, Cursor, or any MCP-compatible AI client.

## Problem it solves

AI assistants are powerful but lack context about YOUR specific documents and code. DocuMind bridges that gap by:
1. Ingesting PDFs, markdown files, and codebases into a local vector store
2. Exposing semantic search and Q&A tools via the MCP protocol
3. Letting any MCP client leverage your private knowledge base — with zero API cost

## Example Use Cases

- Point it at a repo + its docs, ask: "How does the authentication flow work? Show me the relevant code and documentation."
- Ingest company PDFs, ask: "What's our policy on remote work?" — via Claude Desktop
- Ingest a new codebase you're onboarding to, ask: "Where is the database connection configured and what ORM is used?"

## What You'll Learn

By building or exploring this project, you'll get hands-on experience with:

- **MCP Protocol** — How to build a server that any AI client can connect to
- **RAG Architecture** — The full pipeline: chunking, embedding, storing, retrieving
- **Vector Databases** — Using pgvector with PostgreSQL for similarity search
- **Local Embeddings** — Running ML models on your machine with zero API cost
- **AST Parsing** — Using tree-sitter to intelligently chunk code by structure (functions, classes), not arbitrary character limits
- **TypeScript** — Building production-quality developer tooling

## MCP Tools Exposed

| Tool | Description |
|------|-------------|
| `ingest_document` | Ingest a PDF or markdown file into the vector store |
| `ingest_codebase` | Ingest a local repository with AST-aware code chunking |
| `semantic_search` | Search across all ingested content by semantic similarity |
| `ask_question` | RAG-powered Q&A — retrieves relevant chunks and returns them to the LLM client |
| `list_sources` | List all ingested documents and repos with metadata |
| `get_summary` | Get a summary of any ingested source |

## MCP Resources Exposed

| Resource | Description |
|----------|-------------|
| `documind://sources` | All ingested sources with metadata |
| `documind://status` | Server health, vector store stats, embedding model info |

## Tech Stack

- **TypeScript** + Node.js
- **@modelcontextprotocol/sdk** — Official MCP TypeScript SDK
- **@xenova/transformers** — Local embeddings (all-MiniLM-L6-v2, runs on CPU)
- **pgvector** + PostgreSQL — Vector storage (on Ubuntu WSL)
- **pdf-parse** — PDF text extraction (free, local)
- **tree-sitter** — AST-aware code parsing for intelligent chunking

## Key Design Principles

1. **Zero API cost** — All embeddings run locally, no LLM calls in the server
2. **Works with any MCP client** — Not locked to Claude
3. **Local-first** — Your documents never leave your machine
4. **Smart chunking** — Code is chunked by AST nodes (functions, classes), not arbitrary character limits
