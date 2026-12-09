// Small helpers shared by the tier 2 files: the Sepolia guard, API posts, and the raw
// outside-execution calldata the refusal checks need (shapes the SDK would never build).
import { RpcProvider, hash, num, type BigNumberish, type Call } from 'starknet';
import { ANY_CALLER, randomFelt, signHash } from '@kamui/sdk';
import { describe as describeResult, request, type HttpResult } from '../lib/http';
import { API_URL, RPC_URL, SN_SEPOLIA } from './env';

/** `0x` hex of a felt. (The vendored SDK does not export its own `toHex`.) */
export const toHex = (value: BigNumberish): string => num.toHex(value);

export const rpc = (): RpcProvider => new RpcProvider({ nodeUrl: RPC_URL });

/**
 * Refuses to go on unless both the RPC and the API say Starknet Sepolia. Every tier 2 file calls
 * this before it sends anything, refusals included.
 */
export async function assertSepolia(provider: RpcProvider = rpc()): Promise<void> {
  const chainId = await provider.getChainId();
  if (BigInt(chainId) !== BigInt(SN_SEPOLIA)) throw new Error(`refusing to run: the RPC ${RPC_URL} is on chain ${chainId}, not SN_SEPOLIA`);
  const health = await request(`${API_URL}/health/api`);
  const chain = (health.json as { chain?: unknown } | undefined)?.chain;
  if (health.status !== 200 || chain !== 'SN_SEPOLIA') throw new Error(`refusing to run: ${API_URL}/health/api does not report SN_SEPOLIA (${describeResult(health)})`);
}

export type ApiAnswer = HttpResult & { error?: string; transactionHash?: string };

/** POSTs JSON to `{API_URL}{route}`. Never throws on an HTTP status. */
export async function post(route: string, body: unknown, headers: Record<string, string> = {}): Promise<ApiAnswer> {
  const result = await request(`${API_URL}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }, 45_000);
  const json = result.json as { error?: unknown; transaction_hash?: unknown } | undefined;
  return {
    ...result,
    error: typeof json?.error === 'string' ? json.error : undefined,
    transactionHash: typeof json?.transaction_hash === 'string' ? json.transaction_hash : undefined,
  };
}

/** A response summary for assertion messages. Bodies hold codes only; requests are not echoed. */
export const show = (answer: ApiAnswer): string => describeResult(answer);

/** A random address that is (with overwhelming probability) not deployed. */
export const randomAddress = (): string => toHex(BigInt(randomFelt()) >> 8n);

export const now = (): number => Math.floor(Date.now() / 1000);

export type RawOutside = {
  caller?: string;
  nonce?: string;
  executeAfter?: number;
  executeBefore: number;
  calls: Call[];
  signature: string[];
};

/**
 * `execute_from_outside_v2` calldata written out by hand, in the wire format `/wallet/sponsor` and
 * `/sponsor` take: caller, nonce, after, before, calls, signature. Lets a test send a session-sized
 * signature or a caller the SDK would not produce.
 */
export function rawOutsideCalldata(o: RawOutside): string[] {
  const calls = o.calls.flatMap((call) => {
    const data = ((call.calldata ?? []) as string[]).map((felt) => toHex(felt));
    return [toHex(call.contractAddress), hash.getSelectorFromName(call.entrypoint), toHex(data.length), ...data];
  });
  return [
    o.caller ?? ANY_CALLER,
    o.nonce ?? randomFelt(),
    toHex(o.executeAfter ?? 0),
    toHex(o.executeBefore),
    toHex(o.calls.length),
    ...calls,
    toHex(o.signature.length),
    ...o.signature.map((felt) => toHex(felt)),
  ];
}

/** An `[r, s]` from a throwaway key: right shape, owner of nothing. */
export const strangerSignature = (): string[] => signHash(toHex(BigInt(randomFelt()) >> 8n), randomFelt());

/** A STRK transfer: a call wallet funding must never pay for. Amount 1 fri, to a random address. */
export const strkTransfer = (strk: string): Call => ({ contractAddress: strk, entrypoint: 'transfer', calldata: [randomAddress(), '0x1', '0x0'] });

/** `revoke_session_key` of a random key: an allow-listed management call that changes nothing real. */
export const harmlessRevoke = (account: string): Call => ({ contractAddress: account, entrypoint: 'revoke_session_key', calldata: [randomAddress()] });
