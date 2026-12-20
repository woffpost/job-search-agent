import { openai } from "@ai-sdk/openai";
import type { EmbeddingModel, LanguageModel } from "ai";

// One place to swap models. Through AI Gateway the ids are "provider/model" strings;
// with only OPENAI_API_KEY we call OpenAI directly.
const viaGateway = Boolean(process.env.AI_GATEWAY_API_KEY);

const EXTRACTION_MODEL = "gpt-5.4-mini";
const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1536; // must match db/migrations/001_jobs.sql

export const extractionModel: LanguageModel = viaGateway ? `openai/${EXTRACTION_MODEL}` : openai(EXTRACTION_MODEL);
export const agentModel: LanguageModel = extractionModel;
export const embeddingModel: EmbeddingModel = viaGateway ? `openai/${EMBEDDING_MODEL}` : openai.embedding(EMBEDDING_MODEL);

/** Lower reasoning effort: extraction is reading, not thinking. Cuts latency and cost. */
export const extractionProviderOptions = { openai: { reasoningEffort: "low" } };
