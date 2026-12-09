// Starknet RPC access for the live checks. Read-only: nothing here signs or sends a transaction.
import { RpcProvider } from 'starknet';
import { RPC_URLS } from './env';

export function provider(nodeUrl: string): RpcProvider {
  return new RpcProvider({ nodeUrl });
}

/**
 * Runs `read` against each RPC endpoint in turn and returns the first answer. Public endpoints
 * are flaky and not ours to monitor, so one failing is not a failure; all of them failing is.
 */
export async function withRpc<T>(read: (rpc: RpcProvider, url: string) => Promise<T>): Promise<T> {
  const errors: string[] = [];
  for (const url of RPC_URLS) {
    try {
      return await read(provider(url), url);
    } catch (error) {
      errors.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(`every RPC endpoint failed:\n  ${errors.join('\n  ')}`);
}

/** Lower-case 0x hex without leading zeros, for comparing felts written differently. */
export function normaliseHex(value: string | bigint): string {
  return `0x${BigInt(value).toString(16)}`;
}
