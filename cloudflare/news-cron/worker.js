const OWNER = 'WaPeR';
const REPO = 'NexoX-lab';
const WORKFLOW = 'news-drafts.yml';

// Cada tanda (4 noticias) se genera media hora antes de su primera
// publicación y se publica una pieza cada dos horas (hora de Madrid).
const BATCH_COUNT = 4;
const SLOTS = [
  { at: 450, action: 'generate' }, // 07:30
  { at: 480, action: 'publish' }, // 08:00
  { at: 600, action: 'publish' }, // 10:00
  { at: 720, action: 'publish' }, // 12:00
  { at: 840, action: 'publish' }, // 14:00
  { at: 930, action: 'generate' }, // 15:30
  { at: 960, action: 'publish' }, // 16:00
  { at: 1080, action: 'publish' }, // 18:00
  { at: 1200, action: 'publish' }, // 20:00
  { at: 1320, action: 'publish' } // 22:00
];
const TOLERANCE_MINUTES = 6;
const DEDUPE_MINUTES = 20;

function madridMinutes(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour').value);
  const minute = Number(parts.find((part) => part.type === 'minute').value);
  return hour * 60 + minute;
}

function slotFor(minutes) {
  return SLOTS.find((slot) => minutes >= slot.at && minutes - slot.at <= TOLERANCE_MINUTES) ?? null;
}

function githubHeaders(env) {
  return {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'NexoX-cron',
    'X-GitHub-Api-Version': '2022-11-28'
  };
}

async function lastRunAt(env) {
  const response = await fetch(
    `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/runs?per_page=1`,
    { headers: githubHeaders(env) }
  );
  if (!response.ok) return null;
  const data = await response.json();
  const run = data?.workflow_runs?.[0];
  return run ? Date.parse(run.created_at) : null;
}

async function dispatch(env, slot) {
  const inputs =
    slot.action === 'publish'
      ? { mode: 'publish' }
      : { mode: 'generate', count: String(BATCH_COUNT), queued: 'true', publish: 'false' };
  const response = await fetch(
    `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
    {
      method: 'POST',
      headers: githubHeaders(env),
      body: JSON.stringify({ ref: 'main', inputs })
    }
  );
  if (response.status === 204) return { dispatched: true, action: slot.action };
  return { dispatched: false, status: response.status, body: await response.text() };
}

async function maybeDispatch(env, now) {
  const minutes = madridMinutes(now);
  const slot = slotFor(minutes);
  if (!slot) return { skipped: 'fuera de franja', madridMinutes: minutes };

  const previous = await lastRunAt(env);
  if (previous && now.getTime() - previous < DEDUPE_MINUTES * 60 * 1000) {
    return { skipped: 'ya hay una ejecución reciente', lastRun: new Date(previous).toISOString() };
  }

  return dispatch(env, slot);
}

export { slotFor };

export default {
  async scheduled(controller, env, ctx) {
    const result = await maybeDispatch(env, new Date());
    console.log('news-cron:', JSON.stringify(result));
  },

  async fetch(request, env) {
    const now = new Date();
    const minutes = madridMinutes(now);
    const slot = slotFor(minutes);
    return Response.json({
      madrid: new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid',
        dateStyle: 'full',
        timeStyle: 'medium'
      }).format(now),
      inWindow: Boolean(slot),
      action: slot?.action ?? null,
      lastRun: (await lastRunAt(env)) ?? null
    });
  }
};
