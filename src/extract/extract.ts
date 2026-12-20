import { generateText, Output } from "ai";
import { extractionModel, extractionProviderOptions } from "../models.ts";
import type { HorecajobPosting } from "../sources/horecajob.ts";
import { ExtractedFieldsSchema, type ExtractedFields, type Vacancy } from "../types.ts";

const INSTRUCTIONS = `You read one job posting from Moldova (Romanian or Russian) and fill in the schema.
Rules:
- Use only what the posting says. When a field is not stated, use null or an empty list. Never guess.
- Salary: copy numbers exactly. "от / de la 15000" means min 15000, max null. One exact amount ("15.000 lei/lună")
  means min and max both 15000. Monthly unless the text says per day / hour / shift ("за выход", "pe tură").
  If the text gives both a daily and a monthly figure, use the monthly one.
- "Peste hotare" / "за границей" or a foreign country means abroad.
- Write role, summary, requirements and benefits in English.`;

export type ExtractionResult = { vacancy: Vacancy; extracted: ExtractedFields; usage: { inputTokens: number; outputTokens: number } };

/** Raw posting → Vacancy. Source fields are copied by code; the rest is one structured-output model call. */
export async function extractVacancy(p: HorecajobPosting): Promise<ExtractionResult> {
  const city = p.jobLocation?.address?.addressLocality ?? null;
  const { output, usage } = await generateText({
    model: extractionModel,
    providerOptions: extractionProviderOptions,
    system: INSTRUCTIONS,
    prompt: [`Title: ${p.title}`, `Employer: ${p.hiringOrganization.name}`, `Location: ${city ?? "not stated"}`, "", p.description].join("\n"),
    output: Output.object({ schema: ExtractedFieldsSchema }),
  });

  return {
    vacancy: {
      source: "horecajob",
      sourceId: p.identifier.value,
      url: p.url,
      title: p.title,
      employer: p.hiringOrganization.name,
      city: city === "Peste hotare" ? null : city,
      postedAt: p.datePosted,
      validThrough: p.validThrough ?? null,
      ...output,
      // Salary read from the text wins: it keeps the period ("750 lei per shift"). The source's structured
      // salary is only a fallback, because evals showed it often stores per-shift or per-day pay as monthly.
      salary: output.salary ?? feedSalary(p),
    },
    extracted: output,
    usage: { inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0 },
  };
}

export function feedSalary(p: HorecajobPosting): ExtractedFields["salary"] {
  const s = p.baseSalary;
  if (!s || (s.value.minValue == null && s.value.maxValue == null)) return null;
  const period = ({ MONTH: "month", DAY: "day", HOUR: "hour" } as const)[s.value.unitText as "MONTH" | "DAY" | "HOUR"] ?? "month";
  const currency = (["MDL", "EUR", "USD", "RON"] as const).find((c) => c === s.currency) ?? "MDL";
  return { min: s.value.minValue ?? null, max: s.value.maxValue ?? null, currency, period };
}

/** The text that gets embedded and full-text indexed: original words (for keywords) + English fields (for meaning). */
export function searchText(v: Vacancy, description: string): string {
  return [
    v.title,
    v.role,
    v.category,
    v.employer,
    v.city ?? (v.abroad ? `abroad ${v.country ?? ""}` : ""),
    v.summary,
    v.requirements.join("; "),
    v.benefits.join("; "),
    description,
  ]
    .filter(Boolean)
    .join("\n");
}
