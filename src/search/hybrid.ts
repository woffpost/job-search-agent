// TODO (you): hybrid search over the `jobs` table.
//
// 1. Vector: ORDER BY embedding <=> $queryEmbedding LIMIT k
// 2. Full-text: WHERE fts @@ websearch_to_tsquery('simple', $q), ORDER BY ts_rank(...)
// 3. Merge both lists with Reciprocal Rank Fusion: score = Σ 1 / (60 + rank)
// 4. (later) Rerank the top 20 with an LLM or a reranker model and measure whether it helps (evals/).

export type SearchParams = { query: string; city?: string; limit?: number };
export type SearchHit = { source: string; sourceId: string; title: string; url: string; score: number };

export async function hybridSearch(_params: SearchParams): Promise<SearchHit[]> {
  throw new Error("hybridSearch: not implemented yet");
}
