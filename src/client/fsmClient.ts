import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import type { AppConfig } from '../utils/config.js';
import { OAuthManager } from '../auth/oauth.js';
import { logger } from '../utils/logger.js';
import { FsmError, toFsmError } from '../utils/errors.js';
import type {
  ActionResult,
  FsmModule,
  FsmRecord,
  ListParams,
  ListResponse,
  WriteResponse,
} from './types.js';

/**
 * The single point of contact with the Zoho FSM REST API.
 *
 * Responsibilities:
 *  - inject the OAuth access token on every request
 *  - transparently refresh the token and retry once on a 401
 *  - retry transient failures (429/5xx/network) with exponential backoff
 *  - normalize every error into an {@link FsmError}
 *
 * All HTTP communication in the project happens here; tools and resources only
 * ever call the typed methods below.
 */
export class FSMClient {
  private readonly http: AxiosInstance;
  private readonly oauth: OAuthManager;

  constructor(private readonly config: AppConfig) {
    this.oauth = new OAuthManager(config);
    this.http = axios.create({
      baseURL: config.apiBaseUrl,
      timeout: config.timeoutMs,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ----- Generic HTTP core ---------------------------------------------------

  /**
   * Executes an authenticated request with token refresh + retry logic.
   * `retriedAuth` prevents infinite 401 loops.
   */
  private async request<T>(
    config: AxiosRequestConfig,
    attempt = 0,
    retriedAuth = false,
  ): Promise<T> {
    const token = await this.oauth.getAccessToken(retriedAuth);
    const start = Date.now();

    try {
      logger.debug('fsm.request', {
        method: config.method,
        url: config.url,
        params: config.params,
      });

      const response = await this.http.request<T>({
        ...config,
        headers: {
          ...config.headers,
          Authorization: `Zoho-oauthtoken ${token}`,
        },
      });

      logger.debug('fsm.response', {
        method: config.method,
        url: config.url,
        status: response.status,
        durationMs: Date.now() - start,
      });
      return response.data;
    } catch (error) {
      const fsmError = toFsmError(error);

      // A 401 usually means the token expired early — refresh once and retry.
      if (fsmError.status === 401 && !retriedAuth) {
        logger.warn('fsm.auth.retry', { url: config.url });
        return this.request<T>(config, attempt, true);
      }

      // Retry transient errors with exponential backoff.
      if (fsmError.retryable && attempt < this.config.maxRetries) {
        const delayMs = this.backoffDelay(attempt);
        logger.warn('fsm.retry', {
          url: config.url,
          attempt: attempt + 1,
          maxRetries: this.config.maxRetries,
          delayMs,
          status: fsmError.status,
        });
        await sleep(delayMs);
        return this.request<T>(config, attempt + 1, retriedAuth);
      }

      throw fsmError;
    }
  }

  private backoffDelay(attempt: number): number {
    // Exponential backoff with jitter, capped at 8s. attempt is 0-indexed.
    const base = Math.min(8_000, 500 * 2 ** attempt);
    const jitter = base * 0.25;
    // Deterministic-enough jitter without Math.random dependency.
    return Math.round(base - jitter + ((Date.now() % 1000) / 1000) * jitter * 2);
  }

  // ----- Generic module operations ------------------------------------------
  // These keep per-module code DRY; named helpers below simply delegate here.

  async list<T = FsmRecord>(module: FsmModule, params?: ListParams): Promise<ListResponse<T>> {
    const data = await this.request<ListResponse<T> | undefined>({
      method: 'GET',
      url: `/${module}`,
      params,
    });
    return data ?? { data: [] };
  }

  async get<T = FsmRecord>(module: FsmModule, id: string, params?: ListParams): Promise<T | null> {
    const data = await this.request<ListResponse<T> | undefined>({
      method: 'GET',
      url: `/${module}/${encodeURIComponent(id)}`,
      params,
    });
    return data?.data?.[0] ?? null;
  }

  /**
   * Full-text/criteria search. Zoho supports `criteria`, `word`, `email`, and
   * `phone` query parameters on the `/search` sub-resource.
   */
  async search<T = FsmRecord>(
    module: FsmModule,
    query: { criteria?: string; word?: string; email?: string; phone?: string } & ListParams,
  ): Promise<ListResponse<T>> {
    const data = await this.request<ListResponse<T> | undefined>({
      method: 'GET',
      url: `/${module}/search`,
      params: query,
    });
    return data ?? { data: [] };
  }

  async create(module: FsmModule, record: FsmRecord): Promise<FsmRecord> {
    const response = await this.request<WriteResponse>({
      method: 'POST',
      url: `/${module}`,
      data: { data: [record] },
    });
    return this.unwrapWrite(response, module, 'create');
  }

  async update(module: FsmModule, id: string, record: FsmRecord): Promise<FsmRecord> {
    const response = await this.request<WriteResponse>({
      method: 'PUT',
      url: `/${module}/${encodeURIComponent(id)}`,
      data: { data: [record] },
    });
    return this.unwrapWrite(response, module, 'update');
  }

  async delete(module: FsmModule, id: string): Promise<FsmRecord> {
    const response = await this.request<WriteResponse>({
      method: 'DELETE',
      url: `/${module}/${encodeURIComponent(id)}`,
    });
    return this.unwrapWrite(response, module, 'delete');
  }

  /**
   * Invokes a blueprint transition/action on a record, e.g. scheduling or
   * completing a service appointment:
   *   PUT /{module}/{id}/actions/{action}
   */
  async action(
    module: FsmModule,
    id: string,
    action: string,
    payload?: FsmRecord,
  ): Promise<ActionResult> {
    const response = await this.request<{ data?: ActionResult[] }>({
      method: 'PUT',
      url: `/${module}/${encodeURIComponent(id)}/actions/${action}`,
      data: payload ? { data: [payload] } : undefined,
    });
    const result = response.data?.[0];
    if (result && result.status === 'error') {
      throw new FsmError({
        message: result.message ?? `Action "${action}" failed.`,
        status: 400,
        code: result.code,
        details: result.details,
      });
    }
    return result ?? {};
  }

  /**
   * Validates a bulk write response and returns the record details, throwing a
   * descriptive FsmError when Zoho reports a record-level failure.
   */
  private unwrapWrite(response: WriteResponse, module: FsmModule, op: string): FsmRecord {
    const first = response.data?.[0];
    if (!first) {
      throw new FsmError({
        message: `Empty response from Zoho FSM ${op} on ${module}.`,
        status: 502,
        retryable: true,
      });
    }
    if (first.status === 'error') {
      throw new FsmError({
        message: first.message ?? `Failed to ${op} ${module} record.`,
        status: 400,
        code: first.code,
        details: first.details,
      });
    }
    return first.details ?? {};
  }

  // ----- Named, discoverable convenience methods ----------------------------
  // Requests
  createRequest(record: FsmRecord) {
    return this.create('Requests', record);
  }
  updateRequest(id: string, record: FsmRecord) {
    return this.update('Requests', id, record);
  }
  getRequest(id: string) {
    return this.get('Requests', id);
  }
  listRequests(params?: ListParams) {
    return this.list('Requests', params);
  }
  searchRequests(criteria: string, params?: ListParams) {
    return this.search('Requests', { criteria, ...params });
  }

  // Work Orders
  createWorkOrder(record: FsmRecord) {
    return this.create('Work_Orders', record);
  }
  updateWorkOrder(id: string, record: FsmRecord) {
    return this.update('Work_Orders', id, record);
  }
  getWorkOrder(id: string) {
    return this.get('Work_Orders', id);
  }
  listWorkOrders(params?: ListParams) {
    return this.list('Work_Orders', params);
  }
  searchWorkOrders(criteria: string, params?: ListParams) {
    return this.search('Work_Orders', { criteria, ...params });
  }

  // Appointments (Service Appointments)
  createAppointment(record: FsmRecord) {
    return this.create('Service_Appointments', record);
  }
  updateAppointment(id: string, record: FsmRecord) {
    return this.update('Service_Appointments', id, record);
  }
  getAppointment(id: string) {
    return this.get('Service_Appointments', id);
  }
  listAppointments(params?: ListParams) {
    return this.list('Service_Appointments', params);
  }
  /** Runs the "schedule" blueprint transition on an appointment. */
  scheduleAppointment(id: string, payload: FsmRecord) {
    return this.action('Service_Appointments', id, 'schedule', payload);
  }
  /** Runs the "complete work" blueprint transition on an appointment. */
  completeAppointment(id: string, payload?: FsmRecord) {
    return this.action('Service_Appointments', id, 'complete', payload);
  }

  // Estimates & Invoices
  createEstimate(record: FsmRecord) {
    return this.create('Estimates', record);
  }
  createInvoice(record: FsmRecord) {
    return this.create('Invoices', record);
  }
  getInvoice(id: string) {
    return this.get('Invoices', id);
  }
  markInvoicePaid(id: string) {
    return this.update('Invoices', id, { Status: 'Paid' });
  }

  // Contacts
  createContact(record: FsmRecord) {
    return this.create('Contacts', record);
  }
  searchContacts(query: { criteria?: string; word?: string; email?: string; phone?: string }) {
    return this.search('Contacts', query);
  }

  // Companies
  createCompany(record: FsmRecord) {
    return this.create('Companies', record);
  }
  searchCompanies(query: { criteria?: string; word?: string }) {
    return this.search('Companies', query);
  }

  // Users
  async listUsers(params?: ListParams): Promise<ListResponse> {
    const data = await this.request<{ users?: FsmRecord[] } & ListResponse>({
      method: 'GET',
      url: '/users',
      params,
    });
    // The users endpoint returns `{ users: [...] }` rather than `{ data: [...] }`.
    return { data: data.users ?? data.data ?? [], info: data.info };
  }
  async getUser(id: string): Promise<FsmRecord | null> {
    const data = await this.request<{ users?: FsmRecord[] }>({
      method: 'GET',
      url: `/users/${encodeURIComponent(id)}`,
    });
    return data.users?.[0] ?? null;
  }

  // Assets
  createAsset(record: FsmRecord) {
    return this.create('Assets', record);
  }
  updateAsset(id: string, record: FsmRecord) {
    return this.update('Assets', id, record);
  }
  getAsset(id: string) {
    return this.get('Assets', id);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
