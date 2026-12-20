// npm run eval            → search eval (3 modes) + extraction eval on 30 postings
// npm run eval -- search  → search only (no LLM calls except query embeddings)
//
// Ground truth comes from the SOURCE, not from our own LLM: horecajob's occupationalCategory and baseSalary
// are filled by the employer when posting. So the eval grades extraction and search against independent labels.
import { readFile, writeFile } from "node:fs/promises";
import { pool } from "../src/db.ts";
import { extractVacancy } from "../src/extract/extract.ts";
import { hybridSearch, type SearchMode } from "../src/search/hybrid.ts";
import type { HorecajobPosting } from "../src/sources/horecajob.ts";

type Case = { query: string; city?: string; relevant: string[] };
const K = 5;
const only = process.argv[2];
const report: string[] = [`# Eval results`, ``, `Run: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`, ``];

async function sourceCategories(): Promise<Map<string, string>> {
  const { rows } = await pool.query<{ id: string; cat: string }>(
    "SELECT source_id AS id, payload->>'occupationalCategory' AS cat FROM raw_postings",
  );
  return new Map(rows.map((r) => [r.id, r.cat]));
}

async function searchEval() {
  const cases = JSON.parse(await readFile(new URL("search.cases.json", import.meta.url), "utf8")) as Case[];
  const truth = await sourceCategories();
  report.push(`## Search (${cases.length} queries, relevance = source category, k=${K})`, ``);
  report.push(`| Mode | Precision@${K} | MRR | Queries with 0 relevant in top ${K} |`, `|---|---|---|---|`);

  for (const mode of ["keyword", "vector", "hybrid"] as SearchMode[]) {
    let precision = 0, mrr = 0, misses = 0;
    for (const c of cases) {
      const hits = await hybridSearch({ query: c.query, city: c.city, limit: K, mode });
      const rel = hits.map((h) => c.relevant.includes(truth.get(h.sourceId) ?? ""));
      precision += rel.filter(Boolean).length / K;
      const first = rel.indexOf(true);
      mrr += first === -1 ? 0 : 1 / (first + 1);
      if (first === -1) misses++;
    }
    report.push(`| ${mode} | ${(precision / cases.length).toFixed(2)} | ${(mrr / cases.length).toFixed(2)} | ${misses} |`);
  }
  report.push(``);
}

type Gold = { sourceId: string; title: string; category: string[]; salary?: { min: number | null; max: number | null; period: string }[] };

/**
 * Extraction is graded against evals/extraction.gold.json: 30 postings checked by hand against their text.
 * The source's own labels are graded too, because employers fill them in and they are often wrong.
 */
async function extractionEval() {
  const gold = JSON.parse(await readFile(new URL("extraction.gold.json", import.meta.url), "utf8")) as Gold[];
  const { rows } = await pool.query<{ payload: HorecajobPosting }>(
    "SELECT payload FROM raw_postings WHERE source_id = ANY($1)",
    [gold.map((g) => g.sourceId)],
  );
  const raw = new Map(rows.map((r) => [r.payload.identifier.value, r.payload]));

  let modelCat = 0, sourceCat = 0, salaryCases = 0, modelSal = 0, sourceSal = 0, inTok = 0, outTok = 0;
  const misses: string[] = [];
  for (const g of gold) {
    const p = raw.get(g.sourceId);
    if (!p) continue;
    const { extracted, usage } = await extractVacancy(p);
    inTok += usage.inputTokens;
    outTok += usage.outputTokens;
    if (g.category.includes(extracted.category)) modelCat++;
    else misses.push(`category · ${g.title}: expected ${g.category.join("/")}, model ${extracted.category}`);
    if (g.category.includes(p.occupationalCategory ?? "")) sourceCat++;

    if (!g.salary) continue;
    salaryCases++;
    const same = (s: { min: number | null; max: number | null; period: string } | null) =>
      !!s && g.salary!.some((e) => e.min === s.min && e.max === s.max && e.period === s.period);
    const m = extracted.salary;
    if (same(m)) modelSal++;
    else misses.push(`salary · ${g.title}: expected ${g.salary.map((e) => `${e.min}–${e.max}/${e.period}`).join(" or ")}, model ${m ? `${m.min}–${m.max}/${m.period}` : "null"}`);
    const src = p.baseSalary?.value;
    if (same(src ? { min: src.minValue ?? null, max: src.maxValue ?? null, period: (src.unitText ?? "MONTH").toLowerCase() } : null)) sourceSal++;
  }

  const pct = (x: number, of: number) => `${Math.round((100 * x) / Math.max(of, 1))}% (${x}/${of})`;
  report.push(`## Extraction (${gold.length} postings, hand-checked labels in \`extraction.gold.json\`)`, ``);
  report.push(`| Field | Model | Source's own label |`, `|---|---|---|`);
  report.push(`| category | ${pct(modelCat, gold.length)} | ${pct(sourceCat, gold.length)} |`);
  report.push(`| salary with period (${salaryCases} postings that state pay in the text) | ${pct(modelSal, salaryCases)} | ${pct(sourceSal, salaryCases)} |`, ``);
  report.push(`Tokens per posting: ~${Math.round(inTok / gold.length)} in, ~${Math.round(outTok / gold.length)} out.`, ``);
  if (misses.length) report.push(`### Model misses`, ``, ...misses.map((w) => `- ${w}`), ``);
}

if (only !== "extraction") await searchEval();
if (only !== "search") await extractionEval();
await writeFile(new URL("results.md", import.meta.url), report.join("\n"));
console.log(report.join("\n"));
await pool.end();
