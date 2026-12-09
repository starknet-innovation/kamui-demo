// On-chain state the deployment depends on (Starknet Sepolia, read-only).
import { describe, expect, it } from 'vitest';
import { envNumber } from '../lib/env';
import { normaliseHex, withRpc } from '../lib/rpc';
import { EXPECTED } from './expected';

const MIN_STRK = envNumber('KAMUI_RELAYER_MIN_STRK', 100);
const STRK_DECIMALS = 18n;

describe('Starknet Sepolia', () => {
  it('the account class is declared', async () => {
    const declared = await withRpc((rpc) => rpc.getClassByHash(EXPECTED.accountClassHash));
    expect(declared, `account class ${EXPECTED.accountClassHash} is not declared`).toBeTruthy();
  });

  it('the JWK registry contract is deployed', async () => {
    const classHash = await withRpc((rpc) => rpc.getClassHashAt(EXPECTED.jwkRegistry));
    expect(BigInt(classHash), `no contract at registry ${EXPECTED.jwkRegistry}`).not.toBe(0n);
  });

  it(`the relayer holds more than ${MIN_STRK} STRK`, async () => {
    const [low, high] = await withRpc((rpc) =>
      rpc.callContract({ contractAddress: EXPECTED.strkToken, entrypoint: 'balance_of', calldata: [EXPECTED.relayer] }),
    );
    const wei = BigInt(low) + (BigInt(high ?? 0) << 128n); // u256
    const strk = Number(wei) / Number(10n ** STRK_DECIMALS);
    expect(strk, `relayer ${normaliseHex(EXPECTED.relayer)} holds ${strk.toFixed(4)} STRK; top it up above ${MIN_STRK} STRK`).toBeGreaterThan(MIN_STRK);
  });
});
