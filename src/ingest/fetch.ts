import { createHash } from "node:crypto";
import { pool } from "../db.ts";
import { fetchHorecajob } from "../sources/horecajob.ts";
import { EXTRACT_QUEUE, startQueue, type ExtractJob } from "./queue.ts";

/** Fetch every source, upsert raw postings, then queue what needs extraction. */
export async function fetchAll(): Promise<{ fetched: number; queued: number }> {
  const postings = await fetchHorecajob("ru");
  const changed = new Set<string>();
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
    if (rowCount) changed.add(sourceId);
  }

  // Also queue postings that were stored earlier but never made it into `jobs` (a crash, a stopped worker).
  const { rows } = await pool.query<{ id: string }>(
    `SELECT r.source_id AS id FROM raw_postings r
     LEFT JOIN jobs j USING (source, source_id)
     WHERE r.source = 'horecajob' AND j.source_id IS NULL`,
  );
  for (const r of rows) changed.add(r.id);

  const boss = await startQueue();
  try {
    for (const sourceId of changed) {
      const job: ExtractJob = { source: "horecajob", sourceId };
      await boss.send(EXTRACT_QUEUE, job, { singletonKey: `horecajob:${sourceId}` });
    }
  } finally {
    await boss.stop();
  }
  return { fetched: postings.length, queued: changed.size };
}
