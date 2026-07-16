import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import { additionalFieldsShape, buildRecord, type ServerContext } from './shared.js';

/** Tools for the FSM **Estimates** module — quotes presented before work begins. */
export function registerEstimateTools({ server, client }: ServerContext): void {
  server.registerTool(
    'create_estimate',
    {
      title: 'Create Estimate',
      description:
        'Create an Estimate (quote) in Zoho FSM for a customer, optionally tied to a ' +
        'Request or Work Order, with priced line items.',
      inputSchema: {
        company_id: z.string().min(1).describe('Company the estimate is for.'),
        contact_id: z.string().optional().describe('Contact the estimate is addressed to.'),
        request_id: z.string().optional().describe('Source Request ID.'),
        summary: z.string().optional().describe('Estimate summary/title.'),
        line_items: z
          .array(
            z.object({
              name: z.string(),
              quantity: z.number().positive(),
              rate: z.number().nonnegative(),
            }),
          )
          .optional()
          .describe('Estimate line items.'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('create_estimate', async (args) => {
      const record = buildRecord(
        {
          Company: args.company_id,
          Contact: args.contact_id,
          Request: args.request_id,
          Summary: args.summary,
          Estimated_Items: args.line_items?.map((item) => ({
            Name: item.name,
            Quantity: item.quantity,
            List_Price: item.rate,
          })),
        },
        args.additional_fields,
      );
      const created = await client.createEstimate(record);
      return ok(created, 'Created estimate.');
    }),
  );
}
