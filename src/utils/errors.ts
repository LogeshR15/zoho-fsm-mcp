import { AxiosError } from 'axios';

/**
 * A normalized error surfaced by the FSM client. Every failure — network,
 * HTTP, or Zoho API-level — is converted into one of these so tools can render
 * a consistent, user-friendly MCP response.
 */
export class FsmError extends Error {
  /** HTTP status code, or 0 for network/timeout errors. */
  readonly status: number;
  /** Zoho error code, when available (e.g. INVALID_DATA, MANDATORY_NOT_FOUND). */
  readonly code?: string;
  /** Whether the operation may succeed if retried. */
  readonly retryable: boolean;
  /** Field-level validation details from the Zoho API, when present. */
  readonly details?: unknown;

  constructor(params: {
    message: string;
    status: number;
    code?: string;
    retryable?: boolean;
    details?: unknown;
  }) {
    super(params.message);
    this.name = 'FsmError';
    this.status = params.status;
    this.code = params.code;
    this.retryable = params.retryable ?? false;
    this.details = params.details;
  }

  /** Renders a compact, human-readable summary for MCP tool responses. */
  toUserMessage(): string {
    const parts = [`Zoho FSM API error (HTTP ${this.status || 'network'})`];
    if (this.code) parts.push(`code: ${this.code}`);
    parts.push(this.message);
    return parts.join(' — ');
  }
}

/** HTTP statuses that are worth retrying automatically. */
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

/**
 * Converts any thrown value (Axios error, plain Error, etc.) into an FsmError.
 */
export function toFsmError(error: unknown): FsmError {
  if (error instanceof FsmError) return error;

  if (isAxiosError(error)) {
    // No response => network failure or timeout.
    if (!error.response) {
      const isTimeout = error.code === 'ECONNABORTED' || /timeout/i.test(error.message);
      return new FsmError({
        message: isTimeout
          ? 'Request to Zoho FSM timed out.'
          : `Network error contacting Zoho FSM: ${error.message}`,
        status: 0,
        code: error.code,
        retryable: true,
      });
    }

    const status = error.response.status;
    const body = error.response.data as ZohoErrorBody | undefined;
    const { message, code, details } = extractZohoError(body, status);

    return new FsmError({
      message,
      status,
      code,
      details,
      retryable: RETRYABLE_STATUSES.has(status),
    });
  }

  if (error instanceof Error) {
    return new FsmError({ message: error.message, status: 0, retryable: false });
  }

  return new FsmError({ message: String(error), status: 0, retryable: false });
}

interface ZohoErrorBody {
  code?: string;
  message?: string;
  details?: unknown;
  // The CRM-style bulk API returns a `data` array whose entries carry codes.
  data?: Array<{ code?: string; message?: string; details?: unknown; status?: string }>;
}

function extractZohoError(
  body: ZohoErrorBody | undefined,
  status: number,
): { message: string; code?: string; details?: unknown } {
  if (!body) {
    return { message: httpStatusText(status) };
  }

  // Bulk/record-level errors, e.g. { data: [{ code, message, details }] }
  const failed = body.data?.find((d) => d.status === 'error') ?? body.data?.[0];
  if (failed?.message) {
    return { message: failed.message, code: failed.code, details: failed.details };
  }

  if (body.message) {
    return { message: body.message, code: body.code, details: body.details };
  }

  return { message: httpStatusText(status), code: body.code };
}

function httpStatusText(status: number): string {
  const map: Record<number, string> = {
    400: 'Bad request — check your input fields.',
    401: 'Unauthorized — the access token is invalid or expired.',
    403: 'Forbidden — your OAuth scopes may be insufficient.',
    404: 'Not found — the record or module does not exist.',
    429: 'Rate limited — too many requests.',
    500: 'Zoho FSM internal server error.',
    502: 'Bad gateway from Zoho FSM.',
    503: 'Zoho FSM service unavailable.',
    504: 'Gateway timeout from Zoho FSM.',
  };
  return map[status] ?? `Unexpected HTTP status ${status}.`;
}

function isAxiosError(error: unknown): error is AxiosError {
  return Boolean(error) && (error as AxiosError).isAxiosError === true;
}
