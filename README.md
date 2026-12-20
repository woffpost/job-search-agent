# Job Search Agent: RAG + MCP server for AI job search

[![CI](https://github.com/woffpost/job-search-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/woffpost/job-search-agent/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

Open-source **AI job search** pipeline in TypeScript: real job postings → **LLM extraction** into a typed zod schema → **hybrid search** (pgvector + Postgres full-text, Reciprocal Rank Fusion) → an **MCP server** any AI assistant can call → a **matching agent** that picks jobs for a person and explains why. Every step is measured with **evals**.

Runs on live data from [horecajob.md](https://horecajob.md), a hospitality job board I run in Moldova: 500 postings in Romanian and Russian.

## What it does

```text
$ npm run match -- "Ищу работу баристой в Кишинёве, опыта нет, хочу от 10000 лей"

5 matches in 3 steps:

• Бариста (можно и без опыта) · CRAFT BAZA · Chișinău · 10000–14000 MDL
  ✓ The posting says experience is not required and pays 10,000–14,000 MDL a month.
• Бариста · AVE COFFEE · Chișinău · 8000–13000 MDL
  ✓ Barista in Chișinău with shift work.
  ⚠ The lower end of the salary is below your minimum.
...
```

(The agent answers in the user's language; reasons translated here.)

## Results

From [`evals/results.md`](evals/results.md):

**Extraction**, 30 postings checked by hand:

| Field | LLM extraction | The source's own label |
|---|---|---|
| category | **93%** | 77% |
| salary with its period (per month / day / shift) | **14 / 14** | 3 / 14 |

The source stores "750–1500 lei per shift" as 1500 lei per month. The eval caught it, and the pipeline now trusts the text over the source's structured field ([decision §3](docs/DECISIONS.md)).

**Search**, 18 queries in Russian, Romanian and English:

| Mode | Precision@5 | MRR |
|---|---|---|
| keyword (Postgres full-text) | 0.63 | 0.86 |
| vector (pgvector) | 0.80 | 0.89 |
| hybrid (RRF) | **0.81** | **0.89** |

Vector search does most of the work on meaning ("работа с кофе" → barista); hybrid keeps exact-word matches without losing that. The gap between vector and hybrid is within label noise.

**Cost**: ~870 input + ~200 output tokens per posting with `gpt-5.4-mini`; the agent answers in ~9 s.

## Architecture

```mermaid
flowchart LR
  S[Job sources<br/>horecajob.md feed] --> F[Fetcher<br/>content hash, upsert]
  F --> Q[(Queue<br/>pg-boss: retries, idempotent)]
  Q --> W[Worker ×8]
  W --> X[LLM extraction<br/>zod structured output]
  X --> E[Embeddings]
  E --> DB[(Postgres<br/>pgvector HNSW + tsvector GIN)]
  DB --> H[Hybrid search<br/>vector + full-text + RRF]
  H --> M[MCP server<br/>search_jobs, match_jobs]
  H --> A[Match agent<br/>profile → tool loop → top 5]
  M --> C[Claude / Cursor / any MCP client]
  EV[Evals<br/>gold set, precision@5, MRR] -.-> X
  EV -.-> H
```

Key decisions, each with the rejected alternative, are in [`docs/DECISIONS.md`](docs/DECISIONS.md):

- **Raw postings are stored before extraction**: a new prompt or model re-runs without re-fetching, and a content hash skips unchanged postings.
- **One Postgres for everything**: data, vectors, full-text index and the job queue. No Redis, no separate vector DB.
- **Idempotent queue**: `singletonKey` + the `stately` policy. Running ingest twice does not double the LLM bill (the first version had that bug; the fix is documented).
- **Nullable schema fields**: the model gets an explicit "not stated" instead of inventing values.
- **Bounded agent**: at most 6 steps, and any job id the agent did not actually retrieve is dropped in code.

## Quickstart

```bash
git clone https://github.com/woffpost/job-search-agent && cd job-search-agent
npm install
cp .env.example .env          # DATABASE_URL + AI_GATEWAY_API_KEY or OPENAI_API_KEY
docker compose up -d          # Postgres + pgvector (or any Postgres with pgvector, e.g. Neon)
npm run db:migrate
npm run ingest                # fetch postings, queue new or changed ones
npm run worker                # extract + embed + store (Ctrl+C when the queue is empty)

npm run search -- "bucătar" --city Bălți
npm run match -- "waiter, Chișinău, no experience"
npm run eval
```

### Use it from Claude Desktop, Claude Code or Cursor (MCP)

```json
{
  "mcpServers": {
    "job-search": {
      "command": "npx",
      "args": ["tsx", "--env-file=.env", "src/mcp/server.ts"],
      "cwd": "/path/to/job-search-agent"
    }
  }
}
```

Tools: `search_jobs` (query, city, abroad, limit) and `match_jobs` (free-text description of a person).

## Project layout

| Path | What it does |
|---|---|
| `src/sources/` | One file per job source, returns raw postings |
| `src/ingest/` | Fetcher, queue (pg-boss) and worker |
| `src/extract/` | Raw posting → `Vacancy` with one structured-output LLM call |
| `src/search/hybrid.ts` | Vector + full-text retrieval fused with RRF, in one SQL query |
| `src/agent/match.ts` | Free text → `CandidateProfile` → tool loop → top 5 with reasons |
| `src/mcp/server.ts` | MCP server exposing `search_jobs` and `match_jobs` |
| `src/types.ts` | The zod contracts: `Vacancy`, `CandidateProfile` |
| `evals/` | Gold set, search cases, runner, results |
| `docs/DECISIONS.md` | Why the system looks like this |

## Roadmap

- [x] Ingestion with content hashing and an idempotent queue
- [x] LLM extraction with structured output, graded on a hand-checked gold set
- [x] Hybrid search (pgvector + full-text + RRF), graded in three modes
- [x] MCP server with `search_jobs` and `match_jobs`
- [x] Matching agent with a step limit and a hallucination guardrail
- [ ] Held-out eval set (the current gold set was used while writing the prompt)
- [ ] Reranker on the fused top 20, kept only if precision@5 improves
- [ ] Second source: rabota.md API
- [ ] Batch embeddings and the provider batch API for re-extraction
- [ ] Tracing: latency and cost per request

## Tech stack

TypeScript · Node.js · [AI SDK](https://ai-sdk.dev) · zod · PostgreSQL · pgvector · pg-boss · Model Context Protocol (MCP) · Vitest · Docker · GitHub Actions

## License

MIT
