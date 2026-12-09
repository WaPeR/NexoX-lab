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
  [/\bsteam\s*deck\b/i, 'Steam Deck'],
  [/\bmeta\s*quest\b|\boculus\b|\bvr\b/i, 'VR'],
  [/\bpc\b|\bsteam\b|\bwindows\b/i, 'PC'],
  [/\bandroid\b/i, 'Android'],
  [/\bios\b|\biphone\b|\bipad\b/i, 'iOS']
];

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

export function titleTokens(value) {
  return new Set(
    normalizeTitle(value)
      .split(' ')
      .filter((token) => token.length >= 3 && !STOPWORDS.has(token))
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
  if (found.includes('Steam Deck')) {
    return found.filter((label) => label !== 'PC');
  }
  return found;
}

export function isFresh(publishedAt, now, maxAgeDays) {
  const published = Date.parse(publishedAt ?? '');
  if (!Number.isFinite(published)) return false;
  return now - published <= maxAgeDays * 24 * 60 * 60 * 1000;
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

export function validateArticle(raw) {
  let title = String(raw?.title ?? '').trim().replace(/\s+/g, ' ');
  let description = String(raw?.description ?? '').trim().replace(/\s+/g, ' ');
  const body = String(raw?.body ?? '')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');

  if (title.length < 8) {
    throw new Error('Titular demasiado corto');
  }
  if (description.length < 20) {
    throw new Error('Descripción demasiado corta');
  }
  if (body.length < 180) {
    throw new Error('Cuerpo demasiado corto');
  }

  if (title.length > 140) title = `${title.slice(0, 137).trimEnd()}...`;
  if (description.length > 240) description = `${description.slice(0, 237).trimEnd()}...`;

  return { title, description, body };
}

function yamlString(value) {
  return JSON.stringify(String(value ?? ''));
}

export function renderDraft({ title, description, date, image, platforms, sourceName, sourceUrl, body }) {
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
    `sourceName: ${yamlString(sourceName)}`,
    `sourceUrl: ${yamlString(sourceUrl)}`,
    'youtube: ""',
    'draft: true',
    '---',
    '',
    body.trim(),
    ''
  ].join('\n');
}

export function parseFrontmatter(content) {
  const match = String(content ?? '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const block = match[1];
  const read = (key) => {
    const found = block.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    if (!found) return null;
    const value = found[1].trim();
    if (value.startsWith('"')) {
      try {
        return JSON.parse(value);
      } catch {
        return value.replace(/^"|"$/g, '');
      }
    }
    if (value.startsWith("'")) return value.slice(1, -1);
    return value;
  };
  return { title: read('title'), sourceUrl: read('sourceUrl') };
}
