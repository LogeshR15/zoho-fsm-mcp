import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { loadConfig } from './utils/config.js';
import { logger } from './utils/logger.js';
import { TtlCache } from './utils/cache.js';
import { FSMClient } from './client/fsmClient.js';
import { registerAllTools } from './tools/index.js';
import { registerAllResources } from './resources/index.js';
import { registerAllPrompts } from './prompts/index.js';
import type { ServerContext } from './tools/shared.js';

/**
 * Constructs and wires the MCP server: configuration → FSM client → tools,
 * resources, and prompts. The transport is attached separately by the entry
 * point so the same server can be reused across transports/tests.
 */
export function createServer(): McpServer {
  const config = loadConfig();
  logger.setLevel(config.logLevel);
  logger.info('server.init', { region: config.region, apiBaseUrl: config.apiBaseUrl });

  const server = new McpServer(
    {
      name: 'zoho-fsm-mcp',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {},
        prompts: {},
      },
      instructions:
        'Zoho FSM (Field Service Management) server. Use the tools to create and manage ' +
        'Requests, Work Orders, Service Appointments, Contacts, Companies, Estimates, ' +
        'Invoices, and Assets. Prefer the guided workflow tools (create_service_request, ' +
        'assign_best_technician, complete_job) for multi-step operations. Read the ' +
        'fsm://modules and fsm://statuses resources to discover valid values.',
    },
  );

  const ctx: ServerContext = {
    server,
    client: new FSMClient(config),
    cache: new TtlCache(config.cacheTtlMs),
  };

  registerAllTools(ctx);
  registerAllResources(ctx);
  registerAllPrompts(ctx);

  logger.info('server.ready');
  return server;
}
