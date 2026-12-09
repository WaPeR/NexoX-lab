// Disparador fiable de la generación de noticias.
//
// GitHub no registra ejecuciones `schedule` en este repositorio, así que este
// Worker (con Cron Trigger) llama a la API de GitHub para lanzar el workflow
// "Generar noticias" en las franjas de España. El token va como secreto
// (GITHUB_TOKEN) y solo necesita permiso de Actions: Read and write.
//
// Franjas (hora de España): 07:00, 08:30, 10:00, 11:30, 13:00, 15:00, 16:30,
// 18:00, 19:30 y 21:00. El cron del Worker corre cada 5 minutos y aquí se
// comprueba la hora local, de modo que el cambio horario no afecta.

const OWNER = 'WaPeR';
const REPO = 'NexoX-lab';
const WORKFLOW = 'news-drafts.yml';

// Minutos desde medianoche de cada franja.
const SLOTS = [420, 510, 600, 690, 780, 900, 990, 1080, 1170, 1260];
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

async function dispatch(env) {
  const response = await fetch(
    `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
    {
      method: 'POST',
      headers: githubHeaders(env),
      body: JSON.stringify({ ref: 'main', inputs: { count: '1', publish: 'true' } })
    }
  );
  if (response.status === 204) return { dispatched: true };
  return { dispatched: false, status: response.status, body: await response.text() };
}

async function maybeDispatch(env, now) {
  const minutes = madridMinutes(now);
  const inWindow = SLOTS.some((slot) => Math.abs(minutes - slot) <= TOLERANCE_MINUTES);
  if (!inWindow) return { skipped: 'fuera de franja', madridMinutes: minutes };

  const previous = await lastRunAt(env);
  if (previous && now.getTime() - previous < DEDUPE_MINUTES * 60 * 1000) {
    return { skipped: 'ya hay una ejecución reciente', lastRun: new Date(previous).toISOString() };
  }

  return dispatch(env);
}

export default {
  async scheduled(controller, env, ctx) {
    const result = await maybeDispatch(env, new Date());
    console.log('news-cron:', JSON.stringify(result));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.searchParams.get('dispatch') === '1') {
      return Response.json(await dispatch(env));
    }
    const now = new Date();
    const minutes = madridMinutes(now);
    return Response.json({
      madrid: new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid',
        dateStyle: 'full',
        timeStyle: 'medium'
      }).format(now),
      inWindow: SLOTS.some((slot) => Math.abs(minutes - slot) <= TOLERANCE_MINUTES),
      lastRun: (await lastRunAt(env)) ?? null
    });
  }
};
