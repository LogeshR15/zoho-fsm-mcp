import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import {
  additionalFieldsShape,
  buildRecord,
  paginationShape,
  type ServerContext,
} from './shared.js';

/** Tools for the FSM **Contacts** module — the individual people at customer sites. */
export function registerContactTools({ server, client }: ServerContext): void {
  server.registerTool(
    'create_contact',
    {
      title: 'Create Contact',
      description:
        'Create a Contact in Zoho FSM. A first name is required; email and phone are ' +
        'strongly recommended so the contact can be matched and notified later.',
      inputSchema: {
        first_name: z.string().optional().describe('Contact first name.'),
        last_name: z.string().min(1).describe('Contact last name (required by Zoho).'),
        email: z.string().email().optional().describe('Contact email address.'),
        phone: z.string().optional().describe('Contact phone number.'),
        mobile: z.string().optional().describe('Contact mobile number.'),
        company_id: z.string().optional().describe('Associated Company ID.'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('create_contact', async (args) => {
      const record = buildRecord(
        {
          First_Name: args.first_name,
          Last_Name: args.last_name,
          Email: args.email,
          Phone: args.phone,
          Mobile: args.mobile,
          Company: args.company_id,
        },
        args.additional_fields,
      );
      const created = await client.createContact(record);
      return ok(created, `Created contact ${args.first_name ?? ''} ${args.last_name}.`.trim());
    }),
  );

  server.registerTool(
    'search_contacts',
    {
      title: 'Search Contacts',
      description:
        'Search Contacts by free-text word, email, phone, or a Zoho criteria expression. ' +
        'Provide exactly one of `word`, `email`, `phone`, or `criteria`.',
      inputSchema: {
        word: z.string().optional().describe('Free-text search across contact fields.'),
        email: z.string().optional().describe('Exact email to match.'),
        phone: z.string().optional().describe('Exact phone to match.'),
        criteria: z.string().optional().describe('Zoho criteria expression.'),
        ...paginationShape,
      },
    },
    withToolLogging('search_contacts', async (args) => {
      if (!args.word && !args.email && !args.phone && !args.criteria) {
        return ok(
          { data: [] },
          'Provide one of word, email, phone, or criteria to search contacts.',
        );
      }
      const result = await client.searchContacts({
        word: args.word,
        email: args.email,
        phone: args.phone,
        criteria: args.criteria,
      });
      return ok(result, `Found ${result.data.length} contact(s).`);
    }),
  );
}
