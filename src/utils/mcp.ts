import { logger } from './logger.js';
import { toFsmError } from './errors.js';

/**
 * The shape the MCP SDK expects a tool handler to return. The index signature
 * matches the SDK's `CallToolResult` (which allows arbitrary extra keys).
 */
export interface ToolResult {
  [key: string]: unknown;
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
  structuredContent?: Record<string, unknown>;
}

/** Builds a successful tool result, embedding structured data as pretty JSON. */
export function ok(data: unknown, summary?: string): ToolResult {
  const text = summary
    ? `${summary}\n\n${JSON.stringify(data, null, 2)}`
    : JSON.stringify(data, null, 2);
  return {
    content: [{ type: 'text', text }],
    structuredContent: isRecord(data) ? data : { result: data },
  };
}

/** Builds an error tool result from any thrown value. */
export function fail(error: unknown): ToolResult {
  const fsmError = toFsmError(error);
  const payload = {
    error: true,
    status: fsmError.status,
    code: fsmError.code,
    retryable: fsmError.retryable,
    message: fsmError.message,
    details: fsmError.details,
  };
  return {
    content: [{ type: 'text', text: fsmError.toUserMessage() }],
    isError: true,
    structuredContent: payload,
  };
}

/**
 * Wraps a tool handler with structured logging (call name, duration, outcome)
 * and centralized error handling so every tool behaves consistently.
 */
export function withToolLogging<Args>(
  toolName: string,
  handler: (args: Args) => Promise<ToolResult>,
): (args: Args) => Promise<ToolResult> {
  return async (args: Args): Promise<ToolResult> => {
    const start = Date.now();
    logger.info('tool.call', { tool: toolName, args });
    try {
      const result = await handler(args);
      logger.info('tool.done', {
        tool: toolName,
        durationMs: Date.now() - start,
        isError: result.isError ?? false,
      });
      return result;
    } catch (error) {
      const fsmError = toFsmError(error);
      logger.error('tool.error', {
        tool: toolName,
        durationMs: Date.now() - start,
        status: fsmError.status,
        code: fsmError.code,
        message: fsmError.message,
      });
      return fail(fsmError);
    }
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
