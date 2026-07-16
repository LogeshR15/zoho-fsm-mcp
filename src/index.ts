#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';
import { logger } from './utils/logger.js';

/**
 * Entry point: builds the server and connects it over stdio, the transport used
 * by Claude Desktop and most local MCP clients.
 */
async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info('server.connected', { transport: 'stdio' });
}

main().catch((error) => {
  logger.error('server.fatal', { message: (error as Error).message });
  process.exit(1);
});
