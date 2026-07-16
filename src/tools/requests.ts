import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import {
  additionalFieldsShape,
  buildRecord,
  paginationShape,
  type ServerContext,
} from './shared.js';

/**
 * Tools for the FSM **Requests** module — the intake record a customer or agent
 * files before it is converted into a Work Order.
 */
export function registerRequestTools({ server, client }: ServerContext): void {
  server.registerTool(
    'create_request',
    {
      title: 'Create Service Request',
      description:
        'Create a new service Request in Zoho FSM. A Request is the initial intake ' +
        'record capturing what a customer needs before a Work Order is scheduled. ' +
        'Requires at least a summary and the associated company or contact.',
      inputSchema: {
        summary: z.string().min(1).describe('Short summary/title of the request.'),
        description: z.string().optional().describe('Detailed description of the issue or need.'),
        company_id: z.string().optional().describe('ID of the associated Company.'),
        contact_id: z.string().optional().describe('ID of the associated Contact.'),
        priority: z
          .enum(['Low', 'Medium', 'High', 'Urgent'])
          .optional()
          .describe('Request priority.'),
        due_date: z.string().optional().describe('Due date in ISO format (YYYY-MM-DD).'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('create_request', async (args) => {
      const record = buildRecord(
        {
          Summary: args.summary,
          Description: args.description,
          Company: args.company_id,
          Contact: args.contact_id,
          Priority: args.priority,
          Due_Date: args.due_date,
        },
        args.additional_fields,
      );
      const created = await client.createRequest(record);
      return ok(created, `Created request "${args.summary}".`);
    }),
  );

  server.registerTool(
    'get_request',
    {
      title: 'Get Service Request',
      description: 'Fetch a single FSM Request by its record ID.',
      inputSchema: {
        request_id: z.string().min(1).describe('The Request record ID.'),
      },
    },
    withToolLogging('get_request', async (args) => {
      const record = await client.getRequest(args.request_id);
      if (!record) return ok(null, `No request found with ID ${args.request_id}.`);
      return ok(record);
    }),
  );

  server.registerTool(
    'search_requests',
    {
      title: 'Search Service Requests',
      description:
        'Search Requests using a Zoho criteria expression, e.g. ' +
        '`(Priority:equals:High)` or `(Summary:starts_with:AC)`. Supported operators ' +
        'include equals, not_equal, contains, starts_with, greater_than, less_than.',
      inputSchema: {
        criteria: z
          .string()
          .min(1)
          .describe('Zoho criteria expression, e.g. (Status:equals:Open).'),
        ...paginationShape,
      },
    },
    withToolLogging('search_requests', async (args) => {
      const { criteria, ...params } = args;
      const result = await client.searchRequests(criteria, params);
      return ok(result, `Found ${result.data.length} request(s).`);
    }),
  );

  server.registerTool(
    'update_request',
    {
      title: 'Update Service Request',
      description: 'Update fields on an existing FSM Request. Only provided fields are changed.',
      inputSchema: {
        request_id: z.string().min(1).describe('The Request record ID to update.'),
        summary: z.string().optional(),
        description: z.string().optional(),
        priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional(),
        status: z.string().optional().describe('New status value.'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('update_request', async (args) => {
      const record = buildRecord(
        {
          Summary: args.summary,
          Description: args.description,
          Priority: args.priority,
          Status: args.status,
        },
        args.additional_fields,
      );
      const updated = await client.updateRequest(args.request_id, record);
      return ok(updated, `Updated request ${args.request_id}.`);
    }),
  );
}
