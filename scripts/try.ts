// Sandbox: npm run try. Extract a few live postings and print the result.
import { extractVacancy } from "../src/extract/extract.ts";
import { fetchHorecajob } from "../src/sources/horecajob.ts";

const n = Number(process.argv[2] ?? 3);
const postings = await fetchHorecajob("ru");
for (const p of postings.slice(0, n)) {
  const t = Date.now();
  const { vacancy, usage } = await extractVacancy(p);
  console.log(`\n# ${p.title} (${Date.now() - t} ms, ${usage.inputTokens}→${usage.outputTokens} tokens)`);
  console.log(JSON.stringify(vacancy, null, 2));
}
