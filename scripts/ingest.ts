import { pool } from "../src/db.ts";
import { fetchAll } from "../src/ingest/fetch.ts";

const { fetched, queued } = await fetchAll();
console.log(`fetched ${fetched}, queued ${queued} new or changed`);
await pool.end();
