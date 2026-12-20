import { pool } from "../db.ts";
import { embedQuery, toPgVector } from "../embed.ts";
import type { Vacancy } from "../types.ts";

export type SearchMode = "hybrid" | "vector" | "keyword";
export type SearchParams = { query: string; city?: string; abroad?: boolean; limit?: number; mode?: SearchMode };
export type SearchHit = {
  sourceId: string;
  title: string;
  employer: string;
  city: string | null;
  category: Vacancy["category"];
  salary: Vacancy["salary"];
  summary: string;
  url: string;
  score: number;
};

const CANDIDATES = 50; // how deep each retriever looks before fusion
const RRF_K = 60; // standard Reciprocal Rank Fusion constant

/**
 * Two retrievers, one ranking:
 * - vector: cosine distance on embeddings (meaning: "work with coffee" → barista)
 * - keyword: Postgres full-text, words OR-ed so one missing word doesn't drop a posting
 * Fused with RRF: score = Σ 1 / (60 + rank). Rank-based, so the two scores never need the same scale.
 */
export async function hybridSearch({ query, city, abroad, limit = 10, mode = "hybrid" }: SearchParams): Promise<SearchHit[]> {
  const embedding = mode === "keyword" ? null : toPgVector(await embedQuery(query));
  const { rows } = await pool.query(
    `WITH filtered AS (
       SELECT * FROM jobs
       WHERE ($3::text IS NULL OR unaccent(lower(data->>'city')) = unaccent(lower($3)))
         AND ($4::boolean IS NULL OR (data->>'abroad')::boolean = $4)
     ),
     vec AS (
       SELECT source, source_id, row_number() OVER (ORDER BY embedding <=> $1::vector) AS r
       FROM filtered WHERE $1::text IS NOT NULL
       ORDER BY embedding <=> $1::vector LIMIT ${CANDIDATES}
     ),
     q AS (
       SELECT to_tsquery('simple', array_to_string(tsvector_to_array(to_tsvector('simple', $2)), ' | ')) AS q
     ),
     kw AS (
       SELECT source, source_id, row_number() OVER (ORDER BY ts_rank(fts, q.q) DESC) AS r
       FROM filtered, q WHERE $6 <> 'vector' AND fts @@ q.q
       ORDER BY ts_rank(fts, q.q) DESC LIMIT ${CANDIDATES}
     )
     SELECT j.source_id, j.data,
            COALESCE(1.0 / (${RRF_K} + vec.r), 0) + COALESCE(1.0 / (${RRF_K} + kw.r), 0) AS score
     FROM vec FULL OUTER JOIN kw USING (source, source_id)
     JOIN jobs j USING (source, source_id)
     ORDER BY score DESC
     LIMIT $5`,
    [embedding, query, city ?? null, abroad ?? null, limit, mode],
  );

  return rows.map(({ source_id, data, score }: { source_id: string; data: Vacancy; score: string }) => ({
    sourceId: source_id,
    title: data.title,
    employer: data.employer,
    city: data.city,
    category: data.category,
    salary: data.salary,
    summary: data.summary,
    url: data.url,
    score: Number(Number(score).toFixed(4)),
  }));
}
