// The Cloud Run services must only be reachable through the load balancer (and Cloud Armor).
// Their run.app URLs answering from the internet would bypass the edge rules.
import { describe, expect, it } from 'vitest';
import { envString } from '../lib/env';
import { fetchWithTimeout } from '../lib/http';

const DEFAULT_DIRECT_URLS = [
  'https://kamui-api-sepolia-r3afbjulma-ew.a.run.app/live',
  'https://kamui-keychain-sepolia-r3afbjulma-ew.a.run.app/config.json',
  'https://kamui-pepper-sepolia-7wutzgvpga-ew.a.run.app/health',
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
    // Only Cloud Run's own ingress denial counts: 403, or its 404 HTML page ("Error: Page not
    // found"). Any other status, including 5xx/429 or an app-level 404, means a request got through
    // to the service without the load balancer and Cloud Armor.
    const body = await res.text();
    const denied = res.status === 403 || (res.status === 404 && body.includes('Error: Page not found'));
    expect(denied, `${url} answered HTTP ${res.status}; it must not be reachable directly (expected Cloud Run's 403 or 404 denial page)`).toBe(true);
  });
});
