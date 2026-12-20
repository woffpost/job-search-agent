// MCP server: lets any MCP client (Claude Desktop, Claude Code, Cursor) search the jobs.
// Run: npm run mcp  (stdio transport)
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { matchJobs, profileFrom } from "../agent/match.ts";
import { hybridSearch } from "../search/hybrid.ts";

const server = new McpServer({ name: "job-search", version: "0.2.0" });

server.registerTool(
  "search_jobs",
  {
    title: "Search jobs",
    description:
      "Hybrid (semantic + keyword) search over current hospitality job postings in Moldova (horecajob.md). " +
      "Queries work in Russian, Romanian or English. Returns title, employer, city, salary, summary and link.",
    inputSchema: {
      query: z.string().describe("What the person is looking for, e.g. 'barista without experience'"),
      city: z.string().optional().describe("City filter, e.g. 'Chișinău' or 'Bălți'. Diacritics optional."),
      abroad: z.boolean().optional().describe("true: only jobs abroad, false: only jobs in Moldova."),
      limit: z.number().int().min(1).max(30).optional(),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ query, city, abroad, limit }) => {
    try {
      const hits = await hybridSearch({ query, city, abroad, limit });
      return { content: [{ type: "text", text: JSON.stringify(hits, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: "text", text: String(err) }] };
    }
  },
);

server.registerTool(
  "match_jobs",
  {
    title: "Match jobs to a person",
    description:
      "Give a free-text description of a job seeker (or their resume). An agent builds a profile, searches, " +
      "and returns up to 5 jobs with a reason and possible concerns for each.",
    inputSchema: { about: z.string().describe("Who the person is and what they want, any language") },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ about }) => {
    try {
      const profile = await profileFrom(about);
      const { matches } = await matchJobs(profile);
      return { content: [{ type: "text", text: JSON.stringify({ profile, matches }, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: "text", text: String(err) }] };
    }
  },
);

await server.connect(new StdioServerTransport());
