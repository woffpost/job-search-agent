# Evals (TODO: you)

1. `extraction.cases.json`: 20 raw postings with the expected Vacancy fields. Score: field-level accuracy.
2. `search.cases.json`: 15 queries with the job ids a human would expect in the top 5. Score: recall@5, MRR.
3. `match.cases.json`: 10 candidate profiles with the expected top jobs. Score: overlap + LLM-as-judge on the reasons.

Every change to a prompt, model or search weight runs these and writes the numbers to `evals/results.md`.
