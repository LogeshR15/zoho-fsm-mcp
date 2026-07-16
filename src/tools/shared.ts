import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FSMClient } from '../client/fsmClient.js';
import type { TtlCache } from '../utils/cache.js';
import type { FsmRecord } from '../client/types.js';

/** Dependencies injected into every tool/resource/prompt registrar. */
export interface ServerContext {
  server: McpServer;
  client: FSMClient;
  cache: TtlCache;
}

/**
 * Reusable Zod shapes shared across list/search tools so pagination behaves
 * identically everywhere.
 */
export const paginationShape = {
  page: z.number().int().positive().optional().describe('1-based page number.'),
  per_page: z.number().int().positive().max(200).optional().describe('Records per page (max 200).'),
  fields: z.string().optional().describe('Comma-separated list of field API names to return.'),
} as const;

/**
 * Escape hatch present on every write tool: an object of any additional FSM
 * field API names → values that are not modeled explicitly. This keeps tools
 * usable against custom fields without bloating each schema.
 */
export const additionalFieldsShape = {
  additional_fields: z
    .record(z.any())
    .optional()
    .describe('Any other FSM field API names → values (e.g. custom fields).'),
} as const;

/**
 * Merges explicitly modeled fields with the free-form `additional_fields`,
 * dropping `undefined` values so we never send empty keys to the API.
 */
export function buildRecord(
  fields: Record<string, unknown>,
  additional?: Record<string, unknown>,
): FsmRecord {
  const merged: FsmRecord = {};
  for (const [key, value] of Object.entries({ ...fields, ...(additional ?? {}) })) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}
