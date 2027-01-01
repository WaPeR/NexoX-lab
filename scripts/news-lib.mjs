// Utilidades puras para la generación de borradores de noticias.
// Sin red, sin entorno y sin efectos secundarios: se pueden probar con node:test.

const SLUG_MAX = 80;
const DUPLICATE_THRESHOLD = 0.6;

const STOPWORDS = new Set([
  // Inglés
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'will', 'are', 'was',
  'has', 'have', 'its', 'but', 'not', 'you', 'your', 'new', 'after', 'over',
  'into', 'about', 'more', 'than', 'can', 'could', 'would', 'said', 'says',
  'game', 'games', 'news', 'his', 'her', 'their', 'they', 'out', 'now',
  // Español
  'para', 'como', 'pero', 'sobre', 'desde', 'este', 'esta', 'con', 'por',
  'que', 'los', 'las', 'del', 'una', 'uno', 'mas', 'sus', 'sin', 'entre',
  'cuando', 'donde', 'tras', 'sera', 'han', 'hay', 'muy', 'dos', 'tres',
  'son', 'fue', 'sus', 'nos', 'les', 'otra', 'otro', 'todo', 'toda'
]);

const PLATFORM_RULES = [
  [/\bplaystation\s*5\b|\bps5\b/i, 'PlayStation 5'],
  [/\bplaystation\s*4\b|\bps4\b/i, 'PlayStation 4'],
  [/\bxbox\s*series\s*(?:x|s)\b|\bxbox\s*series\b/i, 'Xbox Series X|S'],
  [/\bxbox\s*one\b/i, 'Xbox One'],
  [/\bnintendo\s*switch\s*2\b|\bswitch\s*2\b/i, 'Nintendo Switch 2'],
  [/\bnintendo\s*switch\b|\bswitch\b/i, 'Nintendo Switch'],
  // Steam Deck es un PC y no tiene ficha propia en la taxonomía del sitio.
  [/\bsteam\s*deck\b/i, 'PC'],
  // «World of Steam» es parte de un título de juego, no la plataforma.
  [/(?<!of )\bpc\b|(?<!of )\bsteam\b|\bwindows\b/i, 'PC'],
  [/\bandroid\b/i, 'Android'],
  [/\bios\b|\biphone\b|\bipad\b/i, 'iOS']
];

const NAMED_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  hellip: '...',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  euro: '€',
  pound: '£'
};

export function decodeHtmlEntities(value) {
  return String(value ?? '')
    .replace(/&([a-z]+);|&#x([0-9a-f]+);|&#(\d+);/gi, (_, name, hex, dec) => {
      if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? '';
      const code = hex ? Number.parseInt(hex, 16) : Number.parseInt(dec, 10);
      if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    })
    .replace(/&amp;/g, '&');
}

export function extractArticleText(html, maxChars = 6000) {
  const cleaned = String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const paragraphs = [...cleaned.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((match) => decodeHtmlEntities(match[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
    .filter((text) => text.length >= 60)
    .filter(
      (text) =>
        !/cookie|newsletter|subscribe|sign up|advertisement|all rights reserved|privacy policy|terms of service|accept all/i.test(
          text
        )
    );

  const unique = [];
  const seen = new Set();
  let total = 0;
  for (const text of paragraphs) {
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(text);
    total += text.length;
    if (total >= maxChars) break;
  }
  return unique.join('\n\n').slice(0, maxChars);
}

export function slugify(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
}

export function normalizeTitle(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function stemToken(token) {
  if (token.length <= 5) return token;
  return token.replace(/(ing|ed|es|s)$/, '');
}

export function titleTokens(value) {
  return new Set(
    normalizeTitle(value)
      .split(' ')
      .filter((token) => token.length >= 3 && !STOPWORDS.has(token))
      .map(stemToken)
  );
}

export function similarity(a, b) {
  const left = a instanceof Set ? a : titleTokens(a);
  const right = b instanceof Set ? b : titleTokens(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const token of left) {
    if (right.has(token)) shared += 1;
  }
  // Coeficiente de solapamiento: tolera que un titular sea más largo
  // que otro sin dejar de detectar la misma historia.
  return shared / Math.min(left.size, right.size);
}

export function isNearDuplicate(title, others, threshold = DUPLICATE_THRESHOLD) {
  const tokens = titleTokens(title);
  if (tokens.size === 0) return true;
  for (const other of others) {
    if (other === title) return true;
    if (similarity(tokens, other instanceof Set ? other : titleTokens(other)) >= threshold) {
      return true;
    }
  }
  return false;
}

// Misma historia contada por dos medios distintos: los titulares pueden no
// parecerse, pero el título y el resumen comparten suficientes términos.
const STORY_MIN_SHARED = 5;
const STORY_THRESHOLD = 0.3;
const STORY_MIN_LONG_TOKEN = 6;

// Palabras que aparecen en cualquier noticia de plataforma o actualización:
// compartirlas no significa contar la misma historia.
const GENERIC_STORY_TOKENS = new Set([
  'nintendo', 'switch', 'playstation', 'xbox', 'steam', 'sony', 'microsoft', 'pc', 'windows',
  'juego', 'juegos', 'game', 'games', 'consola', 'console',
  'actualizacion', 'update', 'version', 'parche', 'patch', 'contenido', 'content',
  'grafico', 'grafica', 'graphics', 'visual', 'rendimiento', 'performance',
  'disponible', 'available', 'lanzamiento', 'launch', 'estreno', 'release',
  'nuevo', 'nueva', 'new', 'mejora', 'mejoras', 'improvement', 'improvements',
  'modo', 'modos', 'mode', 'modes', 'soporte', 'support', 'funcion', 'feature',
  'online', 'jugador', 'jugadores', 'player', 'players', 'pantalla', 'screen',
  'opcion', 'opciones', 'option', 'options', 'error', 'errores', 'correccion', 'correcciones',
  'fix', 'fixes', 'precio', 'price', 'fecha', 'date', 'demo', 'trailer'
]);

export function storyTokens(title, description = '') {
  return titleTokens(`${title} ${description}`);
}

export function isSameStory(a, b) {
  const left = storyTokens(a?.title ?? '', a?.description ?? '');
  const right = storyTokens(b?.title ?? '', b?.description ?? '');
  if (left.size === 0 || right.size === 0) return false;
  const shared = [...left].filter((token) => right.has(token));
  if (shared.length < STORY_MIN_SHARED) return false;
  if (!shared.some((token) => token.length >= STORY_MIN_LONG_TOKEN)) return false;
  if (!shared.some((token) => !GENERIC_STORY_TOKENS.has(token))) return false;
  return shared.length / Math.min(left.size, right.size) >= STORY_THRESHOLD;
}

/**
 * Busca una noticia reciente sobre el mismo suceso. La ventana se mide contra
 * la fecha de la candidata, no contra el momento de la ejecución.
 */
export function findSameStory(candidate, recent, windowHours = 48) {
  const time = Date.parse(candidate?.date ?? '');
  const maxDistance = windowHours * 60 * 60 * 1000;
  for (const other of recent ?? []) {
    if (candidate?.slug && other.slug === candidate.slug) continue;
    const otherTime = Date.parse(other?.date ?? '');
    if (Number.isFinite(time) && Number.isFinite(otherTime) && Math.abs(time - otherTime) > maxDistance) {
      continue;
    }
    if (isSameStory(candidate, other)) return other;
  }
  return null;
}

export function detectPlatforms(text) {
  const haystack = String(text ?? '');
  const found = [];
  for (const [pattern, label] of PLATFORM_RULES) {
    if (pattern.test(haystack) && !found.includes(label)) {
      found.push(label);
    }
  }
  // Evita etiquetas redundantes cuando ya hay una más específica.
  if (found.includes('Nintendo Switch 2')) {
    return found.filter((label) => label !== 'Nintendo Switch');
  }
  return found;
}

export function isFresh(publishedAt, now, maxAgeDays) {
  const published = Date.parse(publishedAt ?? '');
  if (!Number.isFinite(published)) return false;
  return now - published <= maxAgeDays * 24 * 60 * 60 * 1000;
}

// El feed de GameBeeper marca `sponsored: true` en casi todas las entradas, así
// que el filtro comercial se basa en el texto. Se descartan las piezas
// patrocinadas, las promociones y el hardware o los periféricos de PC, salvo
// dos excepciones: una caída fuerte del precio de la RAM o el anuncio de una
// GPU nueva de NVIDIA, AMD o Intel.

const SPONSORED_MARKER =
  /\b(sponsored (content|post|article|feature|video|by)|advertorial|paid (post|content|partnership)|branded content|partner content|contenido patrocinado|contenido pagado|promoci[oó]n pagada|publicidad pagada|patrocinado por|contenido en colaboraci[oó]n con)\b/i;

// Promociones y listas de compra disfrazadas de noticia.
const PROMO_CONTENT =
  /\b(these are the best|best .{0,50}(to buy|to start|for (gaming|work|school|college))|buying guide|gift guide|where to buy|we recommend|gu[ií]a de compra|d[oó]nde comprar|mejores .{0,50}(para comprar|para empezar)|promoci[oó]n(es)?|promos?)\b/i;

// Componentes y periféricos de PC: no son noticia salvo las excepciones de abajo.
const PC_HARDWARE_TOPIC =
  /\b(motherboards?|placas? base|keyboards?|teclados?|(gaming|wireless|computer|optical|usb) mouse|mouse (review|gaming|wireless|pad|dpi|sensor)|(gaming|wireless|computer|optical|usb) mice|mousepads?|rat[oó]n(es)?|headsets?|auriculares|monitors?|monitores?|webcams?|c[aá]maras? web|gaming chairs?|sillas? gamer|pc cases?|cajas? de (pc|ordenador)|ssds?|hdds?|\bram\b|memorias? (ram|ddr[45])|gpus?|graphics cards?|tarjetas? gr[aá]ficas?|cpus?|procesadores?|peripherals?|perif[eé]ricos?|controllers?|gamepads?|joysticks?|razer|logitech|corsair|steelseries|hyperx|turtle beach|gamesir|8bitdo|power supplies?|fuentes? de alimentaci[oó]n|\bpsus?\b|routers?|alfombrillas?|coolers?|usb[- ]c (hub|dock)|docking stations?|pre-?built (pc|desktop)s?|gaming (pc|rig)s?|ordenadores? de sobremesa|port[aá]tiles?|laptops?|notebooks?|nvidia|amd|intel|geforce|radeon|rtx|gtx|ryzen|threadripper|core i[3579]|\brx \d{3,4}\b|\barc [ab]?\d{3}\b)\b/i;

const GPU_VENDOR = /\b(nvidia|amd|intel|geforce|radeon|arc)\b/i;
const GPU_PRODUCT = /\b(gpus?|graphics cards?|tarjetas? gr[aá]ficas?|geforce|radeon|arc)\b/i;
const GPU_ANNOUNCEMENT =
  /\b(announc(e|es|ed|ing)|unveil(s|ed|ing)?|presenta(n|do)?|present[oó]|lanza(n|do)?|lanz[oó]|launch(es|ed|ing)?|reveal(s|ed|ing)?|introduc(e|es|ed|ing)|deb[uú]t(s|ed)?|anuncia(n|do)?|anunci[oó])(?!\w)/i;

const RAM_TERM = /\b(ram|memorias? (ram|ddr[45])|ddr[45]|memory)\b/i;
const PRICE_TERM = /\b(precios?|price(s)?|coste(s)?|cost(s)?)\b/i;
const PRICE_FALL =
  /\b(caen|caer|cae|bajan|baja|desploman|desploma|se hunden|drop(s|ped|ping)?|fall(s|ing)?|fell|plunge(s|d|ing)?|collapse(s|d|ing)?|slump(s|ed|ing)?|crash(es|ed|ing)?)\b/i;

// Requisitos de un juego: aunque mencionen SSD, RAM o GPU, son noticia del
// juego y no hardware de compra.
const REQUIREMENTS_TERM =
  /\b(system requirements?|pc requirements?|minimum requirements?|recommended requirements?|requisitos( de sistema)?|especificaciones( t[eé]cnicas)?|specs)\b/i;

const REQUIREMENT_VERB =
  /\b(requires?|required|needs?|demands?|wants?|asks? for|pide|piden|necesita|necesitan|necesitar[aá]n?|requiere|requieren|exige|exigen)(?!\w)/i;

const REQUIREMENT_AMOUNT = /\b(\d+\s*(gb|tb)|ram|vram|memoria)\b/i;
const REQUIREMENT_GPU = /\b(rtx|gtx|radeon|geforce)\s*\d{3,4}\b/i;

export function hasSponsoredMarker(text) {
  return SPONSORED_MARKER.test(String(text ?? ''));
}

export function isPromotionalContent(text) {
  return PROMO_CONTENT.test(String(text ?? ''));
}

export function isPcHardwareTopic(text) {
  return PC_HARDWARE_TOPIC.test(String(text ?? ''));
}

export function isGameRequirements(text) {
  const haystack = String(text ?? '');
  if (REQUIREMENTS_TERM.test(haystack)) return true;
  if (!REQUIREMENT_VERB.test(haystack)) return false;
  return REQUIREMENT_AMOUNT.test(haystack) || REQUIREMENT_GPU.test(haystack);
}

export function isHardwareException(text) {
  const haystack = String(text ?? '');
  const gpuAnnouncement =
    GPU_VENDOR.test(haystack) && GPU_PRODUCT.test(haystack) && GPU_ANNOUNCEMENT.test(haystack);
  const ramPriceDrop =
    RAM_TERM.test(haystack) && PRICE_TERM.test(haystack) && PRICE_FALL.test(haystack);
  return gpuAnnouncement || ramPriceDrop;
}

// Enlaces, códigos y recompensas gratuitas de juegos móviles: son contenido
// promocional o de servicio, no una noticia.
const REWARD_LINK_CONTENT =
  /\bfree[\s_-]+(?:daily[\s_-]+)?(?:dice|spins?|pulls?|rolls?|links?|rewards?|gifts?|coins?|gems?|tokens?|credits?)\b|\bfree\s+(?:[a-z0-9]+\s+){0,4}(?:credits?|dice|spins?|pulls?|rolls?|coins?|gems?|tokens?|rewards?)\b|\b(?:dice|spin|pull|gift|promo|redeem|reward)[\s_-]+(?:links?|codes?)\b|\bdaily[\s_-]+(?:free[\s_-]+)?(?:links?|rewards?|dice|spins?|pulls?|codes?|credits?)\b|\b(?:redeem|gift|promo)[\s_-]+codes?\b|\benlaces?[\s_-]+(?:gratuitos?|diarios?|de[\s_-]+(?:dados|regalo|recompensa))\b|\bdados?[\s_-]+(?:gratis|gratuit[oa]s?)\b|\bgiros?[\s_-]+gratis\b|\btiradas?[\s_-]+gratis\b|\brecompensas?[\s_-]+(?:diarias?|gratuitas?)\b|\bc[eé]ditos?[\s_-]+(?:gratuitos?|gratis)\b|\bc[oó]digos?[\s_-]+(?:de[\s_-]+regalo|canjeables|promocionales?)\b|\bregalos?[\s_-]+diarios?\b/i;

export function isRewardLinkContent(text) {
  return REWARD_LINK_CONTENT.test(String(text ?? ''));
}

// Regalos, juegos gratis por tiempo limitado y rebajas: contenido promocional,
// no una noticia. No debe confundirse con una actualización o demo gratuita ni
// con el lanzamiento de un juego free-to-play.
const GIVEAWAY_DISCOUNT_CONTENT =
  /\b(?:steam|epic(?: games)?|gog|prime gaming|tienda)\s+regala(?:n)?\b|\bregala(?:n)?\b[\s\S]{0,160}\b(?:gratis|gratuit[oa]s?)\b|\b(?:reclama(?:r|d[oa]s?)?|obt[eé]n|obtener|consigue|conseguir|descarga(?:r|d[oa]s?)?|canjea(?:r|d[oa]s?)?)\b[\s\S]{0,60}\b(?:gratis|gratuit[oa]s?)\b|\bgratis\b[\s\S]{0,40}\b(?:en|para|hasta)\s+(?:steam|epic games(?: store)?|gog(?:\.com)?|prime gaming|playstation plus|xbox game pass)\b|\b(?:free (?:game|games|giveaway|copy|copies|weekend|download|dlc|bundle|to keep)|free-to-keep|game giveaway|giveaway)\b|\b(?:claim|grab|get|download)\b[\s\S]{0,40}\bfor free\b|\b(?:is|are|now)\s+free\s+(?:on|at|for|to (?:keep|claim))\b|\b(?:descuentos?|rebajas?|ofertas?|promoci[oó]n(?:es)?)\b[\s\S]{0,30}\b\d+\s*%|\b\d+\s*%\s*(?:de\s+descuento|off)\b|\b(?:descuentos?|rebajas?|ofertas?)\b[\s\S]{0,30}\b(?:de\s+steam|en\s+steam)\b|\b(?:steam|epic|gog|winter|summer|spring|autumn|holiday|seasonal)\s+(?:sale|sales|rebajas?)\b|\bventa\s+de\s+(?:invierno|verano|primavera|otoño)\b|\brebajas?\s+de\s+steam\b/i;

const PRICE_PROMOTION_CONTENT =
  /\b(?:descuentos?|rebajas?|ofertas?|promoci[oó]n(?:es)?|ahorr[aá]s?|ahorro)\b[\s\S]{0,30}\b\d+(?:[.,]\d+)?\s*(?:%|€|\$|d[oó]lares?|euros?|libras?|usd|eur|gbp)\b|\b\d+(?:[.,]\d+)?\s*(?:€|\$|d[oó]lares?|euros?|libras?|usd|eur|gbp)\s+(?:de\s+descuento|off|menos)\b|(?:€|\$)\s*\d+(?:[.,]\d+)?\s*(?:off|de\s+descuento)\b|\b(?:usd|eur|gbp)\s*\d+(?:[.,]\d+)?\s+off\b|\b(?:rebajad[oa]s?|en\s+oferta|de\s+oferta)\b/i;

export function isGiveawayOrDiscountContent(text) {
  const haystack = String(text ?? '');
  return GIVEAWAY_DISCOUNT_CONTENT.test(haystack) || PRICE_PROMOTION_CONTENT.test(haystack);
}

export function isBlockedCommercialTopic({ title = '', summary = '', link = '' } = {}) {
  const meta = `${title} ${summary} ${link}`;
  if (
    hasSponsoredMarker(meta) ||
    isPromotionalContent(meta) ||
    isRewardLinkContent(meta) ||
    isGiveawayOrDiscountContent(meta)
  ) {
    return true;
  }
  // El hardware y los requisitos se detectan en el titular: los resúmenes de
  // noticias de juegos mencionan CPU, GPU o SSD de pasada y no deben bloquear.
  if (!isPcHardwareTopic(title)) return false;
  return !isHardwareException(meta) && !isGameRequirements(title);
}

// Piezas editoriales (opinión, reportajes, listas, secciones fijas como
// "What are you playing", "The Sunday Papers" o "Christmas Cracker",
// retrospectivas y premios anuales): no son noticias con un hecho concreto.
const EDITORIAL_URL =
  /\/(?:features?|opinions?|editorials?|columns?|op-?eds?|talking-?points?|essays?|commentary)\/|\/(?:what-are-(?:you|we)(?:-all)?-playing|the-sunday-papers|rps-100|rps-selection-box|christmas-cracker|wishlister|hardware-highlights|year-of-burnout)\b|\binterviews?\b|\bnew-years-resolutions?\b|\bgames-we-(?:hope|want|need|love)\b|\bwe-hope-to-see\b|\byou-might-actually\b/i;

const EDITORIAL_TITLE =
  /^(?:feature|talking point|opinion|editorial|column|op-?ed|essay|commentary|editor['’]s note|genuine question|hot take|unpopular opinion|let['’]s talk|we need to talk|remember (?:when|how|the|that))\b|\b(?:what are (?:you|we)(?: all)? playing|what we['’]re playing|christmas cracker|the sunday papers|rps 100|rps selection box|selection box|reader edition|merry christmas|happy holidays|happy new year|from your friends at)\b|\breaders?\s+(?:choose|chose|pick|picks|favourites?|favorites?|vote|voted|say|says|rank|ranked)\b|\b(?:your|our|my)\s+(?:favourite|favorite|top|highlights?|picks?|selection|bonus)\b|\b(?:some of our|highlights? of 20\d\d|favourite games of all time|most anticipated|pros and cons|we owe|but we)\b|^game of the year\b|\b['’]s\s+(?:[\w-]+\s+){0,3}game of the year\b|\bgame of the year\b.{0,80}\b(?:top \d+|top picks|our picks|your votes|voted|reader)\b|\bgames of the year\b|\bbest games of 20\d\d\b|,\s*ranked\b|\bmust-(?:play|see|watch)\b|\bfor people with\b|\b(?:year in review|retrospective|looking back at|looks back at)\b|^(?:i|we)\s+(?:think|thought|played|tried|want|need|love|hate|hope|wish|can['’]t|cannot|don['’]t|do not|won['’]t|will|would|should|could|asked|spent|tested|ranked|picked|choose|chose)\b|\b(?:games?|things?|titles?)\s+(?:we|i)\s+(?:hope|want|need|wish|would love)\b|\bwe\s+hope\b|\bnew year['’]?s resolutions?\b|\bprop[oó]sitos?\s+de\s+a[nñ]o\s+nuevo\b|\byou might actually\b|\bstrangest job\b|\bdoes this (?:man|woman|guy|person)\b|^behind closed doors\b|\bthe cur(?:i)?ous case of\b|\bsurprising truths?\b|^\d+\s+(?:surprising|shocking|hidden|little-known)\b|\bwon over (?:this|me|us|a|an)\b|\b(?:we['’]ve|we have|we gave|we awarded|we scored|we rate|we ranked|we picked|we chose|our scores?)\b|\b(?:i|we)\s+(?:faced|played|tried|tested|spent|saw|found)\b|\b(?:i['’]ve|i have|we['’]ve|we have)\s+(?:tested|tried|played|used|seen)\b|,\s*actually\b|\b(?:isn['’]t|is not|wasn['’]t) what you think\b|\bgraphics of the year\b|\bbest graphics\b|\bdigital foundry['’]?s\b.{0,60}\b(?:awards?|best graphics|graphics of the year)\b|\bpremia(?:n)?\b.{0,40}\bgr[aá]ficos?\b|\bpremios?\b.{0,40}\bgr[aá]ficos?\b|\bgr[aá]ficos del a[nñ]o\b|^(?:a|the|my|our)\s+year\s+of\s+(?:burnout|exhaustion|grief|healing|recovery|rediscovery)\b|\b(?:un|mi|el)\s+a[nñ]o\s+de\s+(?:agotamiento|burnout|duelo|recuperaci[oó]n)\b|\b(?:lost|recover(?:ed|ing)?|rediscover(?:ed|ing)?|reclaim(?:ed|ing)?)\s+(?:my|his|her|their)\s+(?:passion|love|joy|enthusiasm)\b|\b(?:helped|helping)\s+(?:me|him|her|them)\s+(?:rediscover|recover|fall back in love|through)\b|\bhow\s+[\w'’-]+(?:\s+[\w'’-]+){0,5}\s+helped\s+(?:me|this writer)\b|\bme\s+ayud[oó]\s+a\s+(?:recuperar|redescubrir)\b|\bconfessions?\s+of\b/i;

const EDITORIAL_SUMMARY =
  /\b(?:personal picks?|editor['’]s picks?|personal essay|first-person essay|confessional essay|year of burnout|a[nñ]o de agotamiento|lost (?:my|his|her|their) (?:passion|love|joy)|(?:recovered|rediscovered|reclaimed) (?:my|his|her|their) (?:passion|love|joy)|helped (?:me|him|her|them) (?:rediscover|recover|fall back in love)|me ayud[oó] a recuperar|new year['’]?s resolutions?|prop[oó]sitos de a[nñ]o nuevo|games? we (?:hope|want|need|wish|would love) to see|entrevista con|interview with)\b/i;

export function isEditorialContent({ title = '', summary = '', link = '' } = {}) {
  const cleanTitle = String(title ?? '').replace(/\s+/g, ' ').trim();
  return (
    EDITORIAL_URL.test(String(link ?? '')) ||
    EDITORIAL_TITLE.test(cleanTitle) ||
    EDITORIAL_SUMMARY.test(String(summary ?? '').replace(/\s+/g, ' ').trim())
  );
}

// Línea editorial: menos peso a lo exclusivo de Nintendo y PlayStation y
// preferencia por juegos multiplataforma, Xbox, PC, Steam, requisitos y
// componentes de PC relevantes.
const NINTENDO_BRAND =
  /\b(nintendo|mario|zelda|pok[eé]mon|metroid|kirby|fire emblem|xenoblade|splatoon|animal crossing|pikmin|donkey kong|yoshi|smash bros|joy-?con)\b/i;
const PLAYSTATION_BRAND =
  /\b(playstation|ps5|ps4|ps vr|psvr|sony|dualsense|ps plus|psn|state of play|ps studios)\b/i;

export function editorialRank({ title = '', summary = '', category = '' } = {}) {
  const meta = `${title} ${summary}`;
  const platforms = detectPlatforms(meta);
  const isNintendo = (label) => label.startsWith('Nintendo');
  const isPlayStation = (label) => label.startsWith('PlayStation');
  const hasNintendo =
    platforms.some(isNintendo) || category === 'Nintendo' || NINTENDO_BRAND.test(meta);
  const hasPlayStation =
    platforms.some(isPlayStation) || category === 'PlayStation' || PLAYSTATION_BRAND.test(meta);
  const hasXbox =
    platforms.some((label) => label.startsWith('Xbox')) ||
    category === 'Xbox' ||
    /\bxbox\b/i.test(meta);
  const hasPC =
    platforms.some((label) => label === 'PC') ||
    category === 'PC' ||
    /\b(pc|windows|epic games store|gog)\b/i.test(meta);
  const hasOtherPlatform = platforms.some((label) => !isNintendo(label) && !isPlayStation(label));

  // Si el titular ya identifica la noticia como de Nintendo o PlayStation y no
  // abre a PC o Xbox, se descarta aunque el resumen mencione otras consolas
  // solo como comparación (por ejemplo, una noticia sobre PS6 que cita Xbox).
  const titlePlatforms = detectPlatforms(title);
  const titleConsoleBrand =
    titlePlatforms.some((label) => isNintendo(label) || isPlayStation(label)) ||
    NINTENDO_BRAND.test(title) ||
    PLAYSTATION_BRAND.test(title);
  const titlePreferredPlatform =
    titlePlatforms.some((label) => label === 'PC' || label.startsWith('Xbox')) ||
    /\b(pc|windows|epic games store|gog|xbox)\b/i.test(title);
  const explicitConsoleTitle = titleConsoleBrand && !titlePreferredPlatform;
  const consoleExclusive =
    explicitConsoleTitle ||
    ((hasNintendo || hasPlayStation) && !hasPC && !hasXbox && !hasOtherPlatform);
  const steam = /\bsteam\b/i.test(meta);
  const requirements = isGameRequirements(meta);
  const components = !requirements && isPcHardwareTopic(meta) && isHardwareException(meta);

  if (consoleExclusive) {
    return {
      deprioritized: true,
      tier: 0,
      score: -1,
      platforms,
      hasPC,
      hasXbox,
      hasNintendo,
      hasPlayStation,
      steam,
      requirements,
      components
    };
  }

  const hasPreferredPlatform = hasPC || hasXbox;
  const multiplatform = platforms.length >= 2;
  let score = 0;
  if (hasPreferredPlatform && multiplatform) score += 60;
  else if (hasPreferredPlatform) score += 45;
  else if (multiplatform) score += 30;
  else score += 10;
  if (steam) score += 8;
  if (requirements) score += 12;
  if (components) score += 6;
  if (category === 'PC' || category === 'Xbox') score += 6;
  const tier = hasPreferredPlatform || multiplatform || requirements || components ? 2 : 1;

  return {
    deprioritized: false,
    tier,
    score,
    platforms,
    hasPC,
    hasXbox,
    hasNintendo,
    hasPlayStation,
    steam,
    requirements,
    components
  };
}

export function sanitizeJsonControlChars(text) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (const ch of String(text ?? '')) {
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      continue;
    }
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      out += ch;
      inString = false;
      continue;
    }
    if (ch === '\n') {
      out += '\\n';
      continue;
    }
    if (ch === '\r') {
      out += '\\r';
      continue;
    }
    if (ch === '\t') {
      out += '\\t';
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code < 0x20) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
      continue;
    }
    out += ch;
  }
  return out;
}

export function extractJson(text) {
  const cleaned = String(text ?? '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new Error('El modelo no devolvió un objeto JSON');
  }
  const slice = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    // Algunos modelos escriben saltos de línea reales dentro de las cadenas.
    return JSON.parse(sanitizeJsonControlChars(slice));
  }
}

// Algunos modelos omiten las comillas del valor de "body" y lo escriben
// directamente con saltos de línea reales. Este lector tolerante recupera
// el artículo en lugar de descartar la candidata.
export function recoverArticle(text) {
  const raw = String(text ?? '');
  const titleMatch = raw.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const descriptionMatch = raw.match(/"description"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const bodyMatch = raw.match(/"body"\s*:\s*([\s\S]*)$/);
  if (!titleMatch || !descriptionMatch || !bodyMatch) return null;

  const unescape = (value) =>
    value
      .replace(/\\(["\\/bfnrt])/g, (match, code) => {
        const map = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        return map[code] ?? match;
      })
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));

  let body = bodyMatch[1].trim();
  if (body.endsWith('}')) body = body.slice(0, -1).trim();
  if (body.endsWith('"')) body = body.slice(0, -1);
  if (body.startsWith('"')) body = body.slice(1);

  return {
    title: unescape(titleMatch[1]),
    description: unescape(descriptionMatch[1]),
    body: unescape(body)
  };
}

const FILLER_SENTENCE =
  /(estos cambios (buscan|pretenden)|mejorar la experiencia|experiencia (de juego )?única|nuevas características|ya está disponible|se espera su lanzamiento|sin duda|sin lugar a dudas|en resumen|como era de esperar|una experiencia única)/i;

const VAGUE_TITLE = /\b(agrega contenido|añade contenido|trae consigo|novedades|actualización disponible|mejoras para)\b/i;

// Un titular o una descripción no deben acabar en una palabra de enlace:
// suele ser señal de que el modelo se ha cortado a mitad de frase.
const TRUNCATED_END = /\b(de|del|la|el|los|las|un|una|y|o|en|con|para|por|que)$/i;

// Solo se corta en un final de oración real: el punto de una abreviatura
// como «Ver.» seguido de minúscula no separa frases.
const SENTENCE_SPLIT = /(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÜÑ0-9¿¡"«(])/;

// Un párrafo no puede empezar a media frase (minúscula o signo de cierre).
const TRUNCATED_START = /^[a-záéíóúüñ,;:)\]}]/;

// El modelo a veces deja conectores ingleses al inicio de un párrafo.
const ENGLISH_LEAD =
  /^(?:generally|overall|however|meanwhile|moreover|furthermore|in addition|ultimately|basically|essentially|actually|similarly|conversely|notably|interestingly|surprisingly|unfortunately|fortunately|finally|firstly|secondly|thirdly),?\s+/i;

function stripEnglishLead(paragraph) {
  if (!ENGLISH_LEAD.test(paragraph)) return paragraph;
  const rest = paragraph.replace(ENGLISH_LEAD, '');
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

const TITLE_MIN = 50;
const TITLE_MAX = 100;
const DESCRIPTION_MIN = 100;
const DESCRIPTION_MAX = 220;

// Un titular que empieza por un nombre común con función de sujeto necesita
// artículo en español («El desarrollador de…», «Los jugadores de…»).
const BARE_ROLE_TITLE =
  /^(Desarrollador|Desarrolladora|Desarrolladores|Desarrolladoras|Creador|Creadora|Creadores|Creadoras|Director|Directora|Directores|Directoras|Estudio|Estudios|Equipo|Equipos|Fundador|Fundadora|Fundadores|Fundadoras|Productor|Productora|Productores|Productoras|Editor|Editora|Editores|Editoras|Diseñador|Diseñadora|Diseñadores|Diseñadoras|Programador|Programadora|Programadores|Programadoras|Modder|Modders|Jugador|Jugadora|Jugadores|Jugadoras|Guionista|Guionistas|Autor|Autora|Autores|Autoras|Periodista|Periodistas|Analista|Analistas|Empresa|Empresas|Compañía|Compañías|Compania|Companias|Actor|Actriz|Actores|Actrices)(?=\s|$)/i;

function roleArticle(role) {
  const lower = role.toLowerCase();
  const plural = lower.endsWith('s');
  let feminine;
  if (/^(?:empresas?|compa[ñn][ií]as?|actriz|actrices)$/.test(lower)) feminine = true;
  else if (/^(?:guionistas?|periodistas?|analistas?)$/.test(lower)) feminine = false;
  else if (plural) feminine = lower.endsWith('as');
  else feminine = lower.endsWith('a');
  if (feminine) return plural ? 'Las' : 'La';
  return plural ? 'Los' : 'El';
}

function normalizeTitleArticle(title) {
  const match = title.match(BARE_ROLE_TITLE);
  if (!match) return title;
  const lowerFirst = title.charAt(0).toLowerCase() + title.slice(1);
  return `${roleArticle(match[1])} ${lowerFirst}`;
}

export function validateArticle(
  raw,
  { minBody = 180, maxBody = Infinity, minParagraphs = 2, maxParagraphs = Infinity } = {}
) {
  let title = normalizeTitleArticle(String(raw?.title ?? '').trim().replace(/\s+/g, ' '));
  let description = String(raw?.description ?? '').trim().replace(/\s+/g, ' ');
  const rawBody = String(raw?.body ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/```[a-z]*/gi, '')
    .replace(/\s*\}\s*$/, '')
    .trimEnd();
  // El modelo a veces cierra el cuerpo con una comilla suelta del JSON.
  const bodyWithoutQuote =
    (rawBody.match(/"/g) ?? []).length % 2 === 1 && rawBody.endsWith('"')
      ? rawBody.slice(0, -1).trimEnd()
      : rawBody;
  const body = bodyWithoutQuote
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');

  const words = title.split(/\s+/).filter(Boolean);
  if (title.length < TITLE_MIN || words.length < 5) {
    throw new Error('Titular demasiado genérico');
  }
  if (title.length > TITLE_MAX) {
    throw new Error(`Titular demasiado largo (máximo ${TITLE_MAX} caracteres)`);
  }
  if (TRUNCATED_END.test(title)) {
    throw new Error('Titular cortado a mitad de frase');
  }
  if (VAGUE_TITLE.test(title) || (/fecha de lanzamiento/i.test(title) && !/\d/.test(title))) {
    throw new Error('Titular vago o sin datos concretos');
  }
  if (description.length < DESCRIPTION_MIN) {
    throw new Error('Descripción demasiado corta o sin datos');
  }
  if (description.length > DESCRIPTION_MAX) {
    throw new Error(`Descripción demasiado larga (máximo ${DESCRIPTION_MAX} caracteres)`);
  }
  if (TRUNCATED_END.test(description)) {
    throw new Error('Descripción cortada a mitad de frase');
  }
  if (title.toLowerCase() === description.toLowerCase()) {
    throw new Error('Titular y descripción idénticos');
  }

  const cleanedParagraphs = body
    .split(/\n{2,}/)
    .map((paragraph) =>
      stripEnglishLead(
        paragraph
          .split(SENTENCE_SPLIT)
          .filter((sentence) => !FILLER_SENTENCE.test(sentence))
          .join(' ')
          .trim()
      )
    )
    .filter(Boolean);
  const cleanedBody = cleanedParagraphs.join('\n\n');

  const paragraphCount = cleanedBody.split(/\n{2,}/).filter(Boolean).length;
  if (paragraphCount < minParagraphs) {
    throw new Error(`Cuerpo con menos de ${minParagraphs} párrafos`);
  }
  if (paragraphCount > maxParagraphs) {
    throw new Error(`Cuerpo con más de ${maxParagraphs} párrafos`);
  }
  if (cleanedBody.length < minBody) {
    throw new Error('Cuerpo demasiado corto');
  }
  if (cleanedBody.length > maxBody) {
    throw new Error(`Cuerpo demasiado largo (máximo ${maxBody} caracteres)`);
  }
  if (cleanedParagraphs.some((paragraph) => TRUNCATED_START.test(paragraph))) {
    throw new Error('Cuerpo con un párrafo cortado al inicio');
  }

  return { title, description, body: cleanedBody };
}

function yamlString(value) {
  return JSON.stringify(String(value ?? ''));
}

export function renderDraft({ title, description, date, image, platforms, body, draft = true }) {
  const platformList = Array.isArray(platforms) ? platforms.filter(Boolean) : [];
  const platformBlock = platformList.length
    ? `platforms:\n${platformList.map((label) => `  - ${yamlString(label)}`).join('\n')}`
    : 'platforms: []';

  return [
    '---',
    `title: ${yamlString(title)}`,
    `description: ${yamlString(description)}`,
    `date: ${date}`,
    'featured: false',
    `image: ${yamlString(image ?? '')}`,
    'imageAlt: ""',
    platformBlock,
    `youtube: ""`,
    `draft: ${draft ? 'true' : 'false'}`,
    '---',
    '',
    body.trim(),
    ''
  ].join('\n');
}

export function parseFrontmatter(content) {
  const match = String(content ?? '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};

  const fields = {};
  let currentKey = null;
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) continue;
    const start = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (start) {
      currentKey = start[1];
      fields[currentKey] = start[2];
      continue;
    }
    // YAML pliega los escalares largos en líneas indentadas.
    if (currentKey && /^\s+/.test(line)) {
      const continuation = line.trim();
      if (continuation.startsWith('- ')) continue;
      fields[currentKey] = `${fields[currentKey]} ${continuation}`.trim();
    }
  }

  const parseScalar = (raw) => {
    const value = String(raw ?? '').trim();
    if (!value) return '';
    if (value.startsWith('"')) {
      try {
        return JSON.parse(value);
      } catch {
        return value.replace(/^"|"$/g, '');
      }
    }
    if (value.startsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
    return value;
  };

  return {
    title: parseScalar(fields.title),
    description: parseScalar(fields.description),
    date: parseScalar(fields.date),
    draft: parseScalar(fields.draft) === 'true',
    sourceUrl: parseScalar(fields.sourceUrl)
  };
}

// Publicación programada: cada tanda de noticias se reparte en las franjas de
// las 08:00 a las 14:00 o de las 16:00 a las 22:00 (hora de Madrid).
const MADRID_TIME_ZONE = 'Europe/Madrid';
const PUBLISH_SLOT_MINUTES = [480, 600, 720, 840, 960, 1080, 1200, 1320];

function madridWallClock(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: MADRID_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: read('year'), month: read('month'), day: read('day'), hour: read('hour'), minute: read('minute') };
}

function madridLocalToUtc(year, month, day, hour, minute) {
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let timestamp = target;
  for (let i = 0; i < 2; i += 1) {
    const wall = madridWallClock(new Date(timestamp));
    const rendered = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
    timestamp += target - rendered;
  }
  return new Date(timestamp);
}

export function nextPublishSlots(now = new Date(), count = 4) {
  const total = Math.max(0, Math.trunc(Number(count) || 0));
  const slots = [];
  if (total === 0) return slots;
  const start = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(start.getTime())) return slots;

  const wall = madridWallClock(start);
  const startMinutes = wall.hour * 60 + wall.minute;
  const startDay = Date.UTC(wall.year, wall.month - 1, wall.day);

  for (let dayOffset = 0; slots.length < total && dayOffset < 60; dayOffset += 1) {
    const day = new Date(startDay + dayOffset * 24 * 60 * 60 * 1000);
    for (const slotMinutes of PUBLISH_SLOT_MINUTES) {
      if (dayOffset === 0 && slotMinutes <= startMinutes) continue;
      const slot = madridLocalToUtc(
        day.getUTCFullYear(),
        day.getUTCMonth() + 1,
        day.getUTCDate(),
        Math.floor(slotMinutes / 60),
        slotMinutes % 60
      );
      if (slot.getTime() > start.getTime()) {
        slots.push(slot.toISOString());
        if (slots.length >= total) break;
      }
    }
  }

  return slots;
}

export function buildPublishQueue(items, now = new Date()) {
  const unique = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item.slug !== 'string' || !item.slug.trim()) continue;
    const dueAt = Date.parse(item.publishAt);
    if (!Number.isFinite(dueAt)) continue;
    unique.set(item.slug, { slug: item.slug, publishAt: new Date(dueAt).toISOString() });
  }
  const sorted = [...unique.values()].sort(
    (a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt) || a.slug.localeCompare(b.slug)
  );
  const stamp = now instanceof Date ? now : new Date(now);
  return {
    version: 1,
    updatedAt: Number.isFinite(stamp.getTime()) ? stamp.toISOString() : new Date().toISOString(),
    items: sorted
  };
}

export function duePublishItems(items, now = new Date()) {
  const limit = (now instanceof Date ? now : new Date(now)).getTime();
  if (!Number.isFinite(limit)) return [];
  return buildPublishQueue(items, now)
    .items.filter((item) => Date.parse(item.publishAt) <= limit);
}

export function markArticlePublished(markdown, publishedAt) {
  const text = String(markdown ?? '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  let frontmatter = match[1];
  const isDraft = /^draft:\s*true\s*$/m.test(frontmatter);
  const isPublished = /^draft:\s*false\s*$/m.test(frontmatter);
  if (!isDraft && !isPublished) return null;

  let changed = false;
  if (isDraft) {
    frontmatter = frontmatter.replace(/^draft:\s*true\s*$/m, 'draft: false');
    changed = true;
  }

  if (publishedAt !== undefined) {
    const stamp = publishedAt instanceof Date ? publishedAt : new Date(publishedAt);
    if (!Number.isFinite(stamp.getTime())) return null;
    if (/^date:\s*.*$/m.test(frontmatter)) {
      const withDate = frontmatter.replace(/^date:\s*.*$/m, `date: ${stamp.toISOString()}`);
      if (withDate !== frontmatter) {
        frontmatter = withDate;
        changed = true;
      }
    }
  }

  if (!changed) return text;
  return `---\n${frontmatter}\n---${text.slice(match[0].length)}`;
}
