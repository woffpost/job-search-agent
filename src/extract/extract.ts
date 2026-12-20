// TODO (you): raw posting → Vacancy with one model call.
//
// AI SDK: generateText({ model, prompt, output: Output.object({ schema: VacancySchema }) })
// Questions to answer in code, not in your head:
// - Which model? Measure cost per 1,000 postings and write it in the README.
// - What does the model get when `description` is empty?
// - What happens when the output fails the schema: retry, or store as failed?

export async function extractVacancy(_raw: unknown): Promise<never> {
  throw new Error("extractVacancy: not implemented yet");
}
