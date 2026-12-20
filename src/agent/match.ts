import { generateText, Output, stepCountIs, tool } from "ai";
import { z } from "zod";
import { agentModel } from "../models.ts";
import { hybridSearch, type SearchHit } from "../search/hybrid.ts";
import { CandidateProfileSchema, type CandidateProfile } from "../types.ts";

const MAX_STEPS = 6; // hard cap on model calls: the agent cannot loop forever or burn budget

/** Step 1: free text (tags or a resume, any language) → structured profile. One call, no tools. */
export async function profileFrom(text: string): Promise<CandidateProfile> {
  const { output } = await generateText({
    model: agentModel,
    system:
      "Turn what a job seeker wrote into the schema. Use only what they said; null or empty when not stated. " +
      "Jobs are in Moldova; postings are in Russian and Romanian.",
    prompt: text,
    output: Output.object({ schema: CandidateProfileSchema }),
  });
  return output;
}

const MatchesSchema = z.object({
  matches: z
    .array(
      z.object({
        sourceId: z.string().describe("sourceId of a job returned by search_jobs. Never invent one."),
        reason: z.string().describe("One sentence: why this job fits this person, citing a concrete fact."),
        concerns: z.string().nullable().describe("What might not fit (salary, schedule, language), or null."),
      }),
    )
    .max(5),
});

export type Match = z.infer<typeof MatchesSchema>["matches"][number] & { job: SearchHit };

/**
 * Step 2: agent loop. The model may search several times (other wording, other language, without the city)
 * and must finish with at most 5 matches that point at jobs it actually saw.
 */
export async function matchJobs(profile: CandidateProfile): Promise<{ matches: Match[]; steps: number }> {
  const seen = new Map<string, SearchHit>();

  const result = await generateText({
    model: agentModel,
    stopWhen: stepCountIs(MAX_STEPS),
    system:
      "You find jobs for one person. Call search_jobs with short queries in Russian or Romanian. " +
      "If results are weak, search again with other words or without the city. " +
      "Then pick at most 5 jobs that fit the profile. Respect hard limits: city (unless open to abroad) and minimum salary when a salary is stated.",
    prompt: `Candidate profile:\n${JSON.stringify(profile, null, 2)}`,
    tools: {
      search_jobs: tool({
        description: "Hybrid search over current job postings in Moldova.",
        inputSchema: z.object({
          query: z.string(),
          city: z.string().optional().describe("Exact city filter, e.g. 'Chișinău'. Omit to search everywhere."),
        }),
        execute: async ({ query, city }) => {
          const hits = await hybridSearch({ query, city, limit: 8, abroad: profile.openToAbroad ? undefined : false });
          for (const h of hits) seen.set(h.sourceId, h);
          return hits.map(({ url: _url, score: _score, ...rest }) => rest);
        },
      }),
    },
    output: Output.object({ schema: MatchesSchema }),
  });

  // Guardrail: drop any match the model did not actually retrieve (hallucinated ids).
  const matches = result.output.matches.flatMap((m) => {
    const job = seen.get(m.sourceId);
    return job ? [{ ...m, job }] : [];
  });
  return { matches, steps: result.steps.length };
}
