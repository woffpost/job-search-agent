import { describe, expect, it } from "vitest";
import { feedSalary, searchText } from "../src/extract/extract.ts";
import type { HorecajobPosting } from "../src/sources/horecajob.ts";
import type { Vacancy } from "../src/types.ts";

const posting = (baseSalary?: HorecajobPosting["baseSalary"]): HorecajobPosting => ({
  title: "Бариста",
  description: "",
  datePosted: "2026-12-01",
  url: "https://horecajob.md/ru/jobs/x",
  identifier: { value: "x" },
  hiringOrganization: { name: "Cafe" },
  baseSalary,
});

describe("feedSalary", () => {
  it("returns null when the source has no salary", () => {
    expect(feedSalary(posting())).toBeNull();
  });
  it("maps a monthly MDL range", () => {
    expect(feedSalary(posting({ currency: "MDL", value: { minValue: 12000, maxValue: 15000, unitText: "MONTH" } }))).toEqual({
      min: 12000,
      max: 15000,
      currency: "MDL",
      period: "month",
    });
  });
  it("keeps an open-ended 'from' salary", () => {
    expect(feedSalary(posting({ currency: "EUR", value: { minValue: 500, unitText: "MONTH" } }))?.max).toBeNull();
  });
});

describe("searchText", () => {
  it("keeps the original words and adds English fields", () => {
    const v = { title: "Бариста", role: "barista", category: "BARISTA", employer: "Cafe", city: "Chișinău", summary: "Make coffee.", requirements: [], benefits: ["free meals"], abroad: false, country: null } as unknown as Vacancy;
    const text = searchText(v, "Готовим кофе");
    expect(text).toContain("Бариста");
    expect(text).toContain("barista");
    expect(text).toContain("Готовим кофе");
  });
});
