import fs from "fs/promises";
import path from "path";
import { glob } from "glob";
import ignore from "ignore";
import Parser from "web-tree-sitter";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { sources, chunks } from "../db/schema.js";
import { embedBatch } from "../embeddings/index.js";
import { chunkText } from "../utils/chunker.js";
import { config } from "../config.js";

// Map file extensions to tree-sitter grammar names
const LANGUAGE_MAP: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "typescript",
  ".js": "javascript",
  ".jsx": "javascript",
  ".py": "python",
  ".go": "go",
  ".rs": "rust",
  ".java": "java",
  ".c": "c",
  ".cpp": "cpp",
  ".cs": "c_sharp",
  ".rb": "ruby",
  ".kt": "kotlin",
  ".swift": "swift",
  ".dart": "dart",
  ".lua": "lua",
  ".php": "php",
  ".scala": "scala",
  ".sh": "bash",
  ".bash": "bash",
};

// AST node types that represent meaningful code units
const CHUNK_NODE_TYPES = new Set([
  // Functions
  "function_declaration",
  "function_definition",
  "method_definition",
  "arrow_function",
  "function_item",           // Rust
  // Classes / structs
  "class_declaration",
  "class_definition",
  "struct_item",             // Rust
  "interface_declaration",
  "type_alias_declaration",
  "enum_declaration",
  // Exports / top-level
  "export_statement",
  "impl_item",               // Rust
]);

// Singleton parser — initialized once
let parser: Parser | null = null;
const loadedLanguages = new Map<string, Parser.Language>();

async function getParser(): Promise<Parser> {
  if (!parser) {
    await Parser.init();
    parser = new Parser();
  }
  return parser;
}

async function getLanguage(langName: string): Promise<Parser.Language> {
  if (!loadedLanguages.has(langName)) {
    const wasmPath = path.join(
      process.cwd(),
      "node_modules",
      "tree-sitter-wasms",
      "out",
      `tree-sitter-${langName}.wasm`
    );
    const language = await Parser.Language.load(wasmPath);
    loadedLanguages.set(langName, language);
  }
  return loadedLanguages.get(langName)!;
}

interface CodeChunk {
  content: string;
  filePath: string;
  language: string;
  nodeType: string;
  nodeName: string;
  startLine: number;
  endLine: number;
}

/**
 * Extract meaningful code chunks from a file using tree-sitter AST parsing.
 * Falls back to text chunking if no meaningful AST nodes are found.
 */
function extractCodeChunks(
  tree: Parser.Tree,
  sourceCode: string,
  filePath: string,
  language: string
): CodeChunk[] {
  const codeChunks: CodeChunk[] = [];

  function walk(node: Parser.SyntaxNode) {
    if (CHUNK_NODE_TYPES.has(node.type)) {
      const content = sourceCode.slice(node.startIndex, node.endIndex);

      // Skip tiny nodes (one-liners, empty bodies)
      if (content.length < 30) {
        return;
      }

      // Try to find the name of the node
      const nameNode =
        node.childForFieldName("name") ||
        node.childForFieldName("property");
      const nodeName = nameNode?.text || "anonymous";

      codeChunks.push({
        content,
        filePath,
        language,
        nodeType: node.type,
        nodeName,
        startLine: node.startPosition.row + 1,
        endLine: node.endPosition.row + 1,
      });
      return; // Don't recurse into children — we captured the whole node
    }

    // Recurse into children to find nested chunks
    for (let i = 0; i < node.childCount; i++) {
      walk(node.child(i)!);
    }
  }

  walk(tree.rootNode);
  return codeChunks;
}

/**
 * Ingest a local codebase:
 * 1. Walk directory, respecting .gitignore
 * 2. Parse each code file with tree-sitter
 * 3. Extract AST-aware chunks (functions, classes)
 * 4. Embed and store in pgvector
 */
export async function ingestCodebase(dirPath: string): Promise<string> {
  const absolutePath = path.resolve(dirPath);
  const dirName = path.basename(absolutePath);

  // Delete previous ingestion of this codebase (if any) — codebases change often
  const existing = await db
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.uri, absolutePath))
    .limit(1);

  if (existing.length > 0) {
    await db.delete(sources).where(eq(sources.id, existing[0].id)); // cascade deletes chunks
    console.error(`Removed previous ingestion of "${dirName}"`);
  }

  // Load .gitignore rules if present
  const ig = ignore();
  ig.add([
    "node_modules", ".git", "dist", "build", ".next", "__pycache__",
    "*.lock", "*-lock.yaml", "*-lock.json",    // lock files
    "*.min.js", "*.min.css", "*.map",          // minified / sourcemaps
    "*.png", "*.jpg", "*.gif", "*.ico", "*.svg", "*.woff*", "*.ttf",  // binary assets
  ]);
  try {
    const gitignoreContent = await fs.readFile(path.join(absolutePath, ".gitignore"), "utf-8");
    ig.add(gitignoreContent);
  } catch {
    // No .gitignore — that's fine
  }

  // Find all files
  const allFiles = await glob("**/*", {
    cwd: absolutePath,
    nodir: true,
    dot: false,
  });

  const filteredFiles = allFiles.filter((f) => !ig.ignores(f));
  console.error(`Found ${filteredFiles.length} files in "${dirName}"`);

  // Create the source record
  const [source] = await db
    .insert(sources)
    .values({
      name: dirName,
      type: "codebase",
      uri: absolutePath,
    })
    .returning();

  const p = await getParser();
  let totalChunks = 0;

  for (const relPath of filteredFiles) {
    const fullPath = path.join(absolutePath, relPath);
    const ext = path.extname(relPath).toLowerCase();
    const langName = LANGUAGE_MAP[ext];

    let fileContent: string;
    try {
      fileContent = await fs.readFile(fullPath, "utf-8");
    } catch {
      continue; // Skip binary files or unreadable files
    }

    // Skip empty or very small files
    if (fileContent.length < 30) continue;

    let chunkData: { content: string; metadata: Record<string, unknown> }[];

    if (langName) {
      // AST-aware chunking
      const language = await getLanguage(langName);
      p.setLanguage(language);
      const tree = p.parse(fileContent);

      const codeChunks = extractCodeChunks(tree, fileContent, relPath, langName);

      if (codeChunks.length > 0) {
        // Use AST chunks
        chunkData = codeChunks.map((c) => ({
          content: c.content,
          metadata: {
            filePath: c.filePath,
            language: c.language,
            nodeType: c.nodeType,
            nodeName: c.nodeName,
            startLine: c.startLine,
            endLine: c.endLine,
          },
        }));
      } else {
        // File has code but no extractable nodes — fall back to text chunks
        chunkData = chunkText(fileContent).map((c) => ({
          content: c.content,
          metadata: { filePath: relPath, language: langName, chunkIndex: c.index },
        }));
      }
    } else {
      // Non-code file (README, config, etc.) — text chunking
      chunkData = chunkText(fileContent).map((c) => ({
        content: c.content,
        metadata: { filePath: relPath, chunkIndex: c.index },
      }));
    }

    // Embed and store in batches
    const BATCH_SIZE = 32;
    for (let i = 0; i < chunkData.length; i += BATCH_SIZE) {
      const batch = chunkData.slice(i, i + BATCH_SIZE);
      const embeddings = await embedBatch(batch.map((c) => c.content));

      await db.insert(chunks).values(
        batch.map((chunk, j) => ({
          sourceId: source.id,
          content: chunk.content,
          embedding: embeddings[j],
          metadata: chunk.metadata,
        }))
      );
    }

    totalChunks += chunkData.length;
    console.error(`  ${relPath}: ${chunkData.length} chunks`);
  }

  return `Ingested codebase "${dirName}": ${filteredFiles.length} files, ${totalChunks} chunks stored.`;
}
