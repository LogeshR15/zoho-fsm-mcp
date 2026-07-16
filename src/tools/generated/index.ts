import type { ServerContext } from '../shared.js';

/**
 * Placeholder for tools generated automatically from the Zoho FSM OpenAPI spec.
 *
 * A future codegen step will emit `*.generated.ts` files into this folder, each
 * exporting a `register<Module>GeneratedTools(ctx)` function, and this file will
 * call them. Until then it is intentionally a no-op so the rest of the server
 * has a stable extension point.
 *
 * Design contract for generated tools:
 *  - depend only on {@link ServerContext} (server + FSMClient + cache)
 *  - never contain hand-tuned business logic (that belongs in ../intelligent.ts)
 *  - be safe to delete and regenerate wholesale
 */
export function registerGeneratedTools(_ctx: ServerContext): void {
  // No generated tools yet.
}
