// TODO (you): the two contracts the whole project rests on.
//
// 1. Vacancy: one format for a job from ANY source (horecajob, rabota.md, ...).
//    What does a hard code filter need, and what does the LLM ranker need?
//    How do you store salary when one source says "15000–20000 MDL/month" and another "from 500 €"?
//    Write it as a zod schema: the same schema becomes the LLM's structured output in src/extract.
//
// 2. CandidateProfile: filled from tags and, later, by an LLM from a resume. Also a zod schema.
//    What is required, what can be null? Which values are free text and which are enums?

export {};
