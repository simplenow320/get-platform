import { EventEmitter } from "node:events";

/**
 * In-memory pub/sub for live content updates.
 *
 * When published content changes for a project (admin save, auto-published
 * client edit, or a draft being published), we emit an event so any SDK
 * instances holding an open SSE connection can apply the new value to the
 * DOM at runtime — no rebuild or redeploy of the customer's app required.
 *
 * Single-process by design: this API runs as one instance. If it is ever
 * scaled horizontally, replace this with Postgres LISTEN/NOTIFY — the SDK
 * contract (SSE + polling fallback) does not change.
 */

export type ContentUpdateEvent = {
  projectId: number;
  /** Field labels whose published values changed. */
  labels: string[];
  at: string;
};

const emitter = new EventEmitter();
// Many customer tabs may be open at once; don't warn on fan-out.
emitter.setMaxListeners(0);

function channel(projectId: number): string {
  return `content:${projectId}`;
}

/** Notify all connected SDK instances of a published-content change. */
export function publishContentUpdate(projectId: number, labels: string[]): void {
  if (labels.length === 0) return;
  const event: ContentUpdateEvent = { projectId, labels, at: new Date().toISOString() };
  emitter.emit(channel(projectId), event);
}

/** Subscribe to a project's content updates. Returns an unsubscribe fn. */
export function subscribeContentUpdates(
  projectId: number,
  listener: (event: ContentUpdateEvent) => void,
): () => void {
  const ch = channel(projectId);
  emitter.on(ch, listener);
  return () => emitter.off(ch, listener);
}
