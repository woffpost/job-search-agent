# Job Search Agent: RAG + MCP server for AI job search

Open-source **AI job search** pipeline in TypeScript: real job postings → **LLM extraction** into a typed schema → **hybrid search** (pgvector + Postgres full-text, Reciprocal Rank Fusion) → **MCP server** any AI assistant can call → a **matching agent** that ranks jobs for a resume, with **evals** for every step.

Built on live data from [horecajob.md](https://horecajob.md), a hospitality job board I run in Moldova (500+ postings in Romanian and Russian).

> Status: early. The architecture and plumbing are in place; the core (extraction, search, agent, evals) is being built step by step. See the [roadmap](#roadmap).

## Architecture

```mermaid
flowchart LR
  S[Job sources<br/>horecajob.md feed, rabota.md API] --> F[Fetcher<br/>content hash, upsert]
  F --> Q[(Queue<br/>pg-boss: retries, idempotency)]
  Q --> W[Worker]
  W --> X[LLM extraction<br/>zod structured output]
  X --> E[Embeddings<br/>multilingual]
  E --> DB[(Postgres<br/>pgvector + tsvector)]
  DB --> H[Hybrid search<br/>vector + full-text + RRF]
  H --> M[MCP server<br/>search_jobs tool]
  H --> A[Match agent<br/>resume → ranked jobs]
  M --> C[Claude / Cursor / any MCP client]
  EV[Evals<br/>extraction, recall@5, LLM-as-judge] -.-> X
  EV -.-> H
  EV -.-> A
```

Why these pieces:

- **Raw postings are stored before extraction.** Changing a prompt or a model re-runs extraction without re-fetching, and a content hash skips postings that didn't change.
- **One Postgres for everything:** data, vectors (pgvector, HNSW index), full-text index and the job queue (pg-boss). No extra infrastructure to run.
- **Hybrid search, not vectors alone.** Job titles, cities and brand names match better on keywords; meaning ("work with coffee" → barista) matches better on vectors. Reciprocal Rank Fusion merges both.
- **MCP server** so the search works inside any AI assistant, not only in this repo's UI.
- **Evals decide.** A prompt, a model or a search weight changes only when the numbers in `evals/results.md` get better.

## Quickstart

```bash
git clone https://github.com/woffpost/job-search-agent && cd job-search-agent
npm install
cp .env.example .env          # set DATABASE_URL and AI_GATEWAY_API_KEY
docker compose up -d          # Postgres 17 + pgvector (or use a free Neon database)
npm run db:migrate
npm run ingest                # fetch postings, queue new or changed ones
npm run worker                # extract, embed, store
```

Use it from Claude Desktop or Claude Code as an MCP server:

```json
{
  "mcpServers": {
    "job-search": { "command": "npx", "args": ["tsx", "src/mcp/server.ts"], "cwd": "/path/to/job-search-agent" }
  }
}
```

## Project layout

| Path | What it does |
|---|---|
| `src/sources/` | One file per job source, returns raw postings |
| `src/ingest/` | Fetcher, queue and worker |
| `src/extract/` | Raw posting → `Vacancy` with an LLM and a zod schema |
| `src/search/` | Hybrid search: vector + full-text + RRF, later reranking |
| `src/mcp/` | MCP server exposing `search_jobs` |
| `src/agent/` | Resume → candidate profile → tool calls → ranked jobs |
| `evals/` | Test cases and scores for extraction, search and matching |
| `db/migrations/` | SQL schema |

## Roadmap

- [x] Scaffold: Postgres + pgvector, queue, worker, MCP server, CI
- [ ] `Vacancy` and `CandidateProfile` contracts as zod schemas
- [ ] LLM extraction with structured output, cost per 1,000 postings measured
- [ ] Multilingual embeddings (RO/RU/EN) and hybrid search with RRF
- [ ] Extraction and search evals (field accuracy, recall@5, MRR)
- [ ] `search_jobs` MCP tool working end to end, demo GIF
- [ ] Match agent: hand-written tool loop with a step limit
- [ ] Reranking, measured against the evals
- [ ] Second source: rabota.md API
- [ ] Tracing: latency and cost per request

## Tech stack

TypeScript · Node.js · [AI SDK](https://ai-sdk.dev) · zod · PostgreSQL · pgvector · pg-boss · Model Context Protocol (MCP) · Docker · GitHub Actions

## License

MIT
