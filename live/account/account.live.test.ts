// Tier 2, test account, free: the account is set up as expected, the live API refuses what it
// must for a real deployed account, and the owner-signed session registry works end to end.
// Nothing here is paid: registry requests cost nothing, and each refusal below happens before
// the fee estimate and the budget debit.
import { beforeAll, describe, expect, it } from 'vitest';
import { KamuiReader, newKeyPair, registryClient, type RegistrySession } from '@kamui/sdk';
import { accountSkipReason, e2eAccount, ownerKey, ownerPublicKey, PINNED_CLASS_HASH, SN_SEPOLIA, STRK, TARGET, API_URL } from './env';
import { assertSepolia, now, post, rawOutsideCalldata, rpc, show, strangerSignature, strkTransfer, harmlessRevoke, toHex } from './wire';

const skip = accountSkipReason();
if (skip) it.skip(skip, () => {});

describe.skipIf(skip !== null)('test account (free checks)', () => {
  const provider = rpc();
  let account: string;
  let reader: KamuiReader;

  beforeAll(async () => {
    await assertSepolia(provider);
    account = e2eAccount()!;
    reader = new KamuiReader(provider, account);
  });

  describe('setup', () => {
    it('is deployed on Sepolia with the pinned account class', async () => {
      let classHash: string;
      try {
        classHash = await provider.getClassHashAt(account);
      } catch (error) {
        throw new Error(`KAMUI_E2E_ACCOUNT ${account} is not deployed on Sepolia (${(error as Error).message.slice(0, 120)}). ` +
          'Sign in once at https://sepolia.kamui.page with the dedicated test Google account; see README.md ("Test account flows").');
      }
      expect(toHex(classHash), `KAMUI_E2E_ACCOUNT ${account} has class ${classHash}, not the pinned Kamui class ${PINNED_CLASS_HASH}`).toBe(toHex(PINNED_CLASS_HASH));
    });

    it('lists the CI key as an owner', async () => {
      const publicKey = ownerPublicKey();
      const owners = await reader.owners();
      expect(
        await reader.isOwner(publicKey),
        `the public key of KAMUI_E2E_OWNER_KEY (${publicKey}) is not an owner of ${account} (it has ${owners.length} owner(s)). ` +
          'Run scripts/e2e-owner-key.ts to add a CI owner; see README.md ("Test account flows").',
      ).toBe(true);
    });
  });

  describe('/wallet/sponsor refusals on the real account', () => {
    it('refuses a management call signed by a key that is not an owner, and sends nothing', async () => {
      const nonce = toHex(BigInt(newKeyPair().privateKey) >> 8n);
      const calldata = rawOutsideCalldata({ nonce, executeBefore: now() + 300, calls: [harmlessRevoke(account)], signature: strangerSignature() });
      const answer = await post('/wallet/sponsor', { account, calldata });
      expect(answer.transactionHash, show(answer)).toBeUndefined();
      expect({ status: answer.status, error: answer.error }, show(answer)).toEqual({ status: 401, error: 'WALLET_BAD_OWNER_SIGNATURE' });
      expect(await reader.isOutsideNonceAvailable(nonce), 'the refused nonce was used on chain').toBe(true);
    });

    it('rejects a STRK transfer back to the sending account under the sweep policy', async () => {
      // Signed by a stranger on purpose: the sweep policy refuses it first, and if that check
      // were ever missing the signature check would still refuse it before any debit.
      const calldata = rawOutsideCalldata({ executeBefore: now() + 300, calls: [strkTransfer(STRK, account)], signature: strangerSignature() });
      const answer = await post('/wallet/sponsor', { account, calldata });
      expect(answer.transactionHash, show(answer)).toBeUndefined();
      expect({ status: answer.status, error: answer.error }, show(answer)).toEqual({ status: 400, error: 'WALLET_CALL_NOT_ALLOWED' });
    });
  });

  describe('session registry, signed by the CI owner key', () => {
    it('puts, lists and removes a record, and refuses a replayed request', async () => {
      // The registry is a list, not an authority: it does not check that the session exists on
      // chain, so a throwaway key works and nothing is paid. The record expires in 10 minutes
      // even if the removal below never runs.
      const session = newKeyPair();
      const record: RegistrySession = {
        publicKey: session.publicKey,
        origin: 'https://tier2.kamui-demo.invalid',
        appName: 'kamui-demo tier 2 live check',
        validUntil: now() + 600,
        maxCalls: 1,
        maxFeePerTx: '0x0',
        calls: [{ to: TARGET, entrypoint: 'ping' }],
        limits: [],
      };
      let last: { url: string; body: string } | undefined;
      const registry = registryClient({
        apiUrl: API_URL,
        chainId: SN_SEPOLIA,
        account,
        ownerPrivateKey: ownerKey(),
        fetch: (url, init) => {
          last = { url, body: init.body };
          return fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
        },
      });
      const listed = async () => (await registry.list()).some((entry) => BigInt(entry.publicKey) === BigInt(session.publicKey));

      await registry.put(record);
      expect(await listed(), 'the record just put is not listed').toBe(true);

      // The list request just sent, sent again: each signed message is accepted once.
      const replay = await post(last!.url.slice(API_URL.length), JSON.parse(last!.body));
      expect({ status: replay.status, error: replay.error }, show(replay)).toEqual({ status: 401, error: 'REPLAYED' });

      await registry.remove(session.publicKey);
      expect(await listed(), 'the removed record is still listed').toBe(false);
    });
  });
});
