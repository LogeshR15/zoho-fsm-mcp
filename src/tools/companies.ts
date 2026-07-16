import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import {
  additionalFieldsShape,
  buildRecord,
  paginationShape,
  type ServerContext,
} from './shared.js';

/** Tools for the FSM **Companies** module — the customer accounts/organizations. */
export function registerCompanyTools({ server, client }: ServerContext): void {
  server.registerTool(
    'create_company',
    {
      title: 'Create Company',
      description: 'Create a customer Company (account) in Zoho FSM.',
      inputSchema: {
        name: z.string().min(1).describe('Company name.'),
        email: z.string().email().optional().describe('Primary email.'),
        phone: z.string().optional().describe('Primary phone.'),
        website: z.string().optional().describe('Company website URL.'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('create_company', async (args) => {
      const record = buildRecord(
        {
          Company_Name: args.name,
          Email: args.email,
          Phone: args.phone,
          Website: args.website,
        },
        args.additional_fields,
      );
      const created = await client.createCompany(record);
      return ok(created, `Created company "${args.name}".`);
    }),
  );

  server.registerTool(
    'search_companies',
    {
      title: 'Search Companies',
      description:
        'Search Companies by free-text word or a Zoho criteria expression. Provide one of ' +
        '`word` or `criteria`.',
      inputSchema: {
        word: z.string().optional().describe('Free-text search across company fields.'),
        criteria: z.string().optional().describe('Zoho criteria expression.'),
        ...paginationShape,
      },
    },
    withToolLogging('search_companies', async (args) => {
      if (!args.word && !args.criteria) {
        return ok({ data: [] }, 'Provide either word or criteria to search companies.');
      }
      const result = await client.searchCompanies({ word: args.word, criteria: args.criteria });
      return ok(result, `Found ${result.data.length} company(ies).`);
    }),
  );
}
