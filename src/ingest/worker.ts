import { pool } from "../db.ts";
import { extractVacancy } from "../extract/extract.ts";
import { EXTRACT_QUEUE, startQueue, type ExtractJob } from "./queue.ts";

const boss = await startQueue();

await boss.work<ExtractJob>(EXTRACT_QUEUE, async ([job]) => {
  if (!job) return;
  const { source, sourceId } = job.data;
  const { rows } = await pool.query("SELECT payload FROM raw_postings WHERE source = $1 AND source_id = $2", [source, sourceId]);
  if (!rows[0]) return; // posting was deleted meanwhile

  const vacancy = await extractVacancy(rows[0].payload);
  // TODO (you): build search_text from the vacancy, embed it, and upsert into `jobs`.
  void vacancy;
});

console.log(`[worker] listening on "${EXTRACT_QUEUE}"`);
process.on("SIGINT", async () => {
  await boss.stop();
  await pool.end();
  process.exit(0);
});
