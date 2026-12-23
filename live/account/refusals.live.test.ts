// Tier 2, no account needed: requests the live API must refuse, and refuse before it spends.
//
// Every request here is refused by a check that runs before any fee estimate, budget debit or
// send (kamui services/backend/src/services/recovery/wallet-sponsor.ts `parseWalletManagement`
// and `fundWalletManagement`, recovery/sponsor.ts `sponsorOutsideExecution`, registry/registry.ts
// `authorise`). Nothing here could be accepted even if a check were missing: the accounts named
// are random, undeployed addresses and the signatures come from throwaway keys.
import { beforeAll, describe, expect, it } from 'vitest';
import { randomFelt, signHash } from '@kamui/sdk';
import { STRK } from './env';
import { assertSepolia, harmlessRevoke, now, post, randomAddress, rawOutsideCalldata, show, strangerSignature, strkTransfer, toHex, type ApiAnswer } from './wire';

const refused = (answer: ApiAnswer, status: number, error: string) => {
  expect(answer.transactionHash, `a transaction was sent: ${show(answer)}`).toBeUndefined();
  expect({ status: answer.status, error: answer.error }, show(answer)).toEqual({ status, error });
};

beforeAll(async () => {
  await assertSepolia();
});

describe('/sponsor (app sponsorship) without app credentials', () => {
  // App sponsorship is off in the live funding policy, and anonymous sponsorship is never on:
  // the credential check is the first thing after the body's shape (sponsor.ts, funding.ts).
  const body = () => ({
    account: randomAddress(),
    calldata: rawOutsideCalldata({ executeBefore: now() + 300, calls: [strkTransfer(STRK)], signature: strangerSignature() }),
  });

  it('is refused with no credentials', async () => {
    refused(await post('/sponsor', body()), 403, 'APP_AUTH_REQUIRED');
  });

  it('is refused with a made-up app key and token', async () => {
    const headers = { 'x-kamui-app-key': `e2e-${randomFelt().slice(2, 30)}`, 'x-kamui-sponsor-token': randomFelt() };
    refused(await post('/sponsor', body(), headers), 403, 'APP_AUTH_REQUIRED');
  });
});

describe('/wallet/sponsor (owner-authorized wallet maintenance) refuses before any spend', () => {
  const window = () => ({ executeBefore: now() + 300 });

  it('refuses a body without an account', async () => {
    const answer = await post('/wallet/sponsor', { calldata: ['0x1'] });
    expect(answer.transactionHash).toBeUndefined();
    expect(answer.status, show(answer)).toBe(400);
    expect(answer.error, show(answer)).toBe('BAD_REQUEST');
  });

  it('refuses calldata that is not felts', async () => {
    refused(await post('/wallet/sponsor', { account: randomAddress(), calldata: ['not a felt'] }), 400, 'BAD_CALLDATA');
  });

  it('refuses a caller other than ANY_CALLER', async () => {
    const account = randomAddress();
    const calldata = rawOutsideCalldata({ caller: randomAddress(), ...window(), calls: [harmlessRevoke(account)], signature: strangerSignature() });
    refused(await post('/wallet/sponsor', { account, calldata }), 400, 'PAYMASTER_CALLER_MUST_BE_ANY');
  });

  it('rejects a STRK transfer back to the sending account under the sweep policy', async () => {
    const account = randomAddress();
    // A migration sweep must move funds to a different account.
    const calldata = rawOutsideCalldata({ ...window(), calls: [strkTransfer(STRK, account)], signature: strangerSignature() });
    refused(await post('/wallet/sponsor', { account, calldata }), 400, 'WALLET_CALL_NOT_ALLOWED');
  });

  it('refuses a permitted call mixed with a transfer', async () => {
    const account = randomAddress();
    const calldata = rawOutsideCalldata({ ...window(), calls: [harmlessRevoke(account), strkTransfer(STRK)], signature: strangerSignature() });
    refused(await post('/wallet/sponsor', { account, calldata }), 400, 'WALLET_CALL_NOT_ALLOWED');
  });

  it('refuses an account entry point outside the management ABI (upgrade)', async () => {
    const account = randomAddress();
    const calldata = rawOutsideCalldata({ ...window(), calls: [{ contractAddress: account, entrypoint: 'upgrade', calldata: [randomAddress()] }], signature: strangerSignature() });
    refused(await post('/wallet/sponsor', { account, calldata }), 400, 'WALLET_CALL_NOT_ALLOWED');
  });

  it('refuses a session-shaped (four-felt) signature', async () => {
    const account = randomAddress();
    const [r, s] = signHash(toHex(1n), randomFelt());
    const calldata = rawOutsideCalldata({ ...window(), calls: [harmlessRevoke(account)], signature: [randomAddress(), r, s, toHex(now() + 300)] });
    refused(await post('/wallet/sponsor', { account, calldata }), 400, 'WALLET_OWNER_SIGNATURE_REQUIRED');
  });

  it('refuses a window longer than 15 minutes', async () => {
    const account = randomAddress();
    const calldata = rawOutsideCalldata({ executeBefore: now() + 3600, calls: [harmlessRevoke(account)], signature: strangerSignature() });
    refused(await post('/wallet/sponsor', { account, calldata }), 400, 'WALLET_OUTSIDE_WINDOW');
  });

  it('refuses an expired window', async () => {
    const account = randomAddress();
    const calldata = rawOutsideCalldata({ executeAfter: now() - 600, executeBefore: now() - 300, calls: [harmlessRevoke(account)], signature: strangerSignature() });
    refused(await post('/wallet/sponsor', { account, calldata }), 400, 'WALLET_OUTSIDE_WINDOW');
  });

  it('refuses a well-formed request for an account that is not deployed', async () => {
    // Passes every pure check, so the API reads the chain; the class lookup fails before the
    // signature check, the fee estimate or the debit.
    const account = randomAddress();
    const calldata = rawOutsideCalldata({ ...window(), calls: [harmlessRevoke(account)], signature: strangerSignature() });
    refused(await post('/wallet/sponsor', { account, calldata }), 400, 'ACCOUNT_NOT_DEPLOYED');
  });
});

describe('/registry/sessions (owner-signed, free) refuses unsigned or foreign requests', () => {
  const envelope = (overrides: Record<string, unknown> = {}) => ({ account: randomAddress(), timestamp: now(), nonce: randomFelt(), signature: strangerSignature(), ...overrides });

  it('refuses a stale timestamp', async () => {
    refused(await post('/registry/sessions/list', envelope({ timestamp: now() - 3600 })), 401, 'STALE_TIMESTAMP');
  });

  it('refuses a session-shaped (four-felt) signature', async () => {
    refused(await post('/registry/sessions/list', envelope({ signature: [randomAddress(), '0x1', '0x2', toHex(now() + 300)] })), 400, 'BAD_SIGNATURE_FORMAT');
  });

  it('refuses an account that is not deployed', async () => {
    refused(await post('/registry/sessions/list', envelope()), 400, 'ACCOUNT_NOT_DEPLOYED');
  });
});
