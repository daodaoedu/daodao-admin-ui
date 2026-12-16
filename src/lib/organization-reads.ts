// Admin nginx shares 20 requests/s and a burst of 100 across the whole app.
// Leave room for navigation and writes when a list, search and refresh overlap.
const BURST = 64
const STEP_MS = 60
const nextRead = new WeakMap<object, number>()

export async function waitForOrganizationRead(client: object, signal: AbortSignal) {
  signal.throwIfAborted()
  const now = Date.now()
  const slot = Math.max(now - (BURST - 1) * STEP_MS, nextRead.get(client) ?? 0)
  nextRead.set(client, slot + STEP_MS)
  if (slot > now) {
    await new Promise<void>((resolve) => setTimeout(resolve, slot - now))
    signal.throwIfAborted()
  }
}
