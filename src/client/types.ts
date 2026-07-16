/**
 * Shared types for the Zoho FSM REST client.
 *
 * The FSM API follows the Zoho CRM convention: write operations wrap payloads
 * in a top-level `data` array, and responses return a `data` array whose
 * entries contain either the created/updated record `details` or an error.
 */

/** An arbitrary FSM record — modules are dynamic, so fields are open-ended. */
export type FsmRecord = Record<string, unknown>;

/** Canonical FSM module API names as used in REST URLs. */
export const FSM_MODULES = {
  requests: 'Requests',
  workOrders: 'Work_Orders',
  appointments: 'Service_Appointments',
  contacts: 'Contacts',
  companies: 'Companies',
  estimates: 'Estimates',
  invoices: 'Invoices',
  assets: 'Assets',
  territories: 'Territories',
  services: 'Services',
  parts: 'Parts',
} as const;

export type FsmModule = (typeof FSM_MODULES)[keyof typeof FSM_MODULES];

/** Common query parameters for list/search operations. */
export interface ListParams {
  page?: number;
  per_page?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  fields?: string;
}

/** Envelope returned by list/search endpoints. */
export interface ListResponse<T = FsmRecord> {
  data: T[];
  info?: {
    page?: number;
    per_page?: number;
    count?: number;
    more_records?: boolean;
  };
}

/** Per-record result inside a write response. */
export interface WriteRecordResult {
  code?: string;
  status?: 'success' | 'error';
  message?: string;
  details?: FsmRecord;
}

export interface WriteResponse {
  data: WriteRecordResult[];
}

/** Result of a blueprint/action transition (e.g. schedule, complete work). */
export interface ActionResult {
  code?: string;
  status?: string;
  message?: string;
  details?: FsmRecord;
}
