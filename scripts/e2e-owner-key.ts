#!/usr/bin/env bun
// One-time bootstrap for the tier 2 live checks (README.md ("Test account flows")). Run by a human, never
// by CI. Sepolia only.
//
//   pbpaste | bun scripts/e2e-owner-key.ts --account 0x...   # current owner's key on stdin
//   bun scripts/e2e-owner-key.ts --account 0x... --dry-run    # prints the plan; generates nothing
//
// What it does, in order:
//   1. checks `gh` is logged in, the RPC and the API are on SN_SEPOLIA, the account has the pinned
//      Kamui class, the key on stdin is a current owner, and the account has room for an owner;
//   2. generates a fresh Stark private key (the CI owner key) in memory;
//   3. pipes it to `gh secret set KAMUI_E2E_OWNER_KEY` on stdin, and sets the repository variable
//      KAMUI_E2E_ACCOUNT;
//   4. has the new key sign its acceptance of ownership (bound to the account's current owner
//      anchor), has the current owner sign `add_owner` as an outside execution, and sends it to
//      the hosted relayer's POST /api/wallet/sponsor (one sponsored wallet transaction);
//   5. waits for it, checks the account lists the new key, and prints the new PUBLIC key.
//
// Neither private key is ever printed, logged, written to disk or put in an argument list. The
// secret is set before the owner is added: if adding fails, the secret holds a key that owns
// nothing (run again to replace it); the reverse order could leave an owner whose key is lost.
//
// Why the current owner's key is needed: an `add_owner` must be signed by an existing owner, and
// the hosted keychain's account page only adds passkeys and wallets, never a bare Stark key; an
// app cannot ask the keychain for it either (calls to the account itself and outside executions
// are refused). How to export the test account's device key is in the team's internal runbook, not this public repo.
import { spawnSync } from 'node:child_process';
import { RpcProvider } from 'starknet';
import { KamuiReader, MAX_OWNERS, addOwnerCall, keyPairFromPrivateKey, newKeyPair, ownerOutsideExecution, signNewOwner } from '@kamui/sdk';

const SN_SEPOLIA = '0x534e5f5345504f4c4941';
const PINNED_CLASS_HASH = '0x1e128dae2cb709cac9263afa1c6fdb33f7f1f5c2d969547d9739326d08399f6';
const STARK_ORDER = 0x800000000000010ffffffffffffffffb781126dcae7b2321e66a241adc64d2fn;

type Options = { account?: string; repo: string; keychain: string; rpc: string; dryRun: boolean };

function usage(code: number): never {
  console.error(`usage: <current owner key> | bun scripts/e2e-owner-key.ts --account 0x... [--repo owner/name] [--dry-run]

  --account   the dedicated Sepolia test account (also KAMUI_E2E_ACCOUNT)
  --repo      GitHub repository for the secret and variable (default starknet-innovation/kamui-demo)
  --dry-run   print what would run; generate, read and send nothing
  env KAMUI_KEYCHAIN_URL (default https://sepolia.kamui.page), KAMUI_RPC_URL (default https://sepolia.nodes.starknet.org/rpc/v0_10)

The current owner's Stark private key is read from stdin (piped, never typed as an argument).`);
  process.exit(code);
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    account: process.env.KAMUI_E2E_ACCOUNT?.trim() || undefined,
    repo: 'starknet-innovation/kamui-demo',
    keychain: (process.env.KAMUI_KEYCHAIN_URL?.trim() || 'https://sepolia.kamui.page').replace(/\/+$/, ''),
    rpc: process.env.KAMUI_RPC_URL?.trim() || 'https://sepolia.nodes.starknet.org/rpc/v0_10',
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--account') options.account = argv[++i];
    else if (arg === '--repo') options.repo = argv[++i] ?? usage(2);
    else if (arg === '-h' || arg === '--help') usage(0);
    else usage(2);
  }
  return options;
}

const say = (line: string) => console.error(line); // progress on stderr; stdout carries only the public key
const fail = (line: string): never => {
  console.error(`error: ${line}`);
  process.exit(1);
};

/** Reads one private key from piped stdin. Errors never quote the value. */
async function readOwnerKeyFromStdin(): Promise<string> {
  if (process.stdin.isTTY) fail('pipe the current owner\'s private key on stdin (e.g. `pbpaste | bun scripts/e2e-owner-key.ts ...`); it is not read from a terminal or an argument');
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString('utf8').trim().replace(/^"|"$/g, '');
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(raw)) fail('stdin is not a 0x-prefixed hex Stark private key');
  const value = BigInt(raw);
  if (value === 0n || value >= STARK_ORDER) fail('stdin is out of range for a Stark private key');
  return `0x${value.toString(16)}`;
}

/** Runs `gh` with `input` on stdin. The value never appears in argv, the environment or output. */
function gh(args: string[], input?: string): void {
  const result = spawnSync('gh', args, { input, stdio: [input === undefined ? 'ignore' : 'pipe', 'inherit', 'inherit'], encoding: 'utf8' });
  if (result.error) fail(`could not run gh (${result.error.message})`);
  if (result.status !== 0) fail(`gh ${args[0]} ${args[1]} failed (exit ${result.status})`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.account && !options.dryRun) usage(2);
  if (options.account && !/^0x[0-9a-fA-F]{1,64}$/.test(options.account)) fail('--account is not a Starknet address');
  const account = options.account ? `0x${BigInt(options.account).toString(16)}` : '<account>';
  const api = `${options.keychain}/api`;

  if (options.dryRun) {
    console.log(`Dry run. Nothing is generated, read from stdin or sent. With the current owner's key piped in, the script would:
  1. read the current owner's private key from stdin; gh auth status
     check ${options.rpc} and ${api}/health/api are on SN_SEPOLIA, ${account} has class ${PINNED_CLASS_HASH},
     the piped key is an owner of it, and it has fewer than ${MAX_OWNERS} owners
  2. generate a fresh Stark private key in memory
  3. <new private key on stdin> | gh secret set KAMUI_E2E_OWNER_KEY -R ${options.repo}
     gh variable set KAMUI_E2E_ACCOUNT -R ${options.repo} --body ${account}
  4. POST ${api}/wallet/sponsor  {account, calldata: execute_from_outside_v2(add_owner(<new public key>, acceptance))}
     signed by the piped owner key; one sponsored wallet transaction
  5. wait for it, check is_owner(<new public key>), print the new public key`);
    return;
  }

  const current = keyPairFromPrivateKey(await readOwnerKeyFromStdin());
  gh(['auth', 'status']);

  const provider = new RpcProvider({ nodeUrl: options.rpc });
  const chainId = await provider.getChainId();
  if (BigInt(chainId) !== BigInt(SN_SEPOLIA)) fail(`the RPC is on chain ${chainId}, not SN_SEPOLIA; refusing`);
  const health = await fetch(`${api}/health/api`).then((r) => r.json() as Promise<{ chain?: string }>).catch(() => ({}) as { chain?: string });
  if (health.chain !== 'SN_SEPOLIA') fail(`${api}/health/api does not report SN_SEPOLIA; refusing`);

  const classHash = await provider.getClassHashAt(account).catch(() => fail(`${account} is not deployed on Sepolia; sign in at ${options.keychain} first`));
  if (BigInt(classHash) !== BigInt(PINNED_CLASS_HASH)) fail(`${account} has class ${classHash}, not the pinned Kamui class ${PINNED_CLASS_HASH}`);
  const reader = new KamuiReader(provider, account);
  if (!(await reader.isOwner(current.publicKey))) fail(`the key on stdin (public key ${current.publicKey}) is not an owner of ${account}`);
  const owners = await reader.owners();
  if (owners.length >= MAX_OWNERS) fail(`${account} already has ${owners.length} owners; remove one on the keychain's account page first`);

  const ci = newKeyPair();
  say(`setting the repository secret KAMUI_E2E_OWNER_KEY on ${options.repo} (from stdin)…`);
  gh(['secret', 'set', 'KAMUI_E2E_OWNER_KEY', '-R', options.repo], ci.privateKey);
  gh(['variable', 'set', 'KAMUI_E2E_ACCOUNT', '-R', options.repo, '--body', account]);

  // The acceptance binds to the anchor, which changes with any owner change: read it right before signing.
  const anchor = await reader.ownersAnchor();
  const call = ownerOutsideExecution({
    chainId: SN_SEPOLIA,
    account,
    calls: [addOwnerCall(account, ci.publicKey, signNewOwner(account, anchor, ci.privateKey))],
    ownerPrivateKey: current.privateKey,
    window: { executeBefore: Math.floor(Date.now() / 1000) + 300 },
  });
  say('adding the CI key as an owner through /wallet/sponsor (one sponsored transaction)…');
  const response = await fetch(`${api}/wallet/sponsor`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ account, calldata: call.calldata }),
  });
  const body = (await response.json().catch(() => ({}))) as { transaction_hash?: string; error?: string };
  if (!response.ok || !body.transaction_hash) fail(`/wallet/sponsor refused: HTTP ${response.status} ${body.error ?? ''}. The secret is set but owns nothing; fix the cause and run again.`);
  say(`sent ${body.transaction_hash}; waiting…`);
  await provider.waitForTransaction(body.transaction_hash!, { retryInterval: 4_000 });
  if (!(await reader.isOwner(ci.publicKey))) fail(`${body.transaction_hash} was accepted but the account does not list the new key`);
  say(`done: ${account} now lists the CI owner key. Every session on the account was revoked by the owner change.`);
  // Unpadded, as the keychain's owners table shows it (first 10 and last 6 characters).
  console.log(`0x${BigInt(ci.publicKey).toString(16)}`);
}

await main();
