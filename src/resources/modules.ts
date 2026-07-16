import { FSM_MODULES } from '../client/types.js';
import type { ServerContext } from '../tools/shared.js';

/**
 * `fsm://modules` — a static catalog of the FSM modules this server understands,
 * with their REST API names. Useful for a client to discover what can be
 * created/searched without hitting the network.
 */
export function registerModulesResource({ server }: ServerContext): void {
  server.registerResource(
    'fsm-modules',
    'fsm://modules',
    {
      title: 'FSM Modules',
      description: 'Catalog of Zoho FSM modules and their REST API names.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const modules = Object.entries(FSM_MODULES).map(([key, apiName]) => ({
        key,
        apiName,
        endpoint: `/${apiName}`,
      }));
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({ modules }, null, 2),
          },
        ],
      };
    },
  );
}
