// Cloudflare Worker that starts the "Auto-update golf data" workflow on time.
//
// Why this exists: GitHub runs scheduled workflows late or skips them, which
// left gaps of up to nine hours between updates. Cloudflare's timer calls
// GitHub and starts the same workflow. The workflow's own schedule stays on
// as a backup.
//
// Setup (one-time):
// 1. GitHub → Settings → Developer settings → Fine-grained tokens → Generate
//    new token. Repository access: only this repository. Permissions: Actions,
//    read and write. Nothing else.
// 2. Cloudflare dashboard → Workers & Pages → create a Worker named
//    "golf-update-timer" and replace its code with this file.
// 3. In the Worker: Settings → Variables and Secrets → add a Secret named
//    GITHUB_TOKEN with the token from step 1.
// 4. In the Worker: Settings → Triggers → Cron Triggers → add "7,37 * * * *".
//
// When the token expires, runs show as errors under Settings → Trigger Events
// → View events. Make a new token and update the secret.
//
// There is no fetch handler on purpose: visiting the Worker's URL can't start
// an update.

const DISPATCH_URL =
  'https://api.github.com/repos/soyboitech/istrumpgolfing.today/actions/workflows/auto-update.yml/dispatches';

const updateTimer = {
  async scheduled(_controller, env) {
    if (!env.GITHUB_TOKEN) throw new Error('The GITHUB_TOKEN secret is missing');

    const response = await fetch(DISPATCH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'update-timer', // GitHub rejects requests without one
      },
      body: JSON.stringify({ ref: 'main' }),
    });

    // Throwing marks the run as failed in Cloudflare's event list.
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`GitHub answered ${response.status}: ${detail}`);
    }
    console.log('Started the golf data update');
  },
};

export default updateTimer;
