# Design decisions

Short records of why the system looks the way it does. Each one names the alternative that was rejected.

## 1. Store raw postings before extraction

`raw_postings` keeps the source payload and a SHA-256 content hash. Extraction reads from there, never from the network.

- Changing a prompt or a model re-runs extraction without re-fetching any source.
- The hash makes ingest cheap: an unchanged posting is not queued, so no LLM call is paid for it.
- Rejected: extracting inline during the fetch. One slow model call would block the whole fetch, and a failed call would mean fetching again.

## 2. A queue between fetch and extraction (pg-boss on the same Postgres)

- Each posting is one job, so one bad posting fails alone and retries with backoff (`retryLimit: 3`).
- `singletonKey = source:id` with the queue policy `stately` makes enqueueing idempotent: running ingest twice does not double the LLM bill. (Without a policy pg-boss ignores `singletonKey` for queued jobs. The first version had exactly this bug: 763 jobs queued for 500 postings.)
- Ingest also re-queues postings that are stored but missing from `jobs`, so a stopped worker loses nothing.
- `localConcurrency: 8` bounds parallel model calls, which is what actually limits throughput and rate limits.
- Rejected: Redis/BullMQ or a cloud queue. One Postgres already holds the data, the vectors and the full-text index; a fourth system is cost with no benefit at this scale.

## 3. Split a Vacancy into source fields and extracted fields

URL, employer, dates and the city come from the source and are copied by code. Role, category, schedule, requirements and benefits are read from free text by the model.

- Code is free and exact; the model is used only where text has to be understood.
- Salary is the exception, and it changed after measuring. The first version let the source's structured salary win. The eval then showed the source stores "750–1500 lei per shift" as 1500 per month and "600 lei/day" as 6000–7000 per month: it was right in 3 of 14 checked postings, the model in 14 of 14. Now the salary read from the text wins (it keeps the period) and the source's number is only a fallback.

## 4. Nullable fields and `.describe()` on every extracted field

A model has no "I don't know" unless the schema gives it one. Every field a posting may not mention is `nullable` or an empty list, and the instructions say "null when not stated". The `.describe()` texts are sent to the model as part of the JSON schema, so they double as the extraction spec.

## 5. Hybrid search with Reciprocal Rank Fusion

- **Vector** (pgvector, cosine, HNSW index) finds meaning: "работа с кофе" → barista.
- **Keyword** (Postgres full-text, `simple` config) finds exact words: brand names, "bucătar", titles. Words are OR-ed, so one missing word doesn't drop a good posting.
- **RRF** merges the two by rank: `score = Σ 1 / (60 + rank)`. The two retrievers' raw scores live on different scales; ranks don't, so no weights need tuning.
- The `simple` text config (no stemming) is deliberate: postings mix Romanian and Russian in one text, and a single-language stemmer would damage the other language.
- Whether hybrid actually beats each retriever alone is measured, not assumed: see `evals/results.md`.

## 6. Evals graded by labels the model did not produce

Grading the system with labels from our own LLM would be circular.

- **Extraction** is graded on 30 postings checked by hand against their text (`evals/extraction.gold.json`). The source's own labels (filled in by employers) are graded on the same set, which is how the salary problem in §3 was found.
- **Search** uses the source's `occupationalCategory` as relevance: precision@5 and MRR for 18 queries in RU/RO/EN, for keyword, vector and hybrid modes. These labels are noisy (the source's category is right ~77% of the time), so small differences between modes are within noise.
- Honest caveat: the salary rules in the prompt were written after looking at these 14 cases. The gold set is a development set; a held-out set is the next step.

## 7. The agent: bounded loop and a hallucination guardrail

- `stopWhen: stepCountIs(6)` caps model calls per request: cost and latency have a ceiling.
- The final answer is structured output (`sourceId`, `reason`, `concerns`). Any `sourceId` the agent did not actually receive from `search_jobs` is dropped in code.
- Profile extraction is a separate single call without tools: easier to test and cheaper than letting the agent do everything.

## 8. MCP server

`search_jobs` and `match_jobs` are exposed over the Model Context Protocol, so any MCP client (Claude Desktop, Claude Code, Cursor) can use the search without a UI. Both tools are marked `readOnlyHint`.

## What would change at 100× the data

- Batch embeddings in the worker (`embedMany` over a batch of jobs) instead of one call per posting.
- Use the provider's batch API for re-extraction: half the price, latency doesn't matter offline.
- Partition `jobs` by source and add a reranker on the fused top 20, kept only if the evals improve.
