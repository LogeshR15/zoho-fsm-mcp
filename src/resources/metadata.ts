import type { FsmModule } from '../client/types.js';
import type { ServerContext } from '../tools/shared.js';

/**
 * Live, cached read-only resources backed by the FSM API. Each fetches from a
 * module the first time it is read and serves cached JSON for the configured
 * TTL, so browsing metadata does not hammer the API.
 */
interface LiveResourceDef {
  name: string;
  uri: string;
  title: string;
  description: string;
  load: (ctx: ServerContext) => Promise<unknown>;
}

const LIVE_RESOURCES: LiveResourceDef[] = [
  {
    name: 'fsm-territories',
    uri: 'fsm://territories',
    title: 'FSM Territories',
    description: 'Service territories used to route and staff work orders.',
    load: ({ client }) => list(client, 'Territories'),
  },
  {
    name: 'fsm-users',
    uri: 'fsm://users',
    title: 'FSM Users',
    description: 'Agents, dispatchers, and field technicians in the organization.',
    load: ({ client }) => client.listUsers({ per_page: 200 }),
  },
  {
    name: 'fsm-services',
    uri: 'fsm://services',
    title: 'FSM Services',
    description: 'Catalog of services that can be performed on jobs.',
    load: ({ client }) => list(client, 'Services'),
  },
  {
    name: 'fsm-parts',
    uri: 'fsm://parts',
    title: 'FSM Parts',
    description: 'Catalog of parts/products used in service jobs.',
    load: ({ client }) => list(client, 'Parts'),
  },
];

async function list(client: ServerContext['client'], module: FsmModule) {
  return client.list(module, { per_page: 200 });
}

/**
 * Registers all live resources plus an aggregate `fsm://metadata` resource that
 * bundles modules + statuses references for quick client bootstrapping.
 */
export function registerMetadataResources(ctx: ServerContext): void {
  const { server, cache, client } = ctx;

  for (const def of LIVE_RESOURCES) {
    server.registerResource(
      def.name,
      def.uri,
      { title: def.title, description: def.description, mimeType: 'application/json' },
      async (uri) => {
        const data = await cache.getOrLoad(def.uri, () => def.load(ctx));
        return {
          contents: [
            { uri: uri.href, mimeType: 'application/json', text: JSON.stringify(data, null, 2) },
          ],
        };
      },
    );
  }

  server.registerResource(
    'fsm-metadata',
    'fsm://metadata',
    {
      title: 'FSM Metadata',
      description:
        'Aggregate bootstrap metadata: available resource URIs plus a live territory/user count.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const [territories, users] = await Promise.all([
        cache.getOrLoad('fsm://territories', () => list(client, 'Territories')),
        cache.getOrLoad('fsm://users', () => client.listUsers({ per_page: 200 })),
      ]);
      const payload = {
        resources: [
          'fsm://modules',
          'fsm://statuses',
          'fsm://territories',
          'fsm://users',
          'fsm://services',
          'fsm://parts',
        ],
        counts: {
          territories: (territories as { data?: unknown[] }).data?.length ?? 0,
          users: (users as { data?: unknown[] }).data?.length ?? 0,
        },
      };
      return {
        contents: [
          { uri: uri.href, mimeType: 'application/json', text: JSON.stringify(payload, null, 2) },
        ],
      };
    },
  );
}
