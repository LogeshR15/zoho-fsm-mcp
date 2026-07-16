import { z } from 'zod';
import type { ServerContext } from '../tools/shared.js';

/**
 * Reusable prompt templates. Each returns a single user message that primes the
 * model to carry out a common FSM reporting task using the available tools and
 * resources. Prompts intentionally reference tools by name so the client model
 * knows what to call.
 */
export function registerAllPrompts({ server }: ServerContext): void {
  const text = (t: string) => ({
    messages: [{ role: 'user' as const, content: { type: 'text' as const, text: t } }],
  });

  server.registerPrompt(
    'dispatch-summary',
    {
      title: 'Dispatch Summary',
      description: 'Summarize the day’s appointments and technician assignments for a territory.',
      argsSchema: {
        territory: z.string().optional().describe('Territory name or ID to focus on.'),
        date: z.string().optional().describe('Date to summarize (YYYY-MM-DD).'),
      },
    },
    (args) =>
      text(
        `Produce a dispatch summary${args.territory ? ` for territory "${args.territory}"` : ''}` +
          `${args.date ? ` on ${args.date}` : ' for today'}. Use search_work_orders and the ` +
          `fsm://users resource to list scheduled appointments, their assigned technicians, ` +
          `time windows, and any unassigned or at-risk jobs. Present it as a concise table ` +
          `followed by a short list of items needing attention.`,
      ),
  );

  server.registerPrompt(
    'job-summary',
    {
      title: 'Job Summary',
      description: 'Summarize a single work order end to end.',
      argsSchema: {
        work_order_id: z.string().describe('The Work Order ID to summarize.'),
      },
    },
    (args) =>
      text(
        `Summarize work order ${args.work_order_id}. Fetch it and its related appointments, ` +
          `contact, and company. Report the current status, scheduled/assigned technician, ` +
          `outstanding steps, and whether it is on track. Flag anything overdue.`,
      ),
  );

  server.registerPrompt(
    'invoice-summary',
    {
      title: 'Invoice Summary',
      description: 'Summarize an invoice and its payment status.',
      argsSchema: {
        invoice_id: z.string().describe('The Invoice ID to summarize.'),
      },
    },
    (args) =>
      text(
        `Summarize invoice ${args.invoice_id}: line items, totals, the billed company, and ` +
          `payment status. If unpaid, note how overdue it is and suggest a next action.`,
      ),
  );

  server.registerPrompt(
    'technician-brief',
    {
      title: 'Technician Brief',
      description: 'Prepare a field brief for a technician’s upcoming appointment.',
      argsSchema: {
        appointment_id: z.string().describe('The Service Appointment ID.'),
      },
    },
    (args) =>
      text(
        `Prepare a technician brief for appointment ${args.appointment_id}. Include the ` +
          `customer and site details, the problem summary, relevant asset/serial info, the ` +
          `scheduled window, and any special instructions. Keep it scannable for someone in ` +
          `the field.`,
      ),
  );

  server.registerPrompt(
    'customer-history',
    {
      title: 'Customer History',
      description: 'Compile a service history overview for a customer.',
      argsSchema: {
        customer_name: z.string().describe('Company name to look up.'),
      },
    },
    (args) =>
      text(
        `Compile a service history for "${args.customer_name}". Use search_companies to find ` +
          `the account, then search related requests, work orders, and invoices. Summarize ` +
          `recurring issues, open items, and outstanding balances, and highlight any trends.`,
      ),
  );
}
