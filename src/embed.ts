import { embed, embedMany } from "ai";
import { embeddingModel } from "./models.ts";

export async function embedTexts(values: string[]): Promise<number[][]> {
  const { embeddings } = await embedMany({ model: embeddingModel, values, maxParallelCalls: 2 });
  return embeddings;
}

export async function embedQuery(value: string): Promise<number[]> {
  const { embedding } = await embed({ model: embeddingModel, value });
  return embedding;
}

/** pgvector accepts a vector as the text '[0.1,0.2,...]'. */
export const toPgVector = (v: number[]) => `[${v.join(",")}]`;
