// Runs once, before every live check file.
import { waitForDeploy } from './lib/deploy-wait';
import { envNumber, KEYCHAIN_URL } from './lib/env';
import { request } from './lib/http';

export default async function setup(): Promise<void> {
  await waitForDeploy({
    probe: async () => (await request(`${KEYCHAIN_URL}/api/health/api`)).status,
    maxMs: envNumber('KAMUI_DEPLOY_WAIT_MIN', 0) * 60_000,
  });
}
