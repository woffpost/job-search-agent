// MCP server: lets any MCP client (Claude Desktop, Claude Code, Cursor) search the jobs.
// Run: npm run mcp  (stdio transport)
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { hybridSearch } from "../search/hybrid.ts";

const server = new McpServer({ name: "job-search", version: "0.1.0" });

server.registerTool(
  "search_jobs",
  {
    title: "Search jobs",
    description: "Hybrid (semantic + keyword) search over current job postings in Moldova. Returns title, link and score.",
    inputSchema: {
      query: z.string().describe("What the person is looking for, in any language, e.g. 'barista Chisinau no experience'"),
      city: z.string().optional(),
      limit: z.number().int().min(1).max(50).optional(),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ query, city, limit }) => {
    try {
      const hits = await hybridSearch({ query, city, limit });
      return { content: [{ type: "text", text: JSON.stringify(hits, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: "text", text: String(err) }] };
    }
  },
);

await server.connect(new StdioServerTransport());
