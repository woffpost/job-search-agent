import { PgBoss } from "pg-boss";
import { databaseUrl } from "../db.ts";

/** One job per raw posting: extract it, embed it, store it. */
export const EXTRACT_QUEUE = "extract-posting";
export type ExtractJob = { source: string; sourceId: string };

// "stately": at most one queued and one active job per singletonKey. Without a policy, pg-boss
// ignores singletonKey for queued jobs and running ingest twice doubles the LLM bill.
const POLICY = "stately";

export async function startQueue(): Promise<PgBoss> {
  const boss = new PgBoss(databaseUrl);
  boss.on("error", (err) => console.error("[queue]", err));
  await boss.start();
  const existing = await boss.getQueue(EXTRACT_QUEUE);
  if (existing && existing.policy !== POLICY) await boss.deleteQueue(EXTRACT_QUEUE); // policy can't be changed in place
  if (!existing || existing.policy !== POLICY) {
    await boss.createQueue(EXTRACT_QUEUE, { policy: POLICY, retryLimit: 3, retryBackoff: true });
  }
  return boss;
}
