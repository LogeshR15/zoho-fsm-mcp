import type { ServerContext } from './shared.js';
import { registerRequestTools } from './requests.js';
import { registerWorkOrderTools } from './workOrders.js';
import { registerAppointmentTools } from './appointments.js';
import { registerContactTools } from './contacts.js';
import { registerCompanyTools } from './companies.js';
import { registerInvoiceTools } from './invoices.js';
import { registerEstimateTools } from './estimates.js';
import { registerAssetTools } from './assets.js';
import { registerUserTools } from './users.js';
import { registerIntelligentTools } from './intelligent.js';
import { registerGeneratedTools } from './generated/index.js';

/**
 * Registers every tool with the MCP server. Ordering is cosmetic; tool names
 * are the stable identifiers clients use.
 *
 * Manually authored tools come first, then any auto-generated tools (currently
 * a no-op placeholder) so hand-written intelligent tools always take priority.
 */
export function registerAllTools(ctx: ServerContext): void {
  // --- Module (API-wrapper) tools ---
  registerRequestTools(ctx);
  registerWorkOrderTools(ctx);
  registerAppointmentTools(ctx);
  registerContactTools(ctx);
  registerCompanyTools(ctx);
  registerInvoiceTools(ctx);
  registerEstimateTools(ctx);
  registerAssetTools(ctx);
  registerUserTools(ctx);

  // --- AI-oriented workflow tools ---
  registerIntelligentTools(ctx);

  // --- Auto-generated tools (from OpenAPI, when present) ---
  registerGeneratedTools(ctx);
}
