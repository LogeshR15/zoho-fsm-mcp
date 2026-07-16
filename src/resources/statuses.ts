import type { ServerContext } from '../tools/shared.js';

/**
 * Typical status values per module. FSM allows custom statuses per org, so this
 * is a documentation-oriented default set rather than live data — it gives an
 * AI client sensible values to use in searches and updates.
 */
const DEFAULT_STATUSES: Record<string, string[]> = {
  Requests: ['New', 'In Progress', 'On Hold', 'Converted', 'Cancelled', 'Closed'],
  Work_Orders: ['New', 'Scheduled', 'In Progress', 'Completed', 'Cannot Complete', 'Cancelled'],
  Service_Appointments: ['Scheduled', 'In Progress', 'Completed', 'Cannot Complete', 'Cancelled'],
  Estimates: ['Draft', 'Sent', 'Accepted', 'Declined'],
  Invoices: ['Draft', 'Sent', 'Paid', 'Overdue', 'Void'],
};

/**
 * `fsm://statuses` — default status vocabularies per module.
 */
export function registerStatusesResource({ server }: ServerContext): void {
  server.registerResource(
    'fsm-statuses',
    'fsm://statuses',
    {
      title: 'FSM Statuses',
      description: 'Default status values per FSM module (custom statuses may also exist).',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            { statuses: DEFAULT_STATUSES, note: 'Custom statuses may exist per org.' },
            null,
            2,
          ),
        },
      ],
    }),
  );
}
