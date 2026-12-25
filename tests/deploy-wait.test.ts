import { describe, expect, it } from 'vitest';
import { waitForDeploy } from '../live/lib/deploy-wait';

const MIN = 60_000;

/** Answers `statuses` in order, repeating the last, on a fake clock. */
function run(statuses: (number | Error)[], maxMs = 12 * MIN) {
  let clock = 0;
  let probes = 0;
  const result = waitForDeploy({
    probe: async () => {
      const answer = statuses[Math.min(probes++, statuses.length - 1)]!;
      if (answer instanceof Error) throw answer;
      return answer;
    },
    maxMs,
    sleep: async (ms) => { clock += ms; },
    now: () => clock,
    log: () => {},
  });
  return result.then((outcome) => ({ outcome, clock, probes }));
}

describe('waitForDeploy', () => {
  it('does not wait when the API is open', async () => {
    expect(await run([200])).toEqual({ outcome: 'open', clock: 0, probes: 1 });
  });

  it('waits through 403 and 503, then wants two open answers in a row', async () => {
    expect(await run([403, 503, 200, 403, 200, 200])).toEqual({ outcome: 'open', clock: 75_000, probes: 6 });
  });

  it('gives up on a closure longer than a deploy', async () => {
    expect(await run([403])).toMatchObject({ outcome: 'timeout', clock: 12 * MIN });
  });

  it('does not wait on other errors, which are not a deploy', async () => {
    expect(await run([500])).toMatchObject({ outcome: 'open', clock: 0 });
    expect(await run([new Error('refused')])).toMatchObject({ outcome: 'error', clock: 0 });
  });

  it('does not wait when the limit is 0', async () => {
    expect(await run([403], 0)).toMatchObject({ outcome: 'timeout', clock: 0, probes: 1 });
  });
});
