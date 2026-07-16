import type { ServerContext } from '../tools/shared.js';
import { registerModulesResource } from './modules.js';
import { registerStatusesResource } from './statuses.js';
import { registerMetadataResources } from './metadata.js';

/** Registers all read-only MCP resources. */
export function registerAllResources(ctx: ServerContext): void {
  registerModulesResource(ctx);
  registerStatusesResource(ctx);
  registerMetadataResources(ctx);
}
