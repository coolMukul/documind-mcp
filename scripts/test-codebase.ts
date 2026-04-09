import { ingestCodebase } from "../src/ingestion/codebase.js";

const dir = process.argv[2] || ".";
console.error(`\nIngesting codebase: ${dir}`);
const result = await ingestCodebase(dir);
console.error(result);
