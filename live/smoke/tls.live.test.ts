// Both public hosts present a valid certificate that is not about to expire.
import { connect, type PeerCertificate } from 'node:tls';
import { describe, expect, it } from 'vitest';
import { envNumber, KEYCHAIN_URL, PEPPER_URL } from '../lib/env';

const MIN_DAYS = envNumber('KAMUI_TLS_MIN_DAYS', 14);
const DAY_MS = 24 * 60 * 60 * 1000;

function peerCertificate(host: string, port: number): Promise<PeerCertificate> {
  return new Promise((resolve, reject) => {
    // rejectUnauthorized (the default) makes an invalid or mismatched certificate fail here.
    const socket = connect({ host, port, servername: host, timeout: 15_000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve(cert);
    });
    socket.on('timeout', () => socket.destroy(new Error(`TLS connect to ${host}:${port} timed out`)));
    socket.on('error', reject);
  });
}

describe(`TLS certificates expire more than ${MIN_DAYS} days from now`, () => {
  it.each([KEYCHAIN_URL, PEPPER_URL])('%s', async (base) => {
    const url = new URL(base);
    const cert = await peerCertificate(url.hostname, Number(url.port || 443));
    const expires = new Date(cert.valid_to);
    const daysLeft = (expires.getTime() - Date.now()) / DAY_MS;
    expect(Number.isNaN(daysLeft), `${url.hostname}: unreadable certificate expiry "${cert.valid_to}"`).toBe(false);
    expect(daysLeft, `${url.hostname}: certificate expires ${expires.toISOString()} (${daysLeft.toFixed(1)} days left)`).toBeGreaterThan(MIN_DAYS);
  });
});
