import { PgBoss } from "pg-boss";
import { databaseUrl } from "../db.ts";

/** One job per raw posting: extract it, embed it, store it. */
export const EXTRACT_QUEUE = "extract-posting";
export type ExtractJob = { source: string; sourceId: string };

export async function startQueue(): Promise<PgBoss> {
  const boss = new PgBoss(databaseUrl);
  boss.on("error", (err) => console.error("[queue]", err));
  await boss.start();
  await boss.createQueue(EXTRACT_QUEUE, { retryLimit: 3, retryBackoff: true });
  return boss;
}
