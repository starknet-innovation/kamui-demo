// The hosted keychain: its public config, the API's health endpoints, and the metrics block.
import { beforeAll, describe, expect, it } from 'vitest';
import { KEYCHAIN_URL, PEPPER_URL } from '../lib/env';
import { describe as show, request, type HttpResult } from '../lib/http';
import { normaliseHex } from '../lib/rpc';
import { EXPECTED } from './expected';
import { findSecretLookingFields } from './secrets';

describe(`keychain ${KEYCHAIN_URL}/config.json`, () => {
  let res: HttpResult;
  let config: Record<string, unknown>;

  beforeAll(async () => {
    res = await request(`${KEYCHAIN_URL}/config.json`);
    config = (res.json ?? {}) as Record<string, unknown>;
  });

  it('answers 200 with a JSON object', () => {
    expect(res.status, show(res)).toBe(200);
    expect(typeof res.json === 'object' && res.json !== null && !Array.isArray(res.json), `not a JSON object: ${show(res)}`).toBe(true);
  });

  it('has exactly the reviewed set of keys', () => {
    expect(Object.keys(config).sort(), 'config.json keys changed: review any new key for private data, then update live/smoke/expected.ts').toEqual(
      [...EXPECTED.configKeys].sort(),
    );
  });

  it('publishes the expected account class, registry and pepper service', () => {
    expect(typeof config.classHash, 'classHash is not a string').toBe('string');
    expect(normaliseHex(config.classHash as string), 'classHash is not the expected account class').toBe(normaliseHex(EXPECTED.accountClassHash));
    expect(typeof config.jwkRegistry, 'jwkRegistry is not a string').toBe('string');
    expect(normaliseHex(config.jwkRegistry as string), 'jwkRegistry is not the expected registry').toBe(normaliseHex(EXPECTED.jwkRegistry));
    expect(config.pepperUrl, 'pepperUrl differs from the pepper service under test').toBe(PEPPER_URL);
  });

  it('contains nothing that looks private', () => {
    expect(findSecretLookingFields(config), 'config.json has fields that look private').toEqual([]);
    // Match the reviewed addresses without printing unexpected values in the CI log.
    const { sweepTokens } = config;
    const expectedTokens = [EXPECTED.strkToken, EXPECTED.ethToken];
    const reviewedTokens = Array.isArray(sweepTokens)
      && sweepTokens.length === expectedTokens.length
      && expectedTokens.every((address) => sweepTokens.includes(address));
    expect(reviewedTokens, 'sweepTokens differs from the reviewed Sepolia STRK and ETH addresses').toBe(true);
  });
});

describe(`keychain API ${KEYCHAIN_URL}/api`, () => {
  it('GET /api/health/api reports a healthy Sepolia API', async () => {
    const res = await request(`${KEYCHAIN_URL}/api/health/api`);
    expect(res.status, show(res)).toBe(200);
    const body = res.json as Record<string, unknown>;
    expect(body, show(res)).toMatchObject({ ok: true, chain: EXPECTED.chain, deploys: true, pepper_service: true });
    // These can legitimately change with configuration; only their shape is checked.
    expect(typeof body.sponsor, `sponsor should be a boolean: ${show(res)}`).toBe('boolean');
    expect(typeof body.proving, `proving should be a string: ${show(res)}`).toBe('string');
  });

  it('GET /api/live answers {"ok":true}', async () => {
    const res = await request(`${KEYCHAIN_URL}/api/live`);
    expect(res.status, show(res)).toBe(200);
    expect(res.json, show(res)).toEqual({ ok: true });
  });

  it('GET /api/metrics is blocked at the edge (404)', async () => {
    const res = await request(`${KEYCHAIN_URL}/api/metrics`);
    expect(res.status, `metrics must not be public: ${show(res)}`).toBe(404);
  });
});
