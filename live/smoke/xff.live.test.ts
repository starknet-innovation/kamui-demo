// Opt-in, manual: KAMUI_LIVE_XFF=1 bun run test:live
//
// The full forwarded-for spoofing check (does a forged X-Forwarded-For move a client into a fresh
// rate-limit bucket?) needs enough requests to hit the app's limit, which risks Cloud Armor
// banning the caller's IP. That stays a manual post-deploy step (kamui-offchain README, section
// "Post-deploy checks"). This test only sends a handful of requests with forged and malformed
// X-Forwarded-For headers and checks the services answer them normally: no 5xx, no surprise.
// Never enable it in the scheduled workflow.
import { describe, expect, it } from 'vitest';
import { envFlag, KEYCHAIN_URL, PEPPER_URL } from '../lib/env';
import { describe as show, request } from '../lib/http';

const FORGED = ['203.0.113.7', '198.51.100.1, 203.0.113.8', 'not-an-ip', '203.0.113.9, 203.0.113.10, 203.0.113.11'];

describe.skipIf(!envFlag('KAMUI_LIVE_XFF'))('forged X-Forwarded-For (opt-in, manual)', () => {
  it.each([`${KEYCHAIN_URL}/api/live`, `${PEPPER_URL}/health`])('%s answers normally to forged values', async (url) => {
    for (const xff of FORGED) {
      const res = await request(url, { headers: { 'x-forwarded-for': xff } });
      expect(res.status, `X-Forwarded-For: ${xff} -> ${show(res)}`).toBe(200);
    }
  });
});
