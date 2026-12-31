import { writeFile, readFile, readdir, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  buildPublishQueue,
  decodeHtmlEntities,
  detectPlatforms,
  editorialRank,
  extractArticleText,
  extractJson,
  findSameStory,
  hasSponsoredMarker,
  isBlockedCommercialTopic,
  isEditorialContent,
  isFresh,
  isNearDuplicate,
  nextPublishSlots,
  parseFrontmatter,
  renderDraft,
  slugify,
  titleTokens,
  recoverArticle,
  validateArticle
} from './news-lib.mjs';

const FEED_URL = process.env.NEWS_FEED_URL || 'https://gamebeeper.gg/feed.json';
const NEWS_DIR = path.resolve('src/content/news');
const PROCESSED_FILE = path.resolve('scripts/processed-news.json');
const LAST_RUN_FILE = path.resolve('scripts/last-run.json');
const QUEUE_FILE = path.resolve('scripts/publish-queue.json');

const DRY_RUN = process.argv.includes('--dry-run');
const PUBLISH = ['1', 'true', 'yes'].includes(String(process.env.PUBLISH ?? '').toLowerCase());
// Tanda automática: crea las noticias como borradores y las reparte en las
// próximas franjas de publicación (08:00, 10:00, 12:00 y 14:00 o las de tarde).
const QUEUED = ['1', 'true', 'yes'].includes(String(process.env.QUEUED ?? '').toLowerCase());
const MAX_DRAFTS = positiveInt(process.env.MAX_DRAFTS, 4);
const MAX_AGE_DAYS = positiveInt(process.env.MAX_AGE_DAYS, 5);
const MAX_PER_SOURCE = positiveInt(process.env.MAX_PER_SOURCE, 2);
const MAX_PER_CATEGORY = positiveInt(process.env.MAX_PER_CATEGORY, 3);
const MAX_STORED_TITLES = 1500;
const AI_DELAY_MS = positiveInt(process.env.AI_DELAY_MS, 1200);
const AI_MODEL = process.env.CF_AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
// Límites para no agotar la asignación diaria de neuronas de Workers AI.
const AI_MAX_CALLS = positiveInt(process.env.AI_MAX_CALLS, 10);
const AI_MAX_ATTEMPTS = positiveInt(process.env.AI_MAX_ATTEMPTS, 2);
const AI_MAX_TOKENS = positiveInt(process.env.AI_MAX_TOKENS, 900);
const CF_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const CF_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

// Feeds de devlogs: mucho volumen y poco valor informativo para portada.
const BLOCKED_SOURCE_IDS = new Set(['itch-io-blog']);
const BLOCKED_CATEGORIES = new Set(['Devlog', 'Esports', 'eSports']);

// Titulares de relleno o sensacionalistas que no aportan información útil.
const LOW_VALUE_TITLE = /\b(meltdown|goes viral|claps back|internet reacts|you won'?t believe|shocking)\b/i;

// El feed agrega medios generalistas: exige una señal clara de videojuegos.
const GAMING_SIGNAL =
  /\b(videojuego|videojuegos|game|games|gaming|steam|playstation|ps5|ps4|xbox|nintendo|switch|pc|dlc|patch|update|rpg|shooter|roguelite|roguelike|indie|esports|console|joy-?con|controller|gpu|nvidia|amd|intel|unity|unreal|mod|speedrun|multiplayer|co-?op|fps|mmo|moba|battle royale|early access|remake|remaster|port|launch|release date)\b/i;

// Deportes electrónicos: se excluyen para centrarse en videojuegos.
const ESPORTS_TITLE =
  /\b(esports?|e-?sports|valorant|league of legends|dota|counter-?strike|cs2|overwatch league|rocket league|cod league|call of duty league|roster|qualifiers?|scrim|grand finals?|playoffs?|kickoff|lineup|free agent|transfer window|worlds|the international|blast premier|iem|esl|faceit)\b/i;

// Temas ajenos al videojuego: bolsa, demandas, cine, televisión y adaptaciones.
const OFF_TOPIC =
  /\b(accionistas?|shareholders?|demandad[oa]|lawsuit|sues|sued|stock price|shares? (fall|rise|drop|jump)|quarterly (results|earnings)|box office|comic|comics|manga|anime series|tv show|tv series|movie|movies|film|films|cinema|live-action|paramount|netflix|hbo|theatrical|the big screen|in theatres|in theaters|cinematic universe)\b/i;

// Guías, mantenimientos, encuestas y adaptaciones que no son noticia de videojuegos.
const NON_NEWS_TITLE =
  /\b(tier list|best hero|best characters|best .{0,30}build|loadout|guide|walkthrough|how to|codes|maintenance|when will|server status|wrap-?up|poll|peanuts|comic|comics|box office|tv show|tv series|episode \d+|adapted (for|into)|for tv|on sale|save \d+%|\d+% off|deal of the day|discount|coupon|prime day)\b/i;

// Portátiles de oficina o empresariales: hardware que no es noticia de videojuegos.
const NON_GAMING_HARDWARE = /\b(elitebook|probook|thinkpad|chromebook|business laptop|office laptop)\b/i;

// Ofertas, rebajas y guías de regalos: no son noticia.
const DEALS_AND_GIFTS =
  /\b(ofertas?|descuentos?|rebajas?|chollos?|gangas?|regalos?|deals?|discounts?|gift(s| guide)?|buying guide|black friday|cyber monday)\b/i;

// Gadgets y comparativas de compra: no son noticia de videojuegos.
const GADGET_ROUNDUP =
  /\b(gadgets?|hardware (?:awards?|highlights?|round-?ups?)|top picks?|best (?:pc |gaming |wireless )*(?:gadgets?|accessories|headsets?|keyboards?|mice|mouse|controllers?|gamepads?|monitors?|handhelds?|docks?)|mejores (gadgets?|accesorios|auriculares|teclados|ratones|mandos|monitores)|round-?up|we only gave)\b/i;

// Listas y calendarios de lanzamientos: son recopilaciones, no noticias.
const RELEASE_ROUNDUP =
  /\b(lanzamientos? .{0,40}(de la semana|jap[oó]n|semanales)|calendario de lanzamientos|japanese .{0,30}releases?|weekly .{0,30}releases?|this week'?s .{0,30}releases?|releases? (for|this week)|these .{0,20}games (?:are )?coming to|games (?:are )?coming to .{0,20}next week|coming to .{0,20}next week)\b/i;

// Tecnología ajena al juego: memorias HBM, investigación con IA o aprendizaje automático.
const NON_GAMING_TECH =
  /\b(hbm[234]?|high[- ]bandwidth memory|memoria hbm|isscc|agentes? de (ia|inteligencia artificial)|ai agents?|large language models?|llms?|machine learning|aprendizaje autom[aá]tico|ntdev|tiny11)\b|\bwindows (?:10|11)\b.{0,80}\b(?:mod|tool|boot|shutdown|logging|registry|explorer|taskbar|start menu)\b/i;

// Cotilleos sobre actores o famosos: no son información de videojuegos.
// Excepción manual: la noticia de GTA 6 del 11/12/2026 se conserva publicada.
const CELEBRITY_GOSSIP =
  /\b(dating|romance rumors?|relationship rumors?|celebrity gossip|rumores? de romance|romance entre (actores|famosos)|relaci[oó]n (amorosa|sentimental)|noviazgo|vida amorosa)\b/i;

const SYSTEM_PROMPT = `Eres redactor de NexoX, un medio digital en español sobre videojuegos.
Recibes el titular, un extracto y, cuando está disponible, el texto de una noticia publicada por otro medio. Debes reescribirla en español con tus propias palabras y con el estilo de NexoX.

Reglas estrictas:
- Usa los datos concretos del material (fechas, cifras, nombres, plataformas, cambios) y no inventes otros que no aparezcan.
- Sí puedes añadir contexto general y análisis (por qué importa, qué implica para los jugadores, antecedentes conocidos del juego o de la industria), siempre que no inventes hechos concretos, cifras ni citas.
- Escribe un artículo completo de CUATRO párrafos separados por una línea en blanco, entre 1.100 y 1.500 caracteres en total. No lo acortes aunque el material de origen sea breve.
  1. Entrada: la noticia principal en la primera frase (qué, quién, cuándo).
  2. Detalles: lo que aporta el artículo (cambios, fechas, plataformas, cifras).
  3. Contexto: antecedentes o implicaciones para el juego o la industria.
  4. Cierre: qué significa para los jugadores, sin repetir lo ya dicho.
- No repitas la misma idea, crítica o dato en dos párrafos: cada párrafo debe aportar información nueva.
- Prohibido rellenar con frases genéricas como "ofrece una experiencia única", "agrega nuevas características y contenido", "ya está disponible", "se espera su lanzamiento" o "estos cambios buscan mejorar la experiencia". Cada frase debe aportar información.
- Tono informativo, claro y directo. Sin sensacionalismo ni clickbait.
- Escribe siempre en español de España, incluidos el titular y la descripción. No uses palabras ni frases en inglés salvo nombres propios de juegos, empresas, plataformas o productos; traduce el resto (por ejemplo, "oneself" → "uno mismo", "gamer" → "jugador").
- Cíñete a videojuegos y su industria: no escribas sobre gadgets o accesorios de compra, memorias HBM, centros de datos, investigación sobre inteligencia artificial ni ciberseguridad.
- Línea editorial: prioriza juegos multiplataforma y noticias de Xbox o PC, además de Steam, requisitos y componentes de PC relevantes; no redactes piezas centradas en exclusivas de Nintendo o PlayStation.
- Solo noticias con un hecho concreto (anuncio, lanzamiento, retraso, actualización, cifras, declaraciones). Descarta editoriales, artículos de opinión, reportajes, impresiones, ensayos personales o historias de vida de periodistas o jugadores (por ejemplo "The Year of Burnout" o cómo un juego le ayudó a recuperar su pasión), entrevistas y perfiles (por ejemplo "Does This Man Have the Strangest Job at an XBOX Studio?"), crónicas, listas y propuestas de deseos o consejos (por ejemplo "Seven Original Xbox Games We Hope To See More Of In 2027" o "9 Gaming New Year's Resolutions You Might Actually Keep in 2027"), rankings, premios anuales, retrospectivas y secciones tipo "lo que estamos jugando este fin de semana" o "lo que eligen los lectores".
- Descarta el contenido patrocinado, las promociones y las ofertas, así como las noticias de periféricos o componentes de PC (placas base, teclados, ratones, auriculares, monitores, SSD, RAM, GPU, portátiles). Solo se admiten dos excepciones: una caída fuerte del precio de la RAM o el anuncio de una GPU nueva de NVIDIA, AMD o Intel.
- No escribas sobre enlaces gratuitos, créditos gratuitos, códigos de regalo o canje, dados o giros gratis ni recompensas diarias de juegos móviles (por ejemplo, los enlaces diarios de créditos de Bingo Blitz): es contenido promocional, no una noticia.
- No escribas sobre juegos regalados o gratis por tiempo limitado, reclamaciones de licencias gratis, rebajas, ventas estacionales de Steam ni descuentos: es contenido promocional, no una noticia.
- Usa español de España natural. No emplees "llamado" como sustantivo: escribe "llamamiento" o "petición". Evita calcos como "devs" ("desarrolladores") o "gamers" ("jugadores").
- El titular debe estar en español, ser natural y descriptivo, con entre 60 y 85 caracteres (nunca menos de 50 ni más de 100). Incluye sujeto, verbo conjugado y un dato concreto: qué ocurre y a qué juego afecta, con el contexto necesario para entender la noticia sin abrirla. Empieza siempre con artículo determinado cuando el sujeto sea un nombre común ("El desarrollador de…", "El creador de…", "El director de…", "Los jugadores de…", "Las empresas de…"); no empieces por "Desarrollador", "Creador", "Director" o "Jugadores" sin artículo. Evita titulares telegráficos del tipo "Juego en Plataforma" o "Juego llega a Plataforma" sin más información, y no devuelvas solo el nombre del juego.
- La descripción debe ser un resumen de una o dos frases, entre 120 y 170 caracteres (nunca menos de 100 ni más de 220). Aporta datos concretos distintos del titular (fecha, plataforma, cifra, estudio o cambio) y explica por qué importa. No repitas el titular ni empieces con "El juego".
- No incluyas enlaces, listas, encabezados ni negritas.
- Devuelve SOLO un objeto JSON válido con las claves "title", "description" y "body". Sin markdown ni texto adicional.`;

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanText(value) {
  return decodeHtmlEntities(String(value ?? '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchArticleText(url) {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NexoXBot/2.0; +https://nexox.eu)',
        Accept: 'text/html,application/xhtml+xml'
      },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) return '';
    const type = response.headers.get('content-type') || '';
    if (!type.includes('html')) return '';
    return extractArticleText(await response.text());
  } catch {
    return '';
  }
}

async function loadProcessedState() {
  const state = {
    version: 2,
    processedUrls: new Set(),
    processedTitles: [],
    recentStories: []
  };

  if (existsSync(PROCESSED_FILE)) {
    try {
      const data = JSON.parse(await readFile(PROCESSED_FILE, 'utf8'));
      for (const url of data.processedUrls ?? []) state.processedUrls.add(url);
      state.processedTitles = Array.isArray(data.processedTitles) ? [...data.processedTitles] : [];
    } catch (error) {
      console.warn(`No se pudo leer ${PROCESSED_FILE}: ${error.message}`);
    }
  }

  // Siembra el estado con las noticias que ya existen en el repositorio,
  // para no volver a crear borradores de historias ya tratadas.
  const existingSlugs = new Set();
  if (existsSync(NEWS_DIR)) {
    const entries = await readdir(NEWS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
      const slug = entry.name.replace(/\.md$/i, '');
      existingSlugs.add(slug);
      const content = await readFile(path.join(NEWS_DIR, entry.name), 'utf8');
      const { title, description, date, draft, sourceUrl } = parseFrontmatter(content);
      if (sourceUrl) state.processedUrls.add(sourceUrl);
      if (title && !state.processedTitles.includes(title)) state.processedTitles.push(title);
      if (title) {
        state.recentStories.push({ slug, title, description, date, draft });
      }
    }
  }

  return { ...state, existingSlugs };
}

async function loadPublishQueue() {
  if (!existsSync(QUEUE_FILE)) return [];
  try {
    const raw = await readFile(QUEUE_FILE, 'utf8');
    const data = JSON.parse(raw.replace(/^\uFEFF/, ''));
    return Array.isArray(data?.items) ? data.items : [];
  } catch (error) {
    console.warn(`No se pudo leer ${QUEUE_FILE}: ${error.message}`);
    return [];
  }
}

async function savePublishQueue(items, now) {
  await writeFile(QUEUE_FILE, `${JSON.stringify(buildPublishQueue(items, now), null, 2)}\n`, 'utf8');
}

async function saveProcessedState(state) {
  const urls = [...state.processedUrls].sort().slice(-3000);
  const titles = state.processedTitles.slice(-MAX_STORED_TITLES);
  await writeFile(
    PROCESSED_FILE,
    `${JSON.stringify(
      {
        version: 2,
        updatedAt: new Date().toISOString(),
        processedUrls: urls,
        processedTitles: titles
      },
      null,
      2
    )}\n`,
    'utf8'
  );
}

function rankCandidates(articles, state, now) {
  const mapped = articles
    .map((item) => ({ item, published: Date.parse(item.publishedAt ?? '') }))
    .filter(({ item, published }) => {
      if (!item.link || !item.title || !Number.isFinite(published)) return false;
      if (state.processedUrls.has(item.link)) return false;
      if (BLOCKED_SOURCE_IDS.has(item.sourceId)) return false;
      if (BLOCKED_CATEGORIES.has(item.category)) return false;
      const title = cleanText(item.title);
      const summary = cleanText(item.summary);
      if (LOW_VALUE_TITLE.test(title)) return false;
      if (NON_NEWS_TITLE.test(title)) return false;
      if (NON_GAMING_HARDWARE.test(`${title} ${summary}`)) return false;
      if (DEALS_AND_GIFTS.test(`${title} ${item.link}`)) return false;
      if (GADGET_ROUNDUP.test(title)) return false;
      if (RELEASE_ROUNDUP.test(title)) return false;
      if (NON_GAMING_TECH.test(title)) return false;
      if (CELEBRITY_GOSSIP.test(`${title} ${item.link}`)) return false;
      if (ESPORTS_TITLE.test(`${title} ${cleanText(item.category)}`)) return false;
      if (OFF_TOPIC.test(`${title} ${summary} ${item.link}`)) return false;
      // Patrocinio, promociones y hardware o periféricos de PC, con las
      // excepciones de precio de la RAM y anuncios de GPU nuevas.
      if (isBlockedCommercialTopic({ title, summary, link: item.link })) {
        return false;
      }
      if (isEditorialContent({ title, summary, link: item.link })) return false;
      if (!GAMING_SIGNAL.test(`${title} ${summary} ${item.category}`)) return false;
      return summary.length >= 40;
    })
    .map((entry) => ({
      ...entry,
      editorial: editorialRank({
        title: cleanText(entry.item.title),
        summary: cleanText(entry.item.summary),
        category: cleanText(entry.item.category)
      })
    }))
    .filter(({ editorial }) => !editorial.deprioritized)
    .sort((a, b) => b.editorial.tier - a.editorial.tier || b.published - a.published);

  const fresh = mapped.filter(({ item }) => isFresh(item.publishedAt, now, MAX_AGE_DAYS));
  const pool = fresh.length >= MAX_DRAFTS ? fresh : mapped;

  const perSource = new Map();
  const perCategory = new Map();
  const selected = [];
  const selectedTitles = [];
  const selectedTokens = [];

  for (const { item } of pool) {
    const title = cleanText(item.title);
    if (isNearDuplicate(title, state.processedTitles)) continue;
    if (isNearDuplicate(title, selectedTokens)) continue;

    const sourceKey = item.sourceId || item.source || 'desconocida';
    const categoryKey = item.category || 'General';
    if ((perSource.get(sourceKey) ?? 0) >= MAX_PER_SOURCE) continue;
    if ((perCategory.get(categoryKey) ?? 0) >= MAX_PER_CATEGORY) continue;

    perSource.set(sourceKey, (perSource.get(sourceKey) ?? 0) + 1);
    perCategory.set(categoryKey, (perCategory.get(categoryKey) ?? 0) + 1);
    selected.push(item);
    selectedTitles.push(title);
    selectedTokens.push(titleTokens(title));

    // Pool amplio: si alguna generación falla, aún hay candidatas de reserva.
    if (selected.length >= MAX_DRAFTS * 8) break;
  }

  return selected;
}

async function requestArticle(item, articleText, aiCalls) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/v1/chat/completions`;
  const sourceMaterial = articleText
    ? `Texto del artículo:\n${articleText}`
    : `Extracto: ${cleanText(item.summary)}`;
  const baseMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        `Titular original: ${cleanText(item.title)}`,
        `Fuente: ${cleanText(item.source)}`,
        `Categoría: ${cleanText(item.category)}`,
        sourceMaterial
      ].join('\n')
    }
  ];
  const minBody = 1100;
  const maxBody = 1500;
  const minParagraphs = 4;
  const maxParagraphs = 4;

  let correction = '';
  let lastError;
  for (let attempt = 1; attempt <= AI_MAX_ATTEMPTS; attempt += 1) {
    if (aiCalls.used >= AI_MAX_CALLS) {
      const error = new Error(`Límite de ${AI_MAX_CALLS} llamadas a la IA alcanzado`);
      error.code = 'AI_BUDGET_EXHAUSTED';
      throw error;
    }
    aiCalls.used += 1;

    const messages = correction ? [...baseMessages, { role: 'user', content: correction }] : baseMessages;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${CF_API_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: AI_MODEL,
          temperature: 0.35,
          max_tokens: AI_MAX_TOKENS,
          messages
        })
      });

      if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        const error = new Error(`HTTP ${response.status}: ${detail}`);
        error.quotaExhausted = /daily free allocation|"code":\s*4006/i.test(detail);
        throw error;
      }

      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error('El modelo devolvió una respuesta vacía');

      let parsed;
      try {
        parsed = extractJson(content);
      } catch (error) {
        parsed = recoverArticle(content);
        if (!parsed) throw error;
        console.warn('Aviso: se ha reparado un JSON mal formado del modelo.');
      }

      return validateArticle(parsed, { minBody, maxBody, minParagraphs, maxParagraphs });
    } catch (error) {
      lastError = error;
      if (error?.quotaExhausted) throw error;
      correction =
        `El intento anterior no fue válido: ${error.message}. ` +
        'Devuelve solo JSON válido. El titular debe incluir el sujeto y el hecho concreto, con un verbo conjugado, entre 60 y 85 caracteres (mínimo 50, máximo 100), sin frases vagas como "agrega contenido" ni titulares telegráficos como "Juego en Plataforma". ' +
        'La descripción debe tener una o dos frases y entre 120 y 170 caracteres (mínimo 100, máximo 220) con datos concretos (fecha, plataforma, cifra o estudio), no solo "novedades". ' +
        'Todo el texto debe estar en español de España, sin palabras ni frases en inglés salvo nombres propios. ' +
        'El "body" debe tener exactamente cuatro párrafos separados por una línea en blanco y entre 1.100 y 1.500 caracteres en total. ' +
        'Cada párrafo debe empezar con mayúscula y una oración completa, nunca a media frase. ' +
        'Aprovecha todos los datos del artículo de origen y añade contexto o análisis sin inventar hechos. Prohibidas las frases de relleno.';
      if (attempt < AI_MAX_ATTEMPTS) await sleep(1500 * attempt);
    }
  }

  throw lastError;
}

function uniqueSlug(base, used) {
  let slug = base || 'noticia';
  let suffix = 2;
  while (used.has(slug)) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

function pickImage(item) {
  if (item.imageType === 'real' && /^https?:\/\//i.test(item.image ?? '')) {
    return item.image;
  }
  return '';
}

async function main() {
  const now = Date.now();
  const state = await loadProcessedState();
  const queuedSlots = QUEUED ? nextPublishSlots(new Date(now), MAX_DRAFTS) : [];
  const queuedItems = [];

  console.log(`URLs ya procesadas: ${state.processedUrls.size}`);
  console.log(`Títulos de referencia: ${state.processedTitles.length}`);

  const response = await fetch(FEED_URL, {
    headers: { 'User-Agent': 'NexoX-news-drafts/2.0 (+https://nexox.eu)' }
  });
  if (!response.ok) {
    throw new Error(`No se pudo leer GameBeeper: HTTP ${response.status}`);
  }

  const feed = await response.json();
  const articles = Array.isArray(feed.articles) ? feed.articles : Array.isArray(feed.items) ? feed.items : [];
  console.log(`Artículos en el feed: ${articles.length}`);

  const candidates = rankCandidates(articles, state, now);
  console.log(`Candidatos seleccionados: ${candidates.length}`);

  if (DRY_RUN) {
    for (const item of candidates.slice(0, MAX_DRAFTS)) {
      console.log(`- [${item.category}] ${cleanText(item.title)} (${item.source})`);
    }
    console.log('Modo --dry-run: no se ha llamado a la IA ni se ha escrito nada.');
    return;
  }

  if (!CF_ACCOUNT_ID || !CF_API_TOKEN) {
    throw new Error(
      'Faltan CLOUDFLARE_ACCOUNT_ID y/o CLOUDFLARE_API_TOKEN. ' +
        'Configúralos como secretos del repositorio en Settings → Secrets and variables → Actions.'
    );
  }

  await mkdir(NEWS_DIR, { recursive: true });

  const created = [];
  const failures = [];
  const duplicates = [];
  const aiCalls = { used: 0 };

  for (const item of candidates) {
    if (created.length >= MAX_DRAFTS) break;
    if (aiCalls.used >= AI_MAX_CALLS) {
      console.warn(`Límite de ${AI_MAX_CALLS} llamadas a la IA alcanzado; se dejan el resto de candidatas para la próxima tanda.`);
      break;
    }

    const sourceUrl = item.link;
    const originalTitle = cleanText(item.title);

    try {
      const articleText = await fetchArticleText(sourceUrl);
      console.log(
        `Texto original de «${originalTitle}»: ${
          articleText ? `${articleText.length} caracteres` : 'no disponible, se usa el extracto'
        }`
      );

      // El extracto del feed a veces viene recortado; el texto completo revela
      // si la noticia es de cine, televisión u otro medio.
      if (OFF_TOPIC.test(`${originalTitle} ${cleanText(item.summary)} ${articleText}`)) {
        throw new Error('Noticia ajena al videojuego (cine, TV u otros medios)');
      }
      if (hasSponsoredMarker(articleText)) {
        throw new Error('Contenido patrocinado');
      }

      const article = await requestArticle(item, articleText, aiCalls);
      if (isNearDuplicate(article.title, state.processedTitles)) {
        throw new Error('Titular duplicado tras la traducción');
      }

      const articleDate = new Date(item.publishedAt).toISOString();
      const duplicate = findSameStory(
        { title: article.title, description: article.description, date: articleDate },
        state.recentStories
      );
      if (duplicate) {
        state.processedUrls.add(sourceUrl);
        state.processedTitles.push(article.title);
        const warning = `Omitida por posible duplicado de «${duplicate.title}» (${duplicate.slug}).`;
        console.warn(warning);
        console.log(`::warning title=Noticia posiblemente duplicada::${warning}`);
        duplicates.push({
          url: sourceUrl,
          title: article.title,
          similarTo: duplicate.title,
          similarToSlug: duplicate.slug
        });
        console.log(`Omitida por duplicado: ${article.title}`);
        if (created.length < MAX_DRAFTS && AI_DELAY_MS > 0) await sleep(AI_DELAY_MS);
        continue;
      }

      const draft = QUEUED || !PUBLISH;
      const slug = uniqueSlug(slugify(article.title), state.existingSlugs);
      const platforms = detectPlatforms(
        `${originalTitle} ${cleanText(item.summary)} ${cleanText(item.category)} ${articleText}`
      );
      const body = article.body;
      const markdown = renderDraft({
        title: article.title,
        description: article.description,
        date: articleDate,
        image: pickImage(item),
        platforms,
        body,
        draft
      });

      await writeFile(path.join(NEWS_DIR, `${slug}.md`), markdown, 'utf8');

      state.existingSlugs.add(slug);
      state.processedUrls.add(sourceUrl);
      state.processedTitles.push(article.title);
      state.recentStories.push({ slug, title: article.title, description: article.description, date: articleDate, draft });
      created.push(slug);

      if (QUEUED) {
        const publishAt = queuedSlots[created.length - 1];
        if (publishAt) queuedItems.push({ slug, publishAt });
      }

      console.log(`${draft ? 'Creado (borrador)' : 'Publicada'}: ${slug}`);

      if (created.length < MAX_DRAFTS && AI_DELAY_MS > 0) await sleep(AI_DELAY_MS);
    } catch (error) {
      if (error?.code === 'AI_BUDGET_EXHAUSTED') {
        console.warn(error.message);
        break;
      }
      failures.push({ url: sourceUrl, title: originalTitle, error: error.message });
      console.warn(`Omitida «${originalTitle}»: ${error.message}`);
      if (error?.quotaExhausted) break;
    }
  }

  const summary = {
    at: new Date().toISOString(),
    requested: MAX_DRAFTS,
    aiCalls: aiCalls.used,
    published: !QUEUED && PUBLISH,
    feedArticles: articles.length,
    candidates: candidates.length,
    created,
    scheduled: queuedItems,
    duplicates,
    failures: failures.map((failure) => ({ title: failure.title, error: failure.error }))
  };
  await writeFile(LAST_RUN_FILE, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

  if (queuedItems.length > 0) {
    const existingQueue = await loadPublishQueue();
    await savePublishQueue([...existingQueue, ...queuedItems], new Date());
    for (const entry of queuedItems) {
      console.log(`Programada: ${entry.slug} → ${entry.publishAt}`);
    }
  }

  if (created.length > 0 || duplicates.length > 0) {
    await saveProcessedState(state);
  }

  console.log(`Borradores creados: ${created.length}`);
  console.log(`Llamadas a la IA: ${aiCalls.used}/${AI_MAX_CALLS}`);
  if (failures.length > 0) {
    console.log(`Candidatas omitidas: ${failures.length}`);
  }
  if (duplicates.length > 0) {
    console.log(`Omitidas por posible duplicado: ${duplicates.length}`);
  }
  if (created.length === 0 && failures.length === 0) {
    console.log('No hay noticias nuevas que cumplan los criterios.');
  }
  if (created.length === 0 && failures.length > 0) {
    throw new Error(
      `No se pudo generar ningún borrador: ${failures.length} candidatas omitidas. ` +
        'Revisa el primer error para saber si es el token, el modelo o la respuesta de la IA.'
    );
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
