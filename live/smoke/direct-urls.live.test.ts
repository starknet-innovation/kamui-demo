// The Cloud Run services must only be reachable through the load balancer (and Cloud Armor).
// Their run.app URLs answering from the internet would bypass the edge rules.
import { describe, expect, it } from 'vitest';
import { envString } from '../lib/env';
import { fetchWithTimeout } from '../lib/http';

const DEFAULT_DIRECT_URLS = [
  'https://kamui-api-sepolia-q7yos6d6pq-ew.a.run.app/live',
  'https://kamui-keychain-sepolia-q7yos6d6pq-ew.a.run.app/config.json',
  'https://kamui-pepper-sepolia-qeflv24oya-ew.a.run.app/health',
];

/** `KAMUI_DIRECT_URLS` (comma-separated) replaces the Sepolia run.app URLs. */
const DIRECT_URLS = envString('KAMUI_DIRECT_URLS')?.split(',').map((url) => url.trim()).filter(Boolean) ?? DEFAULT_DIRECT_URLS;

describe('direct Cloud Run URLs are not reachable from the internet', () => {
  it.each(DIRECT_URLS)('%s', async (url) => {
    let res: Response;
    try {
      res = await fetchWithTimeout(url);
    } catch {
      return; // refused at the connection level: as good as a 403
    }
    // Only Cloud Run's own ingress denial counts: 403, or a 404 that is either its HTML page
    // ("Error: Page not found") or empty. Since the move to the new Sepolia projects (Dec 2026),
    // Cloud Run answers a refused direct request with an empty 404, and those requests never
    // appear in the service's request log. The services' own 404s always have a body (JSON from
    // the API and pepper, text from the keychain). Any other status, including 5xx/429 or a 404
    // with an app body, means a request got through without the load balancer and Cloud Armor.
    const body = await res.text();
    const denied = res.status === 403 || (res.status === 404 && (body.includes('Error: Page not found') || body.trim() === ''));
    expect(denied, `${url} answered HTTP ${res.status}; it must not be reachable directly (expected Cloud Run's 403 or 404 denial page)`).toBe(true);
  });
});
