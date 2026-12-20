import { createHash } from "node:crypto";
import { pool } from "../db.ts";
import { fetchHorecajob } from "../sources/horecajob.ts";
import { EXTRACT_QUEUE, startQueue, type ExtractJob } from "./queue.ts";

/** Fetch every source, upsert raw postings, enqueue only new or changed ones. */
export async function fetchAll(): Promise<{ fetched: number; queued: number }> {
  const postings = await fetchHorecajob("ru");
  const boss = await startQueue();
  let queued = 0;
  try {
    for (const p of postings) {
      const sourceId = p.identifier.value;
      const hash = createHash("sha256").update(JSON.stringify(p)).digest("hex");
      const { rowCount } = await pool.query(
        `INSERT INTO raw_postings (source, source_id, payload, content_hash)
         VALUES ('horecajob', $1, $2, $3)
         ON CONFLICT (source, source_id) DO UPDATE
           SET payload = EXCLUDED.payload, content_hash = EXCLUDED.content_hash, fetched_at = now()
           WHERE raw_postings.content_hash <> EXCLUDED.content_hash`,
        [sourceId, p, hash],
      );
      if (rowCount) {
        const job: ExtractJob = { source: "horecajob", sourceId };
        // singletonKey makes enqueueing idempotent: the same posting is never queued twice at once.
        await boss.send(EXTRACT_QUEUE, job, { singletonKey: `horecajob:${sourceId}` });
        queued++;
      }
    }
  } finally {
    await boss.stop();
  }
  return { fetched: postings.length, queued };
}
