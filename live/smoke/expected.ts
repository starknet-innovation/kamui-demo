// What the hosted Sepolia deployment is expected to publish. Update these when the deployment
// is intentionally changed (new account class, new registry, new relayer).
// Since 2026-12-11 hosted Sepolia runs in the kamui-offchain-sepolia and kamui-pepper-sepolia
// projects (kamui-offchain docs/sepolia-project-split.md), with the registry deployed at block
// 19487744 and a new KMS relayer.
// Since 2026-12-24 new accounts use the upgradeable account class (kamui
// contracts/next-account-classes.txt); the registry address did not change.
// Then versions 2 and 3 of that class (kamui contracts/account-classes-v2.txt and
// account-classes-v3.txt), with the same registry.

export const EXPECTED = {
  chain: 'SN_SEPOLIA',
  accountClassHash: '0x50a4bf1f8c4491c31e02b237d6ccadb9e727c1f98f9227e33ddd71ba2d5e2b8',
  jwkRegistry: '0x7cb870e570a286ecea871866723ad148693273c1227cacff1cc213415e2e8a2',
  relayer: '0x219cb7389f68f1ed180852a99e815fb8c9ddd5589cb6e7308752463032d8898',
  strkToken: '0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d',
  ethToken: '0x049d36570d4e46f48e99674bd3fcc84644ddd6b96f7c741b1562b82f9e004dc7',
  /** Keys of the keychain's /config.json. A new key must be reviewed (is it public?) and added. */
  configKeys: [
    'apiUrl',
    'appleClientId',
    'browserProving',
    'chain',
    'classHash',
    'discordClientId',
    'facebookClientId',
    'googleClientId',
    'jwkRegistry',
    'legacyClasses',
    'locales',
    'measureProof',
    'nftCollections',
    'pepperUrl',
    'pollMs',
    'presets',
    'prover',
    'proverExecutor',
    'proverReady',
    'proverRpcUrl',
    'redirectUri',
    'rpcFallbackUrl',
    'rpcUrl',
    'sweepTokens',
    'twitchClientId',
    'upgrades',
  ],
} as const;
