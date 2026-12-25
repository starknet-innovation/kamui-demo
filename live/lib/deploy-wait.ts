// Waits out a deploy of the hosted API. A deploy closes the API for a few minutes: every request
// is answered 403 (or 503) until it is done. A longer closure is an outage: the wait gives up and
// the checks run and fail as usual.

export type DeployWait = {
  /** The HTTP status of the API now. A rejection ends the wait: the checks report it. */
  probe: () => Promise<number>;
  maxMs: number;
  intervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  log?: (line: string) => void;
};

const isClosed = (status: number) => status === 403 || status === 503;

/**
 * Resolves 'open' at once when the API is not closed. After a closure it wants two open answers
 * in a row, since the first ones can alternate with 403. Resolves 'timeout' after `maxMs`.
 */
export async function waitForDeploy({
  probe,
  maxMs,
  intervalMs = 15_000,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
  log = console.log,
}: DeployWait): Promise<'open' | 'timeout' | 'error'> {
  const start = now();
  let waited = false;
  let openInARow = 0;
  for (;;) {
    let status: number;
    try {
      status = await probe();
    } catch {
      return 'error';
    }
    openInARow = isClosed(status) ? 0 : openInARow + 1;
    if (openInARow >= (waited ? 2 : 1)) {
      if (waited) log(`The API is open again after ${Math.round((now() - start) / 1000)} s.`);
      return 'open';
    }
    if (now() - start + intervalMs > maxMs) {
      if (maxMs > 0) log(`The API still answers HTTP ${status} after ${Math.round((now() - start) / 1000)} s: too long for a deploy, running the checks.`);
      return 'timeout';
    }
    if (!waited) log(`The API answers HTTP ${status}, as it does during a deploy. Waiting up to ${Math.round(maxMs / 60_000)} min.`);
    waited = true;
    await sleep(intervalMs);
  }
}
