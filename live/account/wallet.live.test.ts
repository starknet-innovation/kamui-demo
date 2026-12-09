// Tier 2, test account, PAID: owner-authorized wallet maintenance through the hosted relayer.
//
// Two sponsored wallet transactions per run, both on the test account and both undone within
// the run: grant a session (scoped to Target.ping, sponsored-only, 1 call, 15 minutes) with a
// 1-fri STRK spending policy, then revoke it. Between the two, the signed grant is sent again
// and must be refused for its used nonce, which costs nothing (the nonce check precedes the fee
// estimate and the debit in wallet-sponsor.ts).
//
// Opt-in with KAMUI_E2E_PAID=1. Against the live funding policy (per account and hour: 10 wallet
// transactions, 5 STRK of fee reservations), two transactions per run is fine for a daily or
// manual run, not for every scheduled smoke run.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KamuiReader, createSessionCalls, newKeyPair, ownerOutsideExecution, revokeSessionCall, type KeyPair } from '@kamui/sdk';
import type { Call } from 'starknet';
import { e2eAccount, ownerKey, ownerPublicKey, paidSkipReason, PINNED_CLASS_HASH, SN_SEPOLIA, STRK, TARGET } from './env';
import { assertSepolia, now, post, rpc, show, toHex } from './wire';

const skip = paidSkipReason();
if (skip) it.skip(skip, () => {});

const TX_TIMEOUT_MS = 240_000;

describe.skipIf(skip !== null)('test account (paid): wallet maintenance via /wallet/sponsor', () => {
  const provider = rpc();
  let account: string;
  let reader: KamuiReader;
  let session: KeyPair | undefined;
  let revoked = false;

  /** Signs `calls` as the CI owner (a 5-minute window, a random nonce) in the /wallet/sponsor body. */
  const signed = (calls: Call[]) => {
    const call = ownerOutsideExecution({ chainId: SN_SEPOLIA, account, calls, ownerPrivateKey: ownerKey(), window: { executeBefore: now() + 300 } });
    return { account, calldata: (call.calldata as string[]).map((felt) => toHex(felt)) };
  };

  /** Sends through the relayer and waits for the transaction to succeed on chain. */
  const sponsorAndWait = async (body: { account: string; calldata: string[] }, what: string) => {
    const answer = await post('/wallet/sponsor', body);
    if (answer.status !== 200 || !answer.transactionHash) {
      throw new Error(`${what}: /wallet/sponsor did not send (${show(answer)}). SPENDING_PAUSED, FUNDING_* or ACCOUNT_FUNDING_CAP mean the paid path is paused or this account's hourly allowance is used up.`);
    }
    const receipt = (await provider.waitForTransaction(answer.transactionHash, { retryInterval: 4_000 })) as { execution_status?: string; revert_reason?: string };
    expect(receipt.execution_status, `${what}: ${answer.transactionHash} ${receipt.revert_reason ?? ''}`).toBe('SUCCEEDED');
    return answer.transactionHash;
  };

  beforeAll(async () => {
    await assertSepolia(provider);
    account = e2eAccount()!;
    reader = new KamuiReader(provider, account);
    // Do not pay for anything unless the setup checks (account.live.test.ts) would pass.
    const classHash = await provider.getClassHashAt(account).catch(() => '0x0');
    if (toHex(classHash) !== toHex(PINNED_CLASS_HASH)) throw new Error(`${account} is not deployed with the pinned Kamui class; nothing was sent. See account.live.test.ts and README.md ("Test account flows")`);
    if (!(await reader.isOwner(ownerPublicKey()))) throw new Error(`the CI key is not an owner of ${account}; see README.md ("Test account flows")`);
  });

  it('grants a narrowly scoped, short-lived session with a spending policy, and reads it back', async () => {
    const key = newKeyPair();
    const validUntil = now() + 900;
    const calls = createSessionCalls(
      account,
      { sessionPublicKey: key.publicKey, validUntil, maxCalls: 1, maxFeePerTx: 0, scope: { kind: 'contracts', calls: [{ to: TARGET, entrypoint: 'ping' }] } },
      [{ token: STRK, maxPerCall: 1n, maxPerWindow: 1n, windowSeconds: 3600 }],
    );
    const body = signed(calls);
    session = key;
    await sponsorAndWait(body, 'grant');

    const data = await reader.session(key.publicKey);
    expect(data).toMatchObject({ exists: true, validUntil, maxCalls: 1, maxFeePerTx: 0n, scopeEntries: 1 });
    expect(await reader.isSessionCallAllowed(key.publicKey, TARGET, 'ping')).toBe(true);
    expect(await reader.isSessionCallAllowed(key.publicKey, TARGET, 'count')).toBe(false);
    expect(await reader.spendingPolicy(key.publicKey, STRK)).toMatchObject({ exists: true, maxPerCall: 1n, maxPerWindow: 1n, windowSeconds: 3600 });

    // The same signed request again: its nonce is now used on chain. Refused before any spend.
    const replay = await post('/wallet/sponsor', body);
    expect(replay.transactionHash, show(replay)).toBeUndefined();
    expect({ status: replay.status, error: replay.error }, show(replay)).toEqual({ status: 409, error: 'WALLET_NONCE_USED' });
  }, TX_TIMEOUT_MS);

  it('revokes the session in the same run', async (ctx) => {
    if (!session) ctx.skip('no session was granted');
    await sponsorAndWait(signed([revokeSessionCall(account, session!.publicKey)]), 'revoke');
    revoked = true;
    expect((await reader.session(session!.publicKey)).exists).toBe(false);
  }, TX_TIMEOUT_MS);

  afterAll(() => {
    // Nothing is retried here: a second paid attempt on failure is how budgets get spent. A
    // session left behind is harmless: Target.ping only, sponsored-only (app sponsorship is off),
    // one call, and it expires 15 minutes after the grant.
    if (session && !revoked) console.warn(`tier 2: session ${session.publicKey} on ${account} was not revoked; it expires on its own within 15 minutes`);
  });
});
