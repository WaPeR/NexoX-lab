import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPlatforms,
  extractJson,
  isFresh,
  isNearDuplicate,
  parseFrontmatter,
  renderDraft,
  slugify,
  validateArticle
} from '../scripts/news-lib.mjs';

test('slugify limpia acentos, signos y espacios', () => {
  assert.equal(
    slugify('Ananta llegará a PS5 el 15 de enero: ¡exclusivo!'),
    'ananta-llegara-a-ps5-el-15-de-enero-exclusivo'
  );
  assert.equal(slugify('  ¿Qué?  '), 'que');
  assert.equal(slugify(''), '');
});

test('detectPlatforms reconoce plataformas y evita duplicados', () => {
  assert.deepEqual(
    detectPlatforms('El juego llegará a PS5, Xbox Series X y PC el próximo año'),
    ['PlayStation 5', 'Xbox Series X|S', 'PC']
  );
  assert.deepEqual(
    detectPlatforms('Disponible en Nintendo Switch 2 y PC'),
    ['Nintendo Switch 2', 'PC']
  );
  assert.deepEqual(
    detectPlatforms('La versión de Steam Deck funciona mejor que en PC'),
    ['Steam Deck']
  );
  assert.deepEqual(detectPlatforms('Una noticia sin plataformas'), []);
});

test('isNearDuplicate detecta el mismo titular reescrito', () => {
  const previous = ['Warframe will run on your 2012 hardware amid GPU shortages'];
  assert.equal(
    isNearDuplicate('Warframe director says the game will run on 2012 hardware', previous),
    true
  );
  assert.equal(isNearDuplicate('Blizzard anuncia la BlizzCon 2028', previous), false);
});

test('isFresh descarta fechas antiguas o inválidas', () => {
  const now = Date.parse('2026-12-09T12:00:00.000Z');
  assert.equal(isFresh('2026-12-08T12:00:00.000Z', now, 5), true);
  assert.equal(isFresh('2026-11-01T12:00:00.000Z', now, 5), false);
  assert.equal(isFresh('no-es-fecha', now, 5), false);
});

test('extractJson tolera bloques de código y texto alrededor', () => {
  const raw = 'Claro:\n```json\n{"title":"Hola","description":"Mundo","body":"Texto"}\n```\n';
  assert.deepEqual(extractJson(raw), { title: 'Hola', description: 'Mundo', body: 'Texto' });
});

test('extractJson repara saltos de línea reales dentro de las cadenas', () => {
  const raw = '{"title":"Título","description":"Descripción","body":"Primer párrafo.\n\nSegundo párrafo."}';
  const parsed = extractJson(raw);
  assert.equal(parsed.body, 'Primer párrafo.\n\nSegundo párrafo.');
});

test('validateArticle recorta campos largos y rechaza cuerpos vacíos', () => {
  const longTitle = 'a'.repeat(200);
  const longDescription = 'b'.repeat(300);
  const body = `Primer párrafo con suficiente contenido para pasar la validación. ${'x'.repeat(200)}\n\nSegundo párrafo.`;
  const article = validateArticle({ title: longTitle, description: longDescription, body });
  assert.ok(article.title.length <= 140);
  assert.ok(article.description.length <= 240);
  assert.equal(article.body.includes('\n\n'), true);

  assert.throws(() => validateArticle({ title: 'Corto', description: 'x', body: 'y' }));
});

test('renderDraft genera un frontmatter legible por el CMS', () => {
  const markdown = renderDraft({
    title: 'Un título con "comillas" y acentos',
    description: 'Una descripción breve.',
    date: '2026-12-09T00:00:00.000Z',
    image: 'https://example.com/foto.jpg',
    platforms: ['PlayStation 5', 'PC'],
    sourceName: 'Push Square',
    sourceUrl: 'https://example.com/noticia',
    body: 'Primer párrafo.\n\nSegundo párrafo.'
  });

  assert.match(markdown, /^---\n/);
  assert.match(markdown, /\ndraft: true\n/);
  assert.match(markdown, /\nplatforms:\n {2}- "PlayStation 5"\n {2}- "PC"\n/);
  assert.match(markdown, /\nsourceUrl: "https:\/\/example\.com\/noticia"\n/);
  assert.match(markdown, /\nPrimer párrafo\.\n\nSegundo párrafo\.\n$/);
});

test('el frontmatter generado se puede volver a leer', () => {
  const markdown = renderDraft({
    title: 'Título "especial" con ñ',
    description: 'Descripción.',
    date: '2026-12-09T00:00:00.000Z',
    image: '',
    platforms: [],
    sourceName: 'GamesRadar',
    sourceUrl: 'https://example.com/a?b=1',
    body: 'Texto.'
  });
  const parsed = parseFrontmatter(markdown);
  assert.equal(parsed.title, 'Título "especial" con ñ');
  assert.equal(parsed.sourceUrl, 'https://example.com/a?b=1');
});
