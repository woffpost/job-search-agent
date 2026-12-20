// npm run match -- "бариста, Кишинёв, без опыта, от 10000"
import { matchJobs, profileFrom } from "../src/agent/match.ts";
import { pool } from "../src/db.ts";

const text = process.argv.slice(2).join(" ");
if (!text) throw new Error('Usage: npm run match -- "what you are looking for, or a resume"');

const profile = await profileFrom(text);
console.log("Profile:", JSON.stringify(profile, null, 2));
const { matches, steps } = await matchJobs(profile);
console.log(`\n${matches.length} matches in ${steps} steps:\n`);
for (const m of matches) {
  const s = m.job.salary;
  console.log(`• ${m.job.title} · ${m.job.employer} · ${m.job.city ?? "?"} · ${s ? `${s.min ?? "?"}–${s.max ?? "?"} ${s.currency}` : "salary n/a"}`);
  console.log(`  ✓ ${m.reason}${m.concerns ? `\n  ⚠ ${m.concerns}` : ""}\n  ${m.job.url}`);
}
await pool.end();
