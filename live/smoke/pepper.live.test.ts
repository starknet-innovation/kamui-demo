// The pepper service: health, and its origin allowlist.
import { describe, expect, it } from 'vitest';
import { PEPPER_URL } from '../lib/env';
import { describe as show, request } from '../lib/http';

describe(`pepper ${PEPPER_URL}`, () => {
  it('GET /health answers 200', async () => {
    const res = await request(`${PEPPER_URL}/health`);
    expect(res.status, show(res)).toBe(200);
    expect(res.json, show(res)).toEqual({ status: 'ok' });
  });

  it('refuses POST /v1/pepper from an origin that is not allowlisted', async () => {
    // Same route and content type as the SDK's fetchPepper (vendor/kamui-sdk/src/login.ts), with
    // an empty body: no token, no key proof. The service checks the Origin before it reads the
    // body, so the answer must be ORIGIN_NOT_ALLOWED. Any other error (for example a complaint
    // about the missing jwt) would mean the request got past the origin check and was processed.
    const res = await request(`${PEPPER_URL}/v1/pepper`, {
      method: 'POST',
      headers: { origin: 'https://example.com', 'content-type': 'application/json' },
      body: '{}',
    });
    expect(res.status, `expected a 403 refusal: ${show(res)}`).toBe(403);
    expect(res.json, `expected the origin check to refuse first: ${show(res)}`).toEqual({ error: 'ORIGIN_NOT_ALLOWED' });
    expect(res.headers.get('access-control-allow-origin'), 'must not grant CORS to the refused origin').toBeNull();
  });
});
