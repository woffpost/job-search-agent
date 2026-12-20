CREATE EXTENSION IF NOT EXISTS vector;

-- Raw postings exactly as the source returned them. Re-extraction never needs a re-fetch.
CREATE TABLE IF NOT EXISTS raw_postings (
  source       text        NOT NULL,           -- 'horecajob', 'rabota', ...
  source_id    text        NOT NULL,
  payload      jsonb       NOT NULL,
  content_hash text        NOT NULL,           -- skip extraction when nothing changed
  fetched_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, source_id)
);

-- Normalized jobs: the output of LLM extraction (see src/types.ts).
CREATE TABLE IF NOT EXISTS jobs (
  source       text        NOT NULL,
  source_id    text        NOT NULL,
  data         jsonb       NOT NULL,           -- the Vacancy object
  search_text  text        NOT NULL,           -- what gets embedded and full-text indexed
  -- 1536 = OpenAI text-embedding-3-small (handles RO/RU/EN). Change it together with src/models.ts.
  embedding    vector(1536),
  fts          tsvector GENERATED ALWAYS AS (to_tsvector('simple', search_text)) STORED,
  extracted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, source_id),
  FOREIGN KEY (source, source_id) REFERENCES raw_postings (source, source_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS jobs_embedding_idx ON jobs USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS jobs_fts_idx ON jobs USING gin (fts);
