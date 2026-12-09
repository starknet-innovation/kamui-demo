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
    let status: number;
    try {
      status = (await fetchWithTimeout(url)).status;
    } catch {
      return; // refused at the connection level: as good as a 403
    }
    // 403/404 are the expected answers. Anything below 400 (a 2xx, or a redirect somewhere)
    // means the service answered without going through the load balancer.
    expect(status, `${url} answered HTTP ${status}; it must not be reachable directly (expected 403/404)`).toBeGreaterThanOrEqual(400);
  });
});
