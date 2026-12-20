import { readdir, readFile } from "node:fs/promises";
import { pool } from "../src/db.ts";

const dir = new URL("../db/migrations/", import.meta.url);
for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
  await pool.query(await readFile(new URL(file, dir), "utf8"));
  console.log(`applied ${file}`);
}
await pool.end();
