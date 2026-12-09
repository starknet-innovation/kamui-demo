// What the hosted Sepolia deployment is expected to publish. Update these when the deployment
// is intentionally changed (new account class, new registry, new relayer).

export const EXPECTED = {
  chain: 'SN_SEPOLIA',
  accountClassHash: '0x1e128dae2cb709cac9263afa1c6fdb33f7f1f5c2d969547d9739326d08399f6',
  jwkRegistry: '0x4bc2b2afcce053e788511a851e6aeb004d18adb243df4fe852e1b727bd09808',
  relayer: '0x37ae11f23d0ad2633c0078694ab71e74bfac7cdbbddd768537837ca49446e7f',
  strkToken: '0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d',
  /** Keys of the keychain's /config.json. A new key must be reviewed (is it public?) and added. */
  configKeys: [
    'apiUrl',
    'appleClientId',
    'classHash',
    'googleClientId',
    'jwkRegistry',
    'pepperUrl',
    'pollMs',
    'proverExecutor',
    'proverReady',
    'proverRpcUrl',
    'redirectUri',
    'rpcFallbackUrl',
    'rpcUrl',
    'verifierClasses',
  ],
} as const;
