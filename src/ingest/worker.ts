import { pool } from "../db.ts";
import { embedTexts, toPgVector } from "../embed.ts";
import { extractVacancy, searchText } from "../extract/extract.ts";
import type { HorecajobPosting } from "../sources/horecajob.ts";
import { EXTRACT_QUEUE, startQueue, type ExtractJob } from "./queue.ts";

/** One job = one posting: extract with the LLM, embed, upsert. Retries come from the queue policy. */
async function processPosting({ source, sourceId }: ExtractJob): Promise<void> {
  const { rows } = await pool.query<{ payload: HorecajobPosting }>(
    "SELECT payload FROM raw_postings WHERE source = $1 AND source_id = $2",
    [source, sourceId],
  );
  const raw = rows[0]?.payload;
  if (!raw) return; // deleted meanwhile

  const { vacancy } = await extractVacancy(raw);
  const text = searchText(vacancy, raw.description);
  const [embedding] = await embedTexts([text]);

  await pool.query(
    `INSERT INTO jobs (source, source_id, data, search_text, embedding)
     VALUES ($1, $2, $3, $4, $5::vector)
     ON CONFLICT (source, source_id) DO UPDATE
       SET data = EXCLUDED.data, search_text = EXCLUDED.search_text,
           embedding = EXCLUDED.embedding, extracted_at = now()`,
    [source, sourceId, vacancy, text, toPgVector(embedding!)],
  );
}

const boss = await startQueue();
await boss.work<ExtractJob>(EXTRACT_QUEUE, { localConcurrency: 8 }, async ([job]) => {
  if (job) await processPosting(job.data);
});
console.log(`[worker] processing "${EXTRACT_QUEUE}" with 8 parallel jobs`);

const shutdown = async () => {
  await boss.stop();
  await pool.end();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
