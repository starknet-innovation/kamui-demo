// Tier 2 configuration: the dedicated Sepolia test account and the CI owner key that signs for it.
//
// KAMUI_E2E_ACCOUNT    the test account's address (a repository variable; public)
// KAMUI_E2E_OWNER_KEY  a Stark private key that is an owner of that account (a repository secret)
// KAMUI_E2E_PAID       set to 1 to run the flows the hosted relayer pays for (wallet maintenance)
//
// The private key is read only through `ownerKey()`, and nothing here ever puts it in a message,
// a snapshot or a log line.
import { ec } from 'starknet';
import { envFlag, envString, KEYCHAIN_URL, RPC_URLS } from '../lib/env';

/** Starknet Sepolia's chain id, the short string 'SN_SEPOLIA'. Nothing here runs on another chain. */
export const SN_SEPOLIA = '0x534e5f5345504f4c4941';

/**
 * The Kamui account class the hosted Sepolia deployment pins (keychain /config.json `classHash`,
 * kamui `services/backend/deployments.env`). Update it together with live/smoke/expected.ts when
 * the class is intentionally changed.
 */
export const PINNED_CLASS_HASH = '0x1e128dae2cb709cac9263afa1c6fdb33f7f1f5c2d969547d9739326d08399f6';

/** `Target` test contract on Sepolia (kamui `contracts/src/mocks.cairo`): `ping()` and `count()`. */
export const TARGET = '0x2f8ce9fcc5f6e165ab5dcccf865c4c08e7d752d6b930938195683eef9f43dfc';
export const STRK = '0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d';

/** The API, reached through the keychain's `/api` proxy. */
export const API_URL = `${KEYCHAIN_URL}/api`;
/** One RPC endpoint for reads and for waiting on transactions: the first configured. */
export const RPC_URL = RPC_URLS[0]!;

const HEX_FELT = /^0x[0-9a-fA-F]{1,64}$/;
const STARK_ORDER = 0x800000000000010ffffffffffffffffb781126dcae7b2321e66a241adc64d2fn;

/** The test account, normalised, or undefined when unset. Throws on a malformed value (it is public). */
export function e2eAccount(): string | undefined {
  const raw = envString('KAMUI_E2E_ACCOUNT');
  if (raw === undefined) return undefined;
  if (!HEX_FELT.test(raw) || BigInt(raw) === 0n || BigInt(raw) >= 1n << 251n) throw new Error(`KAMUI_E2E_ACCOUNT=${raw} is not a Starknet address`);
  return `0x${BigInt(raw).toString(16)}`;
}

/** Whether the owner key is set. Says nothing about its value. */
export const hasOwnerKey = (): boolean => envString('KAMUI_E2E_OWNER_KEY') !== undefined;

/**
 * The CI owner's private key. Every error is a fixed sentence: never the value, never a part of it.
 */
export function ownerKey(): string {
  const raw = envString('KAMUI_E2E_OWNER_KEY');
  if (raw === undefined) throw new Error('KAMUI_E2E_OWNER_KEY is not set');
  if (!HEX_FELT.test(raw)) throw new Error('KAMUI_E2E_OWNER_KEY is not a 0x-prefixed hex Stark private key');
  const value = BigInt(raw);
  if (value === 0n || value >= STARK_ORDER) throw new Error('KAMUI_E2E_OWNER_KEY is out of range for a Stark private key');
  return `0x${value.toString(16)}`;
}

/** The CI owner's public key (safe to print). */
export function ownerPublicKey(): string {
  let key: string;
  try {
    key = ec.starkCurve.getStarkKey(ownerKey());
  } catch (error) {
    // Rethrow our own fixed messages; replace anything else, in case a library quotes its input.
    if (error instanceof Error && error.message.startsWith('KAMUI_E2E_OWNER_KEY')) throw error;
    throw new Error('KAMUI_E2E_OWNER_KEY could not be turned into a public key');
  }
  return `0x${BigInt(key).toString(16)}`;
}

/** Why the account flows are skipped, or null when they can run. */
export function accountSkipReason(): string | null {
  const missing = [!e2eAccount() && 'KAMUI_E2E_ACCOUNT (repository variable)', !hasOwnerKey() && 'KAMUI_E2E_OWNER_KEY (repository secret)'].filter(Boolean);
  return missing.length ? `tier 2 account flows skipped: ${missing.join(' and ')} not set; see README.md ("Test account flows")` : null;
}

/** Why the paid flows are skipped, or null when they can run. */
export function paidSkipReason(): string | null {
  return accountSkipReason() ?? (envFlag('KAMUI_E2E_PAID') ? null : 'tier 2 paid flows skipped: set KAMUI_E2E_PAID=1 to run them (two sponsored wallet transactions per run)');
}
