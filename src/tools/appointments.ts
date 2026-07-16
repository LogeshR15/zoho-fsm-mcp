import { z } from 'zod';
import { ok, withToolLogging } from '../utils/mcp.js';
import { additionalFieldsShape, buildRecord, type ServerContext } from './shared.js';

/**
 * Tools for the FSM **Service Appointments** module — the scheduled visit that
 * assigns a technician and time window to a Work Order.
 */
export function registerAppointmentTools({ server, client }: ServerContext): void {
  server.registerTool(
    'create_appointment',
    {
      title: 'Create Service Appointment',
      description:
        'Create a Service Appointment for a Work Order, optionally assigning a technician ' +
        'and a scheduled start/end time.',
      inputSchema: {
        work_order_id: z.string().min(1).describe('Work Order this appointment belongs to.'),
        summary: z.string().optional().describe('Appointment summary/title.'),
        technician_id: z.string().optional().describe('User ID of the assigned technician.'),
        scheduled_start: z
          .string()
          .optional()
          .describe('Scheduled start (ISO 8601, e.g. 2026-07-20T09:00:00+05:30).'),
        scheduled_end: z.string().optional().describe('Scheduled end (ISO 8601).'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('create_appointment', async (args) => {
      const record = buildRecord(
        {
          Work_Order: args.work_order_id,
          Summary: args.summary,
          Dispatcher: args.technician_id,
          Scheduled_Start_Time: args.scheduled_start,
          Scheduled_End_Time: args.scheduled_end,
        },
        args.additional_fields,
      );
      const created = await client.createAppointment(record);
      return ok(created, 'Created service appointment.');
    }),
  );

  server.registerTool(
    'update_appointment',
    {
      title: 'Update Service Appointment',
      description: 'Update fields on an existing Service Appointment.',
      inputSchema: {
        appointment_id: z.string().min(1).describe('Service Appointment record ID.'),
        summary: z.string().optional(),
        technician_id: z.string().optional(),
        scheduled_start: z.string().optional(),
        scheduled_end: z.string().optional(),
        status: z.string().optional(),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('update_appointment', async (args) => {
      const record = buildRecord(
        {
          Summary: args.summary,
          Dispatcher: args.technician_id,
          Scheduled_Start_Time: args.scheduled_start,
          Scheduled_End_Time: args.scheduled_end,
          Status: args.status,
        },
        args.additional_fields,
      );
      const updated = await client.updateAppointment(args.appointment_id, record);
      return ok(updated, `Updated appointment ${args.appointment_id}.`);
    }),
  );

  server.registerTool(
    'schedule_appointment',
    {
      title: 'Schedule Service Appointment',
      description:
        'Run the "schedule" blueprint transition on a Service Appointment, assigning a ' +
        'technician and a confirmed time window. Use this instead of update_appointment ' +
        'when you want to formally move the appointment into the Scheduled state.',
      inputSchema: {
        appointment_id: z.string().min(1).describe('Service Appointment record ID.'),
        technician_id: z.string().min(1).describe('User ID of the technician to assign.'),
        scheduled_start: z.string().min(1).describe('Confirmed start time (ISO 8601).'),
        scheduled_end: z.string().min(1).describe('Confirmed end time (ISO 8601).'),
        ...additionalFieldsShape,
      },
    },
    withToolLogging('schedule_appointment', async (args) => {
      const payload = buildRecord(
        {
          Dispatcher: args.technician_id,
          Scheduled_Start_Time: args.scheduled_start,
          Scheduled_End_Time: args.scheduled_end,
        },
        args.additional_fields,
      );
      const result = await client.scheduleAppointment(args.appointment_id, payload);
      return ok(result, `Scheduled appointment ${args.appointment_id}.`);
    }),
  );
}
