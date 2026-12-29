# Kamui demo

A public demo of [Kamui](https://github.com/starknet-innovation/kamui), the Starknet embedded
wallet. The point is what you can do **once you are signed in with Google**: you have a wallet,
you can send funds, and you can interact with contracts on Starknet Sepolia.

**Sign in with Google** (Connect with Kamui) sends you to the hosted keychain at
`https://sepolia.kamui.page` (`beginConnect` / `finishConnect`). Google sign-in, pepper and
recovery happen on that site. This demo then shows a wallet dashboard: account address (copy,
Voyager, Starkscan), whether it is deployed, STRK and ETH balances, a faucet link when both
are zero, a send form, contract calls (approve, ping the demo Target, a generic write, and
read-only calls), and an activity list for transactions sent in this tab.

Writes go through the keychain’s one-off **execute** path (`beginExecute` / `finishExecute`),
which a static GitHub Pages site can use — the keychain submits the transaction. A self-paid
session send (`createSessionAccount`, fee cap 0.01 STRK) is offered when the account is
deployed and has STRK. Sponsored session calls are labeled, not live: they need a server-side
sponsor token this site cannot hold.

The session requested at connect covers `transfer` on Sepolia STRK and ETH
(with spending limits) plus `ping` on the demo Target. It leaves out `approve`, because an
allowance stays open after the session ends; the dashboard asks for one as a one-off transaction. An in-app **demo keychain** is a
fallback toggle under How it works (simulated approval only).

Below the dashboard, **How it works** still has a playground for every user-facing Kamui
feature, running the real SDK in the browser.

This is a Sepolia demo. Kamui is **not audited**. Do not hold real funds.

## Running locally

```sh
bun install          # or npm install
bun run dev          # http://localhost:5175
```

```sh
bun run typecheck
bun run test
bun run build
bun run preview      # http://localhost:4173
```

Optional public environment (see `.env.example`): `VITE_RPC_URL` defaults to a public Sepolia
RPC. `VITE_KEYCHAIN_URL` and `VITE_API_URL` default to `https://sepolia.kamui.page`. Set either
to empty, or use the header toggle, to fall back to the in-app demo keychain.

The pepper service at `https://pepper-sepolia.kamui.page` is live and origin-allowlisted.
Direct calls from *this demo’s* origin are refused (`ORIGIN_NOT_ALLOWED`); the hosted
keychain’s origin is already allowed, which is why Connect does not need this demo to be
pepper-allowlisted. `https://api-sepolia.kamui.page` was not reachable (TLS) when this was
written; the keychain talks to its own `/api` instead.

The SDK is vendored from `starknet-innovation/kamui` at commit
`a6e491c2a115ce5489ffbd6a45d93f3c1840afea` under `vendor/kamui-sdk/` (MIT). Import is
source-only, matching the upstream package.

## Feature map

| Feature | Where it is demonstrated | What the playground does |
|---|---|---|
| What Kamui is | [Overview](#overview) | Product framing, current Sepolia/Google scope, why this is not Argent or Braavos |
| Social login | [Social login](#social-login) | Explainer of what the hosted keychain does after Connect: Google sign-in, pepper and recovery stay on `sepolia.kamui.page`. This demo never receives a Google token |
| Pepper recovery file | [Pepper file](#pepper) | `exportPepper`, `serializePepperFile`, `parsePepperFile`, `pepperFileMatchesLogin`, `pepperFromFile` |
| Deterministic address | [Account address](#address) | `identity`, `accountAddress`, `accountAddressFromLogin`, `constructorCalldata`, `NO_PEPPER` |
| Wallet dashboard (after sign-in) | top of the page | Account, balances, send STRK/ETH, approve, ping, generic and read-only calls, activity. Writes use `beginExecute`. |
| Keychain connect | [Keychain connect](#keychain) | `beginConnect` / `finishConnect` against `https://sepolia.kamui.page` by default; in-app demo keychain as a fallback toggle |
| Session scopes | [Session scopes](#sessions) | Scope builder run through `assertValidSession` and `sessionProblems`; blocked entry points |
| Spending policies | [Spending policies](#spending) | `unlimitedTokenCalls` and SNIP-41 Part H limits |
| Sponsored session calls | [Sponsored calls](#sponsored) | `sessionCall` + `sponsor` against the Sepolia Target `ping()`. Labeled, not live, on this static site: sending needs a server that injects a private sponsor token (see `apps/demo-dapp/server.ts`) |
| Out-of-scope refusal | [Out-of-scope](#out-of-scope) | A ping-only session vs. an unlimited `transfer`, via `sessionProblems` |
| One-off execute | [One-off execute](#execute) | `describeCall`, `executeProblems`, `beginExecute` (approve 1.5 STRK; a call to the account is refused) |
| Token amounts | [Token amounts](#tokens) | `formatTokenAmount`, `describeAmount`, `isUnlimitedAmount`; live `readTokenInfo` on Sepolia for STRK, ETH and the Target contract |
| Self-paid sessions | [Self-paid sessions](#self-paid) | `createSessionAccount`, `maxFeePerTx`, `skipValidate: false`; no funded account is shipped |
| Owner keys | [Owners](#owners) | Up to 5 slots; `signNewOwner`, `addOwnerCall`, `removeOwnerCall`; recovery replaces the oldest |
| Session registry | [Session registry](#registry) | `registryContentHash`, `registryMessageHash`, `signRegistryRequest`, `parseRegistryList` (untrusted input) |
| Session revocation | [Revocation](#revocation) | `revokeSessionCall`, `revokeAllSessionsCall`, epoch / owner-change behaviour |
| Account reader | [Account reader](#reader) | Live `KamuiReader` on Sepolia: owners, anchor, epoch, identity, SRC-5 interfaces |
| Outside execution | [Outside execution](#outside) | `ownerOutsideExecution`, `sessionOutsideExecution`, `ANY_CALLER`, reserved session nonces |
| Client-side proving | [Client proving](#proving) | `browserRecoverBackend` flow, V2 program constants, `recoveryMessage`; the Wasm prover is not shipped here |
| Security model | [Security](#security) | Origin/referrer checks, vault, CSP, redirects vs iframe, trust assumptions, not-yet-built items |

The in-app demo keychain (path `/keychain/connect` and `/keychain/execute`) is itself a
demonstration of the keychain side: `parseConnectRequest`, `sessionProblems`,
`parseExecuteRequest`, `executeProblems`, `describeCall`, `resultUrl`.

## What this demo cannot do live (and why)

These are real Kamui features, shown as explainers or SDK playgrounds, but they cannot be
exercised end-to-end against Sepolia from this frontend alone:

| Feature | Why |
|---|---|
| Pepper fetch, deploy and recover *from this origin* | These run on the hosted keychain when you Connect, not in this demo. Direct calls from this origin to `https://pepper-sepolia.kamui.page` are still refused (`ORIGIN_NOT_ALLOWED`); `https://api-sepolia.kamui.page` still failed a TLS handshake when last checked. Neither blocks Connect. |
| Sponsored `ping()` (session registration itself is live via Connect) | After Connect, the session is registered on chain by the keychain. Sending a sponsored call still needs a **server-side** `SPONSOR_SERVER_TOKEN`, injected the way kamui’s `apps/demo-dapp/server.ts` does on `/api/sponsor`. A static GitHub Pages site cannot hold that token, and `https://sepolia.kamui.page/sponsor` is not a public gateway (404). Set `VITE_SPONSOR_URL` to your own proxy to enable the send. One-off execute still works: the keychain submits that transaction itself. |
| Self-paid session transactions | Needs a session with `maxFeePerTx > 0` registered on chain and an account funded with test STRK. |
| Client-side SNIP-36 proving in this page | The Wasm runtime lives in the Kamui keychain (large assets, desktop Chromium memory64, tens of seconds). First-deployment and hosted-origin acceptance are still pending upstream. |
| Apple sign-in | Implemented in the SDK, deferred in the current Google-only rollout. |
| Override recovery | In the contracts (7-day delay); the SDK does not yet expose the calls, and it has not been exercised with a pepper. |
| AVNU paymaster | Optional backend transport, Sepolia-only, not tested live. |
| Wallet-standard connector, iframe/popup modes | Not built. Apps use the redirect helpers. |
| Pepper-file passphrase protection | Not implemented in the SDK. |
| Argent / Braavos wallet connect | Not a Kamui feature. Kamui is its own embedded wallet; apps redirect to the Kamui keychain. |

## Deployment

The GitHub Actions workflows are in [`.github/workflows/`](.github/workflows/). Pages is
enabled with **Source** set to **GitHub Actions**, and deploys from `main`.

This repository is **public**. GitHub Pages serves the site at
[https://starknet-innovation.github.io/kamui-demo/](https://starknet-innovation.github.io/kamui-demo/).

The Vite `base` path is taken from `VITE_BASE_PATH` if that is set, otherwise from
`GITHUB_PAGES=1` (which the current Pages workflow already sets) as `/kamui-demo/`,
and otherwise `/` for local dev and CI. The keychain `redirectUri` is this site’s base
(`https://starknet-innovation.github.io/kamui-demo/` on Pages, `http://localhost:5175/` locally).
The answer comes back in the URL fragment (`#kamui=…`); `finishConnect` runs on load. The SPA
`404.html` fallback uses Vite’s `import.meta.env.BASE_URL`.

Optionally, the Pages workflow can pass `actions/configure-pages`’s `base_path`
into the build instead of relying on `GITHUB_PAGES=1`:

```yaml
- id: pages
  uses: actions/configure-pages@v5
- run: bun run build
  env:
    VITE_BASE_PATH: ${{ steps.pages.outputs.base_path }}
```

That is not required for the public project-site URL: `GITHUB_PAGES=1 bun run build`
already produces the `/kamui-demo/` base.

No secrets are required for the static deploy. The hosted keychain is the default. Sponsored
transactions need a server you control (never bake relayer keys, sponsor tokens, or KMS
credentials into this frontend). The reference is kamui’s `apps/demo-dapp/server.ts`, which
proxies `/api/sponsor` and sets `x-kamui-sponsor-token`.

## Live checks (Sepolia)

`bun run test:live` runs Vitest suites under `live/` against the hosted Sepolia deployment
(network required; `bun run test` stays offline and does not run them). The workflow
[`.github/workflows/live.yml`](.github/workflows/live.yml) runs them every 30 minutes and on
demand. They are not run on pull requests.

### Smoke checks (no sign-in)

`live/smoke/` uses only public endpoints, no credentials, and makes no on-chain writes:

- **Keychain** (`live/smoke/keychain.live.test.ts`): `/config.json` has exactly the reviewed set
  of keys, the expected account class hash, JWK registry and pepper URL, and nothing that looks
  private. `/api/health/api` reports `ok`, `SN_SEPOLIA`, `deploys` and `pepper_service`;
  `/api/live` answers `{"ok":true}`; `/api/metrics` is 404 (blocked at Cloud Armor).
- **Pepper** (`live/smoke/pepper.live.test.ts`): `/health` answers 200, and a `POST /v1/pepper`
  from a non-allowlisted origin is refused with `ORIGIN_NOT_ALLOWED` before its body is read.
- **Direct Cloud Run URLs** (`live/smoke/direct-urls.live.test.ts`): the API, keychain and pepper
  `run.app` URLs do not answer from the internet (403/404 or connection refused).
- **TLS** (`live/smoke/tls.live.test.ts`): both hosts present a valid certificate that expires
  more than 14 days from now.
- **On-chain** (`live/smoke/chain.live.test.ts`): the account class is declared, the JWK
  registry is deployed, and the relayer holds more than 100 STRK.

Expected addresses and the config key list are in `live/smoke/expected.ts`. When config.json
gains a key, review it for private data and add it there.

| Variable | Default | Purpose |
|---|---|---|
| `KAMUI_KEYCHAIN_URL` | `https://sepolia.kamui.page` | Keychain (and its `/api`) under test |
| `KAMUI_PEPPER_URL` | `https://pepper-sepolia.kamui.page` | Pepper service under test |
| `KAMUI_RPC_URL` | public Sepolia RPC, then a fallback | Starknet RPC for the on-chain reads |
| `KAMUI_RELAYER_MIN_STRK` | `100` | Relayer balance threshold |
| `KAMUI_TLS_MIN_DAYS` | `14` | Certificate expiry threshold |
| `KAMUI_DIRECT_URLS` | the Sepolia `run.app` URLs | Comma-separated URLs that must not be reachable |
| `KAMUI_DEPLOY_WAIT_MIN` | `0` (`12` in the workflow) | Minutes to wait before the checks while the API answers 403 or 503, as it does during a deploy |
| `KAMUI_LIVE_XFF` | unset | `1` enables the manual forged-`X-Forwarded-For` check |

`KAMUI_LIVE_XFF=1 bun run test:live` sends a handful of requests with forged and malformed
`X-Forwarded-For` headers and checks they are answered normally. It is manual and never
scheduled. Checking that a forged header cannot move a client into a fresh rate-limit bucket
needs enough requests to reach the limit, which can get the caller's IP banned by Cloud Armor;
do that by hand after a deploy.

### Test account flows

Tier 2 exercises the authenticated, owner-signed and paid paths of the hosted Sepolia API without a Google sign-in in CI. It uses a dedicated Kamui test account with an extra Stark owner key that exists only as a CI secret.

| File | Needs | Cost | What it checks |
|---|---|---|---|
| `refusals.live.test.ts` | nothing (always runs) | free | `/sponsor` without app credentials is refused (`APP_AUTH_REQUIRED`). `/wallet/sponsor` refuses a body without an account, non-felt calldata, a caller other than `ANY_CALLER`, a STRK transfer, a permitted call mixed with a transfer, `upgrade`, a session-shaped signature, a window over 15 minutes, an expired window, and an undeployed account. The registry refuses a stale timestamp, a session-shaped signature and an undeployed account. Each refusal is asserted by status and error code, with no transaction hash in the response. |
| `account.live.test.ts` | `KAMUI_E2E_ACCOUNT`, `KAMUI_E2E_OWNER_KEY` | free | The account is deployed with the pinned class, and the CI key is one of its owners. If either check fails, the error names the setup step to run. A management call signed by a non-owner gets `401 WALLET_BAD_OWNER_SIGNATURE` and its nonce stays unused on chain. A STRK transfer from the account is refused. The registry flow puts, lists and removes a record signed by the CI key. Replaying a signed list request is refused (`REPLAYED`). |
| `wallet.live.test.ts` | the above + `KAMUI_E2E_PAID=1` | **2 sponsored wallet transactions** | Grants a session through `/wallet/sponsor`, signed by the CI key: scoped to `Target.ping`, sponsored-only, 1 call, 15 minutes, with a 1-fri STRK spending policy. After the transaction lands it reads back the session, its scope and the policy. It resends the same signed grant, which must be refused as `409 WALLET_NONCE_USED` (free). Then it revokes the session in the same run and checks it is gone. |

Every file first checks that the RPC chain id and `/api/health/api` both say `SN_SEPOLIA`, and refuses to run otherwise.

Each refusal in the free checks comes from a check that runs before the fee estimate and the budget debit (`wallet-sponsor.ts`, `sponsor.ts`, `registry.ts` in kamui). The accounts are random undeployed addresses or the test account, and the signatures come from throwaway keys. So none of these requests could be paid for, even if a check went missing.

Not covered:
- **A session send.** App sponsorship (`/sponsor`) is off in the live funding policy. A self-paid send would need STRK in the test account and a session with a fee cap, so the account would pay for every run.
- **Owner add or remove.** Either one revokes every session on the account. Only the bootstrap below does it.

**Variables.** `KAMUI_E2E_ACCOUNT` (repository variable), `KAMUI_E2E_OWNER_KEY` (repository secret), `KAMUI_E2E_PAID` (`1` to run the paid file). `KAMUI_KEYCHAIN_URL` defaults to `https://sepolia.kamui.page`; the API is `<keychain>/api`. `KAMUI_RPC_URL` defaults to `https://sepolia.nodes.starknet.org/rpc/v0_10`.

#### Cost per run

- **Free files.** About 20 API requests and a few RPC reads. The `sponsor` route allows 30 requests a minute per client, so these stay under it.
- **Paid file.** Two wallet transactions, paid by the hosted relayer in test STRK; the test account needs no STRK.

  Against the live funding policy, each run uses:
  - 2 of the account's 10 wallet transactions per hour;
  - 2 of the 100 wallet transactions per hour across all accounts;
  - 2 of the 200 transactions per hour across everything;
  - each transaction's worst-case fee reservation, counted against the account's 5 STRK per hour of wallet fees.

  The reservation is the estimate's maximum resource bounds, not the fee actually paid. Record the real figure from the first run's receipts.

The workflow runs every 30 minutes, so set `KAMUI_E2E_PAID=1` only on a daily schedule or on `workflow_dispatch`, never on the half-hourly smoke run. `.github/workflows/live.yml` does this: the 06:17 UTC daily run and a manual run with `paid` checked set it. The paid flows never retry: a second attempt after an uncertain answer is how budgets get spent. If the revoke fails, the leftover session is harmless. It can only call `Target.ping`, can't be sponsored, allows one call, and expires within 15 minutes.

#### One-time setup

1. **Create a dedicated Google account** for this, owned by the team (shared recovery and 2FA held by the team), never a personal one. Its only use is to own the Sepolia test account.
2. **Deploy the account.** In a fresh browser profile, sign in at <https://sepolia.kamui.page> with that Google account.
   - The keychain deploys the account, which uses a sponsored deployment, and shows its address on the account page.
   - Do **not** click "Replace this device key with a passkey": the next step needs the device key. Adding a passkey *and keeping* the device key is fine.
3. **Export the test account's device key** from that tab. The keychain keeps it encrypted in IndexedDB under a non-extractable AES key, and only code running on the keychain's own origin can decrypt it.
   - Why: adding an owner must be signed by an existing owner. The hosted keychain's account page only adds passkeys and wallets, never a bare Stark key, and no app can ask it to. The keychain refuses an app's calls to the account itself and refuses to sign outside executions as messages, which rules out the demo dashboard's `addOwnerCall` / `signNewOwner`.
   - The export procedure is deliberately not published in this public repository: a "paste this into DevTools to copy your key" snippet is exactly what phishing pages ask for. Maintainers get it from the team's internal runbook. Use it only for this dedicated test account, in a fresh browser profile.

4. **Run the bootstrap** from this repository, `gh` logged in with rights to set secrets and variables on the repo. Dry-run first:

   ```sh
   bun scripts/e2e-owner-key.ts --account 0x<test account> --dry-run
   pbpaste | bun scripts/e2e-owner-key.ts --account 0x<test account>
   pbcopy < /dev/null   # clear the clipboard
   ```

   On Linux, use `xclip -o -selection clipboard` in place of `pbpaste`.

   The script:
   - checks Sepolia, the pinned class, that the piped key is an owner, and that the account has room for another owner;
   - generates a fresh Stark key and pipes it straight into `gh secret set KAMUI_E2E_OWNER_KEY` on stdin;
   - sets the repository variable `KAMUI_E2E_ACCOUNT`;
   - adds the new key as an owner through `/api/wallet/sponsor` (one sponsored wallet transaction);
   - checks `is_owner`, and prints only the new **public** key.

   Neither private key is printed, logged, written to disk or passed as an argument. The owner change revokes every session on the account.
5. **Keep the browser profile.** Its device key is the human owner you use to remove or rotate the CI key. Record the printed CI public key next to the secret, for example in the secret's description in your password manager.
6. **Enable the paid file** on a daily or manual run with `KAMUI_E2E_PAID: 1`. The account needs no funding.

#### Rotate or remove the CI key

- **Remove.** Open <https://sepolia.kamui.page> in the browser profile from setup. Under "Owners", click **Remove** on the device-key row whose key matches the CI public key; the table shows its first 10 and last 6 characters. That's one sponsored transaction, and it ends every session. Then run `gh secret delete KAMUI_E2E_OWNER_KEY -R starknet-innovation/kamui-demo`. The account checks skip again once the secret is gone.
- **Rotate.** Run steps 3–4 again. This adds a new CI key and overwrites the secret. Then remove the old CI key as above. Doing it in this order means the scheduled checks only meet a non-owner key during the minute the script runs.
- **Suspected leak.** Remove the CI key first, then delete or rotate the secret.

#### Security note

The CI key and the exported device key control only a Sepolia test account that holds test STRK (none is needed). Never reuse either key, the Google test account or this bootstrap on mainnet or on a personal account. The tests never print the key. `live/account/env.ts` reads it through one function, which reports problems only in fixed sentences, and the key never goes into snapshots or assertion values.

## Stack

Vite 6, React 18, TypeScript, starknet.js 10.8.0, the vendored `@kamui/sdk`. Tests are Vitest
(no network) plus an optional Playwright screenshot pass (`bun run screenshots`).
