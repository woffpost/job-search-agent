// Sandbox: npm run try. Run each step here before wiring it into the pipeline.
import { fetchHorecajob } from "../src/sources/horecajob.ts";

const postings = await fetchHorecajob("ru");
console.log(`horecajob: ${postings.length} postings`);
for (const p of postings.slice(0, 10)) {
  const s = p.baseSalary?.value;
  console.log(`- ${p.title} · ${p.hiringOrganization.name} · ${p.jobLocation?.address?.addressLocality ?? "?"} · ${s?.minValue ?? "?"}–${s?.maxValue ?? "?"} ${p.baseSalary?.currency ?? ""}`);
}
