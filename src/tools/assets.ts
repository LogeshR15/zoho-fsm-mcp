import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import { additionalFieldsShape, buildRecord, type ServerContext } from './shared.js';

/** Tools for the FSM **Assets** module — customer equipment serviced in the field. */
export function registerAssetTools({ server, client }: ServerContext): void {
  server.registerTool(
    'create_asset',
    {
      title: 'Create Asset',
      description:
        'Create an Asset (a piece of serviceable customer equipment) in Zoho FSM, ' +
        'associated with a company and optionally a contact.',
      inputSchema: {
        name: z.string().min(1).describe('Asset name/label.'),
        company_id: z.string().min(1).describe('Owning Company ID.'),
        contact_id: z.string().optional().describe('Associated Contact ID.'),
        serial_number: z.string().optional().describe('Serial number.'),
        product_id: z.string().optional().describe('Associated product/service ID.'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('create_asset', async (args) => {
      const record = buildRecord(
        {
          Name: args.name,
          Company: args.company_id,
          Contact: args.contact_id,
          Serial_Number: args.serial_number,
          Product: args.product_id,
        },
        args.additional_fields,
      );
      const created = await client.createAsset(record);
      return ok(created, `Created asset "${args.name}".`);
    }),
  );

  server.registerTool(
    'update_asset',
    {
      title: 'Update Asset',
      description: 'Update fields on an existing Asset.',
      inputSchema: {
        asset_id: z.string().min(1).describe('Asset record ID.'),
        name: z.string().optional(),
        serial_number: z.string().optional(),
        status: z.string().optional(),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('update_asset', async (args) => {
      const record = buildRecord(
        {
          Name: args.name,
          Serial_Number: args.serial_number,
          Status: args.status,
        },
        args.additional_fields,
      );
      const updated = await client.updateAsset(args.asset_id, record);
      return ok(updated, `Updated asset ${args.asset_id}.`);
    }),
  );
}
