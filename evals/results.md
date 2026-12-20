# Eval results

Run: 2026-12-20 16:16 UTC

## Search (18 queries, relevance = source category, k=5)

| Mode | Precision@5 | MRR | Queries with 0 relevant in top 5 |
|---|---|---|---|
| keyword | 0.63 | 0.86 | 2 |
| vector | 0.80 | 0.89 | 1 |
| hybrid | 0.81 | 0.89 | 1 |

## Extraction (30 postings, hand-checked labels in `extraction.gold.json`)

| Field | Model | Source's own label |
|---|---|---|
| category | 93% (28/30) | 77% (23/30) |
| salary with period (14 postings that state pay in the text) | 100% (14/14) | 21% (3/14) |

Tokens per posting: ~872 in, ~201 out.

### Model misses

- category · Tehnolog – industria alimentară fil. Cupcini: expected FOOD_PRODUCTION, model OTHER
- category · Patiser/ă produse foietaj: expected FOOD_PRODUCTION/COOK, model CHEF
