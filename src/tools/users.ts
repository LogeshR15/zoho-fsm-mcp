import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import { paginationShape, type ServerContext } from './shared.js';

/** Tools for the FSM **Users** module — agents, dispatchers, and field technicians. */
export function registerUserTools({ server, client }: ServerContext): void {
  server.registerTool(
    'list_users',
    {
      title: 'List Users',
      description:
        'List the FSM users (agents, dispatchers, field technicians) in the organization. ' +
        'Useful for finding technician IDs to assign to appointments.',
      inputSchema: {
        ...paginationShape,
      },
    },
    withToolLogging('list_users', async (args) => {
      const result = await client.listUsers(args);
      return ok(result, `Listed ${result.data.length} user(s).`);
    }),
  );

  server.registerTool(
    'get_user',
    {
      title: 'Get User',
      description: 'Fetch a single FSM user by their user ID.',
      inputSchema: {
        user_id: z.string().min(1).describe('The user record ID.'),
      },
    },
    withToolLogging('get_user', async (args) => {
      const user = await client.getUser(args.user_id);
      if (!user) return ok(null, `No user found with ID ${args.user_id}.`);
      return ok(user);
    }),
  );
}
