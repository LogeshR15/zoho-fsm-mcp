import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import {
  additionalFieldsShape,
  buildRecord,
  paginationShape,
  type ServerContext,
} from './shared.js';

/**
 * Tools for the FSM **Work Orders** module — the actionable job derived from a
 * Request, against which appointments are scheduled and technicians dispatched.
 */
export function registerWorkOrderTools({ server, client }: ServerContext): void {
  server.registerTool(
    'create_work_order',
    {
      title: 'Create Work Order',
      description:
        'Create a Work Order in Zoho FSM. A Work Order defines the job to be performed ' +
        'for a customer, including the company, contact, service type, and priority.',
      inputSchema: {
        summary: z.string().min(1).describe('Work order summary/title.'),
        company_id: z.string().optional().describe('Associated Company ID.'),
        contact_id: z.string().optional().describe('Associated Contact ID.'),
        request_id: z.string().optional().describe('Source Request ID, if converted from one.'),
        territory_id: z.string().optional().describe('Territory the job belongs to.'),
        priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional(),
        due_date: z.string().optional().describe('Due date (YYYY-MM-DD).'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('create_work_order', async (args) => {
      const record = buildRecord(
        {
          Summary: args.summary,
          Company: args.company_id,
          Contact: args.contact_id,
          Request: args.request_id,
          Territory: args.territory_id,
          Priority: args.priority,
          Due_Date: args.due_date,
        },
        args.additional_fields,
      );
      const created = await client.createWorkOrder(record);
      return ok(created, `Created work order "${args.summary}".`);
    }),
  );

  server.registerTool(
    'update_work_order',
    {
      title: 'Update Work Order',
      description: 'Update fields on an existing Work Order. Only provided fields are changed.',
      inputSchema: {
        work_order_id: z.string().min(1).describe('Work Order record ID.'),
        summary: z.string().optional(),
        status: z.string().optional().describe('New status value.'),
        priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional(),
        territory_id: z.string().optional(),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('update_work_order', async (args) => {
      const record = buildRecord(
        {
          Summary: args.summary,
          Status: args.status,
          Priority: args.priority,
          Territory: args.territory_id,
        },
        args.additional_fields,
      );
      const updated = await client.updateWorkOrder(args.work_order_id, record);
      return ok(updated, `Updated work order ${args.work_order_id}.`);
    }),
  );

  server.registerTool(
    'search_work_orders',
    {
      title: 'Search Work Orders',
      description:
        'Search Work Orders with a Zoho criteria expression, e.g. `(Status:equals:Open)` ' +
        'or `(Priority:equals:High)`.',
      inputSchema: {
        criteria: z.string().min(1).describe('Zoho criteria expression.'),
        ...paginationShape,
      },
    },
    withToolLogging('search_work_orders', async (args) => {
      const { criteria, ...params } = args;
      const result = await client.searchWorkOrders(criteria, params);
      return ok(result, `Found ${result.data.length} work order(s).`);
    }),
  );
}
