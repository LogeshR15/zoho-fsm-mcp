import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import { additionalFieldsShape, buildRecord, type ServerContext } from './shared.js';

/** Tools for the FSM **Invoices** module — customer billing derived from jobs. */
export function registerInvoiceTools({ server, client }: ServerContext): void {
  server.registerTool(
    'create_invoice',
    {
      title: 'Create Invoice',
      description:
        'Create an Invoice in Zoho FSM for a completed job. Line items are provided as an ' +
        'array of { name, quantity, rate } objects.',
      inputSchema: {
        company_id: z.string().min(1).describe('Company being billed.'),
        work_order_id: z.string().optional().describe('Source Work Order ID.'),
        contact_id: z.string().optional().describe('Billing contact ID.'),
        line_items: z
          .array(
            z.object({
              name: z.string().describe('Line item / product name.'),
              quantity: z.number().positive().describe('Quantity billed.'),
              rate: z.number().nonnegative().describe('Unit price.'),
            }),
          )
          .optional()
          .describe('Invoice line items.'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('create_invoice', async (args) => {
      const record = buildRecord(
        {
          Company: args.company_id,
          Work_Order: args.work_order_id,
          Contact: args.contact_id,
          Invoiced_Items: args.line_items?.map((item) => ({
            Name: item.name,
            Quantity: item.quantity,
            List_Price: item.rate,
          })),
        },
        args.additional_fields,
      );
      const created = await client.createInvoice(record);
      return ok(created, 'Created invoice.');
    }),
  );

  server.registerTool(
    'mark_invoice_paid',
    {
      title: 'Mark Invoice Paid',
      description: 'Mark an existing Invoice as Paid by updating its status.',
      inputSchema: {
        invoice_id: z.string().min(1).describe('Invoice record ID.'),
      },
    },
    withToolLogging('mark_invoice_paid', async (args) => {
      const updated = await client.markInvoicePaid(args.invoice_id);
      return ok(updated, `Marked invoice ${args.invoice_id} as paid.`);
    }),
  );
}
