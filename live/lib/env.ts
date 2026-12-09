// Environment for the live checks. Every value has a public Sepolia default; set the variable to
// point the checks at another deployment.

const trimSlash = (url: string) => url.replace(/\/+$/, '');

/** A non-empty env value, or undefined. */
export function envString(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** A numeric env value, or `fallback`. Throws on a value that is set but not a number. */
export function envNumber(name: string, fallback: number): number {
  const raw = envString(name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${name}=${raw} is not a number`);
  return value;
}

/** True when the variable is set to 1 or true. */
export function envFlag(name: string): boolean {
  return /^(1|true)$/i.test(envString(name) ?? '');
}

export const KEYCHAIN_URL = trimSlash(envString('KAMUI_KEYCHAIN_URL') ?? 'https://sepolia.kamui.page');
export const PEPPER_URL = trimSlash(envString('KAMUI_PEPPER_URL') ?? 'https://pepper-sepolia.kamui.page');

/** Starknet RPC endpoints, tried in order. `KAMUI_RPC_URL` replaces the public defaults. */
export const RPC_URLS: readonly string[] = envString('KAMUI_RPC_URL')
  ? [envString('KAMUI_RPC_URL')!]
  : ['https://sepolia.nodes.starknet.org/rpc/v0_10', 'https://api.zan.top/public/starknet-sepolia/rpc/v0_10'];
