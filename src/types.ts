import { z } from "zod";

// Two contracts the whole project rests on.
//
// A Vacancy has two halves:
// - SourceFields come straight from the source (url, employer, dates). Code copies them; no model involved.
// - ExtractedFields are read out of free text by an LLM. The same zod schema is the model's structured output,
//   so every field has a .describe(): that text is what the model sees.
//
// Rule for the extracted half: a model has no "I don't know" unless we give it one. Every field the posting
// may not mention is nullable, and the prompt says "null when not stated". Otherwise the model invents values.

// Same set as horecajob's occupationalCategory, so the source's own labels can grade our extraction (evals/).
export const CATEGORIES = [
  "COOK",
  "CHEF",
  "SOUS_CHEF",
  "WAITER",
  "HOST_HOSTESS",
  "BARISTA",
  "BARTENDER",
  "FOOD_PRODUCTION",
  "RESTAURANT_MANAGER",
  "HOTEL_STAFF",
  "CASHIER",
  "CLEANER",
  "DISHWASHER",
  "DELIVERY_COURIER",
  "OTHER",
] as const;

export const SalarySchema = z.object({
  min: z.number().nullable().describe("Lowest amount stated. For 'from 500' this is 500."),
  max: z.number().nullable().describe("Highest amount stated. For 'up to 20000' this is 20000."),
  currency: z.enum(["MDL", "EUR", "USD", "RON"]),
  period: z.enum(["month", "day", "hour", "shift"]).describe("What one amount pays for."),
});

export const ExtractedFieldsSchema = z.object({
  role: z.string().describe("The job in 1-4 plain English words, e.g. 'line cook', 'barista', 'delivery courier'."),
  category: z.enum(CATEGORIES).describe("Closest category. OTHER only when none fits."),
  summary: z.string().describe("One English sentence a job seeker would want to read first."),
  salary: SalarySchema.nullable().describe("Pay as stated in the text. null when the text gives no number."),
  schedule: z
    .array(z.enum(["full_time", "part_time", "shifts", "night", "weekends", "flexible"]))
    .describe("Every schedule the text mentions. Empty when none is stated."),
  experienceRequired: z
    .boolean()
    .nullable()
    .describe("true if experience is required, false if 'no experience' / 'we train', null if not stated."),
  languages: z.array(z.enum(["ro", "ru", "en", "other"])).describe("Languages the worker must speak. Empty when not stated."),
  requirements: z.array(z.string()).max(6).describe("Up to 6 short English requirements, as stated. No invented ones."),
  benefits: z.array(z.string()).max(6).describe("Up to 6 short English benefits: meals, transport, housing, tips..."),
  abroad: z.boolean().describe("true when the job is outside Moldova."),
  country: z.string().nullable().describe("Country of the job when abroad, in English. null for Moldova or not stated."),
});

export type ExtractedFields = z.infer<typeof ExtractedFieldsSchema>;

export const VacancySchema = z.object({
  source: z.string(),
  sourceId: z.string(),
  url: z.url(),
  title: z.string(),
  employer: z.string(),
  city: z.string().nullable(),
  postedAt: z.string(),
  validThrough: z.string().nullable(),
  ...ExtractedFieldsSchema.shape,
});

export type Vacancy = z.infer<typeof VacancySchema>;

/** What we know about the person searching. Filled from free text (tags or a resume) by an LLM. */
export const CandidateProfileSchema = z.object({
  roles: z.array(z.string()).min(1).describe("Jobs the person wants, in plain English, most wanted first."),
  categories: z.array(z.enum(CATEGORIES)).describe("Categories matching those roles."),
  city: z.string().nullable().describe("Where they want to work, as written (e.g. 'Chișinău'). null if not stated."),
  openToAbroad: z.boolean().describe("true only if they say they would work abroad."),
  minMonthlySalaryMDL: z.number().nullable().describe("Lowest acceptable pay per month in MDL. null if not stated."),
  experienceYears: z.number().nullable().describe("Years of relevant experience. 0 for none. null if not stated."),
  languages: z.array(z.enum(["ro", "ru", "en", "other"])).describe("Languages they speak."),
  schedule: z
    .array(z.enum(["full_time", "part_time", "shifts", "night", "weekends", "flexible"]))
    .describe("Schedules they want. Empty when they don't say."),
  searchQuery: z.string().describe("A short search query in the language of the job postings (Russian or Romanian)."),
});

export type CandidateProfile = z.infer<typeof CandidateProfileSchema>;
