#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadCatalog } from './catalog.ts';
import { createServer } from './server.ts';

try {
  const catalog = await loadCatalog();
  const server = createServer(catalog);
  await server.connect(new StdioServerTransport());
  // stdout is the protocol channel; log to stderr only.
  console.error(
    `awesome-ai-tools-mcp ready: ${catalog.tools.length} records from ${catalog.origin}`,
  );
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`awesome-ai-tools-mcp failed to start: ${message}`);
  process.exitCode = 1;
}
