import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import { buildRecord, type ServerContext } from './shared.js';
import type { FsmRecord } from '../client/types.js';
import { logger } from '../utils/logger.js';

/**
 * AI-oriented workflow tools that orchestrate several primitive FSM operations
 * into a single high-level action. These live separately from the thin API
 * wrappers and from any future auto-generated tools.
 */
export function registerIntelligentTools({ server, client }: ServerContext): void {
  // --- create_service_request ------------------------------------------------
  server.registerTool(
    'create_service_request',
    {
      title: 'Create Service Request (guided)',
      description:
        'End-to-end intake: find or create the customer, then file a Request and return a ' +
        'summary. If a company name is given, an existing company is matched; if none is ' +
        'found and `create_if_missing` is true, one is created. Prefer this over the raw ' +
        'create_request tool when starting from a customer name rather than an ID.',
      inputSchema: {
        customer_name: z.string().min(1).describe('Company name to find or create.'),
        summary: z.string().min(1).describe('What the customer needs.'),
        description: z.string().optional(),
        priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional(),
        create_if_missing: z
          .boolean()
          .optional()
          .default(true)
          .describe('Create the company if no match is found.'),
      },
    },
    withToolLogging('create_service_request', async (args) => {
      // 1. Find customer.
      const found = await client.searchCompanies({ word: args.customer_name });
      let company = found.data[0];

      // 2. Validate / create customer.
      if (!company) {
        if (!args.create_if_missing) {
          return ok(
            { matched: false },
            `No company matching "${args.customer_name}" and create_if_missing is false.`,
          );
        }
        logger.info('workflow.create_company', { name: args.customer_name });
        company = await client.createCompany({ Company_Name: args.customer_name });
      }

      const companyId = String(company.id ?? company.ID ?? '');

      // 3. Create request.
      const request = await client.createRequest(
        buildRecord({
          Summary: args.summary,
          Description: args.description,
          Priority: args.priority,
          Company: companyId,
        }),
      );

      // 4. Return summary.
      return ok(
        { company, request, matchedExisting: Boolean(found.data[0]) },
        `Filed request "${args.summary}" for ${args.customer_name}.`,
      );
    }),
  );

  // --- assign_best_technician ------------------------------------------------
  server.registerTool(
    'assign_best_technician',
    {
      title: 'Assign Best Technician',
      description:
        'Pick the most suitable technician for a Work Order and assign them. Technicians ' +
        'are filtered by territory and (optionally) required skills, then the least-loaded ' +
        'match is selected. Returns the chosen technician and the updated work order.',
      inputSchema: {
        work_order_id: z.string().min(1).describe('Work Order to staff.'),
        territory_id: z.string().optional().describe('Restrict candidates to this territory ID.'),
        required_skills: z
          .array(z.string())
          .optional()
          .describe('Skill names a candidate must have (matched against the Skills field).'),
      },
    },
    withToolLogging('assign_best_technician', async (args) => {
      // 1. Get technicians.
      const users = await client.listUsers({ per_page: 200 });
      let candidates = users.data;

      // 2. Filter by territory.
      if (args.territory_id) {
        candidates = candidates.filter((u) => matchesTerritory(u, args.territory_id as string));
      }

      // 3. Filter by skills.
      if (args.required_skills?.length) {
        candidates = candidates.filter((u) => hasSkills(u, args.required_skills as string[]));
      }

      if (candidates.length === 0) {
        return ok(
          { assigned: false, candidateCount: 0 },
          'No technician matched the territory/skill constraints.',
        );
      }

      // 4. Select best match (least-loaded, falling back to first).
      const best = candidates.reduce((a, b) => (loadOf(a) <= loadOf(b) ? a : b));
      const technicianId = String(best.id ?? best.ID ?? '');

      // 5. Assign work order.
      const updated = await client.updateWorkOrder(args.work_order_id, {
        Assigned_To: technicianId,
      });

      return ok(
        {
          assigned: true,
          technician: best,
          workOrder: updated,
          consideredCount: candidates.length,
        },
        `Assigned technician ${displayName(best)} to work order ${args.work_order_id}.`,
      );
    }),
  );

  // --- complete_job ----------------------------------------------------------
  server.registerTool(
    'complete_job',
    {
      title: 'Complete Job',
      description:
        'Close out a job: mark the Service Appointment complete, set the Work Order to ' +
        'Completed, and optionally generate an Invoice from the provided line items. ' +
        'Returns a consolidated summary of everything that was updated.',
      inputSchema: {
        appointment_id: z.string().min(1).describe('Service Appointment to complete.'),
        work_order_id: z.string().min(1).describe('Work Order to close.'),
        company_id: z.string().optional().describe('Company to bill (required if invoicing).'),
        resolution_notes: z.string().optional().describe('Notes recorded on completion.'),
        generate_invoice: z
          .boolean()
          .optional()
          .default(false)
          .describe('Whether to generate an invoice.'),
        line_items: z
          .array(
            z.object({
              name: z.string(),
              quantity: z.number().positive(),
              rate: z.number().nonnegative(),
            }),
          )
          .optional()
          .describe('Invoice line items (used only when generate_invoice is true).'),
      },
    },
    withToolLogging('complete_job', async (args) => {
      const result: Record<string, unknown> = {};

      // 1. Update appointment (complete work blueprint transition).
      result.appointment = await client.completeAppointment(
        args.appointment_id,
        buildRecord({ Resolution_Notes: args.resolution_notes }),
      );

      // 2. Update work order.
      result.workOrder = await client.updateWorkOrder(args.work_order_id, { Status: 'Completed' });

      // 3. Generate invoice (optional).
      if (args.generate_invoice) {
        if (!args.company_id) {
          result.invoice = {
            skipped: true,
            reason: 'company_id is required to generate an invoice.',
          };
        } else {
          const invoiceRecord: FsmRecord = buildRecord({
            Company: args.company_id,
            Work_Order: args.work_order_id,
            Invoiced_Items: args.line_items?.map((item) => ({
              Name: item.name,
              Quantity: item.quantity,
              List_Price: item.rate,
            })),
          });
          result.invoice = await client.createInvoice(invoiceRecord);
        }
      }

      return ok(result, `Completed job for work order ${args.work_order_id}.`);
    }),
  );
}

// --- helpers ----------------------------------------------------------------

function matchesTerritory(user: FsmRecord, territoryId: string): boolean {
  const territory = user.Territory ?? user.territory;
  if (!territory) return false;
  if (typeof territory === 'object') {
    const t = territory as FsmRecord;
    return String(t.id ?? t.ID ?? '') === territoryId || t.name === territoryId;
  }
  return String(territory) === territoryId;
}

function hasSkills(user: FsmRecord, required: string[]): boolean {
  const raw = user.Skills ?? user.skills;
  const skills = Array.isArray(raw)
    ? raw.map((s) => (typeof s === 'string' ? s : String((s as FsmRecord).name ?? '')))
    : typeof raw === 'string'
      ? raw.split(',').map((s) => s.trim())
      : [];
  const normalized = skills.map((s) => s.toLowerCase());
  return required.every((skill) => normalized.includes(skill.toLowerCase()));
}

function loadOf(user: FsmRecord): number {
  const load = user.open_work_orders ?? user.Open_Work_Orders ?? user.workload;
  return typeof load === 'number' ? load : 0;
}

function displayName(user: FsmRecord): string {
  return String(user.full_name ?? user.name ?? user.Name ?? user.email ?? user.id ?? 'unknown');
}
