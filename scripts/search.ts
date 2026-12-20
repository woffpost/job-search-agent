// npm run search -- "бариста" [--city Chișinău] [--mode hybrid|vector|keyword]
import { parseArgs } from "node:util";
import { pool } from "../src/db.ts";
import { hybridSearch, type SearchMode } from "../src/search/hybrid.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { city: { type: "string" }, mode: { type: "string" } } });
const hits = await hybridSearch({ query: positionals.join(" "), city: values.city, mode: values.mode as SearchMode | undefined });
for (const h of hits) console.log(`${h.score.toFixed(4)}  ${h.category.padEnd(18)} ${h.city ?? "-"} · ${h.title} · ${h.employer}`);
await pool.end();
